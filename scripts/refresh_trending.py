#!/usr/bin/env python3
"""Refresh Flicktown's public link-only daily discovery ranking.
Only video identifiers and the time of the ranking are retained.
No media, thumbnails, creator profiles, titles, credentials or playback URLs
are downloaded or stored. The browser resolves current public metadata by ID.
"""
import argparse
import datetime as dt
import json
from pathlib import Path
import re
import sys
from urllib.parse import urlencode
from urllib.request import Request, urlopen

BASE = "https://api.dailymotion.com/videos"
SOURCE = "Dailymotion"
ID = re.compile(r"^x[a-zA-Z0-9]{3,20}$")
LIMIT = 100
PAGES = 4

def query(page):
    params = {
        "country": "us", "family_filter": "true",
        "fields": "created_time,explicit,id,language,verified",
        "language": "en", "limit": 100, "page": page,
        "sort": "visited-today", "timeframe": 86400, "verified": "true"
    }
    req = Request(BASE + "?" + urlencode(sorted(params.items())),
                  headers={"Accept": "application/json", "User-Agent": "FlicktownLinkDirectory/1.0"})
    with urlopen(req, timeout=25) as response:
        if response.status != 200:
            raise RuntimeError("Provider response unavailable")
        return json.load(response)

def select(fetch=query, now=None):
    now = now or dt.datetime.now(dt.timezone.utc)
    cutoff = now.timestamp() - 86400
    ids = []
    seen = set()
    for page in range(1, PAGES + 1):
        data = fetch(page)
        rows = data.get("list")
        if not isinstance(rows, list):
            raise ValueError("Unexpected provider response")
        for x in rows:
            if not isinstance(x, dict):
                continue
            i = x.get("id")
            created = x.get("created_time")
            if not isinstance(i, str) or not ID.fullmatch(i) or i in seen:
                continue
            if x.get("explicit") is not False or x.get("verified") is not True or x.get("language") != "en":
                continue
            if not isinstance(created, (int, float)) or not cutoff <= created <= now.timestamp() + 60:
                continue
            seen.add(i)
            ids.append(i)
            if len(ids) == LIMIT:
                break
        if len(ids) == LIMIT or not data.get("has_more"):
            break
    if not ids:
        raise RuntimeError("No eligible current videos; preserve the preceding snapshot")
    return {"source": SOURCE, "sourceRank": "visited-today", "regionFilter": "US",
            "languageFilter": "en", "publishedWindowHours": 24,
            "generatedAt": now.isoformat().replace("+00:00", "Z"),
            "refreshHours": 6, "ids": ids}

def main():
    p = argparse.ArgumentParser()
    p.add_argument("--output", default="data/trending-links.json")
    p.add_argument("--archive", default="data/trending-archive.json")
    args = p.parse_args()
    result = select()
    out = Path(args.output)
    out.parent.mkdir(parents=True, exist_ok=True)
    temp = out.with_suffix(".tmp")
    temp.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    archive = Path(args.archive)
    if archive.exists():
        history = json.loads(archive.read_text(encoding="utf-8"))
        if not isinstance(history.get("snapshots"), list):
            raise ValueError("Existing archive invalid; refusing overwrite")
    else:
        history = {"source": SOURCE, "snapshots": []}
    # Store only source identifiers and dates, never copied videos or title metadata.
    history["snapshots"].append({"generatedAt": result["generatedAt"], "ids": result["ids"]})
    archive.parent.mkdir(parents=True, exist_ok=True)
    archive_temp = archive.with_suffix(".tmp")
    archive_temp.write_text(json.dumps(history, separators=(",", ":")) + "\n", encoding="utf-8")
    archive_temp.replace(archive)
    temp.replace(out)
    print("Updated link-only daily ranking:", len(result["ids"]), "unique videos at", result["generatedAt"])
    return 0

if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, ValueError, RuntimeError) as e:
        print("Trending refresh failed:", type(e).__name__, file=sys.stderr)
        sys.exit(1)
