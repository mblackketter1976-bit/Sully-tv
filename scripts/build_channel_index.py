#!/usr/bin/env python3
"""Build data/channel-index.json: only the channels Flicktown can show.

The browser used to download about 26 MB of public channel, stream, logo, feed and country
lists to display a few hundred names. This keeps the same public metadata for channels that
have a schedule or a verified official watch link. It contains no stream or media addresses.
"""
import argparse
import datetime as dt
import json
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
API = "https://iptv-org.github.io/api/"
FILES = ("channels", "feeds", "countries")
VERSION = 2


def load(name, source):
    if source:
        return json.loads((Path(source) / f"{name}.json").read_text(encoding="utf-8"))
    request = urllib.request.Request(API + name + ".json", headers={"User-Agent": "Flicktown-ChannelIndex/1.0"})
    with urllib.request.urlopen(request, timeout=40) as response:
        return json.loads(response.read(32_000_000))


def build(channels, feeds, countries, guide, permissions):
    linked = {row["id"] for row in permissions.get("externalChannels", [])}
    wanted = set(guide.get("channels", {})) | linked
    languages = {}
    for feed in feeds:
        if feed.get("channel") in wanted:
            languages.setdefault(feed["channel"], set()).update(feed.get("languages") or [])
    rows = []
    for channel in channels:
        if channel["id"] not in wanted or channel.get("is_nsfw") or channel.get("closed"):
            continue
        row = {"id": channel["id"], "name": channel["name"], "country": channel.get("country")}
        for key, value in (("alt_names", channel.get("alt_names")), ("categories", channel.get("categories")), ("languages", sorted(languages.get(channel["id"], ())))):
            if value:
                row[key] = value
        rows.append(row)
    missing = linked - {row["id"] for row in rows}
    if missing:
        raise ValueError("Verified channels missing from the public list: " + ", ".join(sorted(missing)))
    used = {row["country"] for row in rows}
    return {
        "version": VERSION,
        "guideUpdated": guide["updated"],
        "source": "https://github.com/iptv-org/api (public channel metadata; no stream addresses)",
        "countries": [{"code": c["code"], "name": c["name"]} for c in countries if c["code"] in used],
        "excluded": sorted(set(guide.get("channels", {})) - {row["id"] for row in rows}),
        "channels": sorted(rows, key=lambda row: row["id"]),
    }


def validate(index, guide, permissions, allow_older_schedule=False):
    """Raise unless the index is well formed and matches this exact schedule and link list."""
    def text(value):
        return isinstance(value, str) and 0 < len(value.strip()) and len(value) <= 300

    def texts(value):
        return isinstance(value, list) and all(text(v) for v in value)

    if index.get("version") != VERSION:
        raise ValueError("Unexpected index version")
    if index.get("guideUpdated") != guide["updated"] and not allow_older_schedule:
        raise ValueError("Index was built for a different schedule")
    if not texts(index.get("excluded")) or not all(text(c.get("code")) and text(c.get("name")) for c in index["countries"]):
        raise ValueError("Malformed exclusions or countries")
    for row in index["channels"]:
        if not (text(row.get("id")) and text(row.get("name")) and (row.get("country") is None or text(row["country"]))):
            raise ValueError("Malformed channel: " + repr(row)[:120])
        if set(row) - {"id", "name", "country", "alt_names", "categories", "languages"} or not all(texts(row[k]) for k in ("alt_names", "categories", "languages") if k in row):
            raise ValueError("Unexpected channel fields: " + row["id"])
    ids = [row["id"] for row in index["channels"]] + index["excluded"]
    if len(ids) != len(set(ids)):
        raise ValueError("Duplicate channel IDs")
    uncovered = set(guide["channels"]) - set(ids)
    if uncovered:
        raise ValueError("Scheduled channels missing: " + ", ".join(sorted(uncovered)[:5]))
    unlinked = {row["id"] for row in permissions["externalChannels"]} - {row["id"] for row in index["channels"]}
    if unlinked:
        raise ValueError("Verified links missing: " + ", ".join(sorted(unlinked)))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", help="folder holding downloaded channels.json, feeds.json and countries.json")
    parser.add_argument("--check", action="store_true", help="only verify the committed index; no network")
    parser.add_argument("--allow-older-schedule", action="store_true", help="with --check: accept another schedule date if every channel is still covered")
    args = parser.parse_args()
    target = ROOT / "data/channel-index.json"
    read = lambda name: json.loads((ROOT / "data" / name).read_text(encoding="utf-8"))
    # Any failure stops the job, so a new schedule is never published beside an old index.
    try:
        guide, permissions = read("tv-guide.json"), read("playback-permissions.json")
        index = read("channel-index.json") if args.check else build(*(load(name, args.source) for name in FILES), guide, permissions)
        validate(index, guide, permissions, args.check and args.allow_older_schedule)
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as error:
        print("Channel index is not usable:", str(error)[:300], file=sys.stderr)
        return 1
    if args.check:
        print("Channel index matches the schedule")
        return 0
    text = json.dumps(index, ensure_ascii=False, separators=(",", ":")) + "\n"
    if target.exists() and target.read_text(encoding="utf-8") == text:
        print("Channel index unchanged")
        return 0
    target.write_text(text, encoding="utf-8")
    print("Indexed", len(index["channels"]), "channels,", len(text.encode()), "bytes,", dt.date.today())
    return 0


if __name__ == "__main__":
    sys.exit(main())
