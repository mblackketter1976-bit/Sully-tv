#!/usr/bin/env python3
"""Fetch sourced XMLTV schedules for Sully TV. No inferred programs."""
import datetime as dt
import gzip
import io
import json
import os
import urllib.request
import xml.etree.ElementTree as ET
from collections import Counter, defaultdict
from pathlib import Path

from check_content_safety import policy

ROOT = Path(__file__).resolve().parents[1]
API = "https://iptv-org.github.io/api/"
US_GUIDE = "https://epg.kanya.io/us/guide.xml"
US_GUIDE_LIMIT = 48_000_000
NOW = dt.datetime.now(dt.timezone.utc)
UA = {"User-Agent": "SullyTV-Guide/1.0 (public XMLTV integration)"}

def fetch(url, max_bytes=12_000_000):
    if not url.startswith("https://"):
        raise ValueError("HTTPS required")
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=24) as response:
        data = response.read(max_bytes + 1)
    if len(data) > max_bytes:
        raise ValueError("Guide exceeds size limit")
    return unpack(data)

def unpack(data, limit=US_GUIDE_LIMIT):
    """Unpack gzip guides by signature, bounded so a small file cannot expand without limit."""
    if data[:2] != b"\x1f\x8b":
        return data
    with gzip.GzipFile(fileobj=io.BytesIO(data)) as packed:
        out = packed.read(limit + 1)
    if len(out) > limit:
        raise ValueError("Unpacked guide exceeds size limit")
    return out

def json_api(path):
    return json.loads(fetch(API + path, 32_000_000 if path == "guides.json" else 8_000_000))

def xmltv_time(raw):
    try:
        raw = raw.strip()
        stamp = dt.datetime.strptime(raw[:14], "%Y%m%d%H%M%S")
        offset = raw[14:].strip()
        if offset and len(offset) == 5 and offset[0] in "+-":
            sign = 1 if offset[0] == "+" else -1
            mins = sign * (int(offset[1:3]) * 60 + int(offset[3:]))
            return stamp.replace(tzinfo=dt.timezone(dt.timedelta(minutes=mins)))
        return stamp.replace(tzinfo=dt.timezone.utc)
    except (ValueError, TypeError, AttributeError):
        return None

def source_channel_ids(expected, source_feeds, live_feeds, xml_ids):
    """Match exact channel IDs or a feed explicitly identified by both APIs.

    The UI is keyed by channel, not feed. Do not merge schedules from
    different regional/time-shifted feeds or guess based on display names.
    """
    aliases = {channel: channel for channel in expected if channel in xml_ids}
    for channel in expected:
        if channel in aliases:
            continue
        feeds = live_feeds[channel]
        if len(feeds) != 1:
            continue
        feed = next(iter(feeds))
        if not feed or feed not in source_feeds[channel]:
            continue
        xml_id = channel + "@" + feed
        if xml_id in xml_ids:
            aliases[xml_id] = channel
    return aliases


def main():
    safeguards = policy(ROOT)
    streams = json_api("streams.json")
    live_feeds = defaultdict(set)
    for x in streams:
        if x.get("channel") and x.get("url"):
            live_feeds[x["channel"]].add(x.get("feed"))
    live = set(live_feeds)
    guides = json_api("guides.json")
    by_url = defaultdict(set)
    feeds_by_url = defaultdict(lambda: defaultdict(set))
    for g in guides:
        channel = g.get("channel")
        if channel not in live:
            continue
        for source in g.get("sources") or []:
            url = source.get("url", "")
            if url.startswith("https://") and source.get("format", "XML").upper() in ("XML", "XMLTV"):
                by_url[url].add(channel)
                feeds_by_url[url][channel].add(g.get("feed"))
    # Prefer sources covering the most live stations, avoid a large global download.
    choices = sorted(by_url, key=lambda u: len(by_url[u]), reverse=True)[:12]
    results = defaultdict(list)
    sources = {}
    for url in choices:
        try:
            if url == US_GUIDE:
                raw = fetch(url, US_GUIDE_LIMIT)
                xml_limit = US_GUIDE_LIMIT
            else:
                raw = fetch(url)
                xml_limit = 28_000_000
            if len(raw) > xml_limit:
                continue
            root = ET.fromstring(raw)
            if root.tag != "tv":
                continue
            expected = by_url[url]
            xml_ids = {p.get("channel") for p in root.iter("programme")}
            aliases = source_channel_ids(expected, feeds_by_url[url], live_feeds, xml_ids)
            added = 0
            for p in root.iter("programme"):
                channel = aliases.get(p.get("channel", ""))
                if channel is None:
                    continue
                start, end = xmltv_time(p.get("start")), xmltv_time(p.get("stop"))
                if not start or not end or end <= start or end < NOW or start > NOW + dt.timedelta(days=3):
                    continue
                title = p.findtext("title", "").strip()
                if not title or len(title) > 220 or (end-start)>dt.timedelta(hours=12):
                    continue
                # Leave out one listing rather than hold back the whole schedule.
                if safeguards.refuse({"title": title}):
                    continue
                entry = {"title": title, "start": start.isoformat(), "end": end.isoformat(), "source": url}
                if entry not in results[channel]:
                    results[channel].append(entry)
                    added += 1
            if added:
                sources[url] = added
        except (OSError, ValueError, ET.ParseError, TimeoutError, EOFError) as exc:
            print("Skipping source:", url, str(exc)[:120])
    output = {"updated": NOW.isoformat(), "channels": {k: sorted(v, key=lambda p: p["start"])[:160] for k,v in results.items()}, "sourceCounts": sources}
    destination = ROOT / "data/tv-guide.json"
    # Keep last valid data if upstream sources are all down. The UI will mark it stale.
    if not results and destination.exists():
        print("No fresh listings; preserving prior file")
        return
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(json.dumps(output, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print("Updated", len(results), "channels with", sum(map(len, results.values())), "program listings")

if __name__ == "__main__":
    main()

