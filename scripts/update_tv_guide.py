#!/usr/bin/env python3
"""Refresh partial national US schedule listings from the licensed TVmaze API."""
import argparse
from collections import defaultdict
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import tempfile
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
API = "https://api.tvmaze.com/schedule"
STREAMS = "https://iptv-org.github.io/api/streams.json"
LICENSE = "https://creativecommons.org/licenses/by-sa/4.0/"
# TVmaze network ID -> exact US network name, Sully channel ID, reviewed stream feeds.
# Do not match local affiliates, West feeds, or networks with ambiguous stream identities.
NETWORKS = {
    40: ("CNN", "CNN.us", {"HD", "SD"}),
    201: ("MS NOW", "MSNOW.us", {"SD"}),
    467: ("BYUtv", "BYUTV.us", {"SD"}),
    39: ("ESPN", "ESPN.us", {"HD", "SD"}),
    52: ("Bravo", "Bravo.us", {"East"}),
    214: ("SEC Network", "SECNetwork.us", {"SD"}),
    75: ("REELZ", "Reelz.us", {"SD"}),
    53: ("History", "History.us", {"East"}),
    1039: ("Disney Junior", "DisneyJunior.us", {"East"}),
    30: ("USA Network", "USANetwork.us", {"East"}),
    81: ("Food Network", "FoodNetwork.us", {"East"}),
    8: ("HBO", "HBO.us", {"East"}),
    192: ("HGTV", "HGTV.us", {"East"}),
    18: ("Lifetime", "Lifetime.us", {"East"}),
    540: ("PBS Kids", "PBSKids.us", {"SD"}),
    107: ("Destination America", "DestinationAmerica.us", {"SD"}),
    42: ("National Geographic", "NationalGeographic.us", {"East"}),
}


def fetch_json(url, limit):
    request = Request(url, headers={"User-Agent": "SullyTV-Guide/2.0", "Accept": "application/json"})
    with urlopen(request, timeout=16) as response:
        if urlsplit(response.geturl()).scheme != "https":
            raise ValueError("HTTPS redirect required")
        data = response.read(limit + 1)
    if len(data) > limit:
        raise ValueError("Schedule metadata exceeds size limit")
    result = json.loads(data)
    if not isinstance(result, list):
        raise ValueError("Expected a list from the schedule service")
    return result


def collect(now, fetch=fetch_json):
    streams = defaultdict(set)
    for row in fetch(STREAMS, 12_000_000):
        if isinstance(row, dict) and row.get("channel") and row.get("url"):
            streams[row["channel"]].add(row.get("feed"))
    approved = {n: (name, channel) for n, (name, channel, feeds) in NETWORKS.items()
                if streams[channel] and streams[channel] <= feeds}
    slots = defaultdict(dict)
    for delta in range(-1, 3):
        day = (now.date() + timedelta(days=delta)).isoformat()
        for episode in fetch(API + "?" + urlencode({"country": "US", "date": day}), 2_000_000):
            if not isinstance(episode, dict):
                continue
            show = episode.get("show")
            network = show.get("network") if isinstance(show, dict) else None
            if not isinstance(network, dict):
                continue
            match = approved.get(network.get("id"))
            country = network.get("country")
            if not match or network.get("name") != match[0] or not isinstance(country, dict) or country.get("code") != "US":
                continue
            title = show.get("name")
            runtime = episode.get("runtime")
            stamp = episode.get("airstamp")
            if not isinstance(title, str) or not title.strip() or type(runtime) is not int or not 0 < runtime <= 720 or not isinstance(stamp, str):
                continue
            try:
                start = datetime.fromisoformat(stamp)
                if start.tzinfo is None:
                    continue
                start = start.astimezone(timezone.utc)
                end = start + timedelta(minutes=runtime)
            except (ValueError, OverflowError):
                continue
            if end <= now or start >= now + timedelta(days=3):
                continue
            item = {"title": title.strip()[:220], "start": start.isoformat(),
                    "end": end.isoformat(), "source": "TVmaze"}
            if isinstance(episode.get("url"), str) and episode["url"].startswith("https://www.tvmaze.com/episodes/"):
                item["url"] = episode["url"]
            slots[match[1]][(item["start"], item["end"], item["title"])] = item

    channels = {}
    for channel, episodes in sorted(slots.items()):
        ordered = sorted(episodes.values(), key=lambda p: (p["start"], p["end"], p["title"]))
        accepted = []
        for episode in ordered:
            if not accepted or episode["start"] >= accepted[-1]["end"]:
                accepted.append(episode)
        channels[channel] = accepted[:160]
    return {"updated": now.isoformat(), "channels": channels,
            "sourceCounts": {"TVmaze": sum(map(len, channels.values()))},
            "sources": {"TVmaze": {"url": "https://www.tvmaze.com/api", "license": LICENSE,
                                   "coverage": "Partial US network listings; live feeds may differ."}}}


def refresh(destination, now, fetch=fetch_json):
    candidate = collect(now, fetch)
    if not candidate["channels"]:
        print("No fresh listings; leaving the previous guide untouched")
        return candidate
    destination.parent.mkdir(parents=True, exist_ok=True)
    name = None
    try:
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=destination.parent, delete=False) as f:
            name = Path(f.name)
            json.dump(candidate, f, ensure_ascii=False, separators=(",", ":"))
            f.write("\n")
        name.replace(destination)
    finally:
        if name is not None:
            name.unlink(missing_ok=True)
    print("Updated", len(candidate["channels"]), "channels with", candidate["sourceCounts"]["TVmaze"], "program listings")
    return candidate


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, default=ROOT / "data/tv-guide.json")
    args = parser.parse_args()
    refresh(args.output, datetime.now(timezone.utc))
