#!/usr/bin/env python3
"""Publish two link-only CC BY 4.0 W2TCH Daily Pulse charts; fail closed."""
import argparse
import csv
from datetime import date, datetime, timezone
import io
import json
import math
from pathlib import Path
import re
from urllib.parse import urlparse
from urllib.request import Request, urlopen

SOURCE = "https://w2tch.com/data/w2tch-pulse-daily.csv"
SOURCE_URL = "https://w2tch.com/press/"
DATASET = "https://huggingface.co/datasets/w2tch/daily-pulse"
LICENSE_URL = "https://creativecommons.org/licenses/by/4.0/"
UA = "FlicktownPulse/1.0 (+https://github.com/mblackketter1976-bit/Sully-tv)"
REQUIRED = {"date", "media_type", "pulse_rank", "pulse_score", "title", "year",
            "tmdb_id", "imdb_id", "wikidata_id", "url"}
MAX_BYTES = 1_000_000


def parse_chart(csv_text, today=None):
    today = today or datetime.now(timezone.utc).date()
    reader = csv.DictReader(io.StringIO(csv_text))
    if not REQUIRED.issubset(reader.fieldnames or []):
        raise ValueError("Missing Pulse columns")
    charts = {"movie": {}, "tv": {}}
    seen = {"movie": set(), "tv": set()}
    dates = set()
    for row in reader:
        kind = row["media_type"]
        if kind not in charts:
            raise ValueError("Unexpected media type")
        day = date.fromisoformat(row["date"])
        if day > today:
            raise ValueError("Future ranking date")
        dates.add(day)
        rank = int(row["pulse_rank"])
        if not 1 <= rank <= 1000 or rank in charts[kind]:
            raise ValueError("Unexpected or duplicate rank")
        score = float(row["pulse_score"])
        if not math.isfinite(score) or score < 0:
            raise ValueError("Invalid score")
        title = row["title"].strip()
        if not title or len(title) > 500:
            raise ValueError("Invalid title")
        year = int(row["year"]) if row["year"] else None
        ident = row["tmdb_id"]
        if not re.fullmatch(r"[1-9]\d*", ident) or ident in seen[kind]:
            raise ValueError("Invalid or duplicate TMDB identifier")
        seen[kind].add(ident)
        for key, pattern in (("imdb_id", r"tt\d+"), ("wikidata_id", r"Q\d+")):
            if row[key] and not re.fullmatch(pattern, row[key]):
                raise ValueError("Invalid public identifier")
        url = row["url"]
        parts = urlparse(url)
        prefix = "/movies/" if kind == "movie" else "/shows/"
        if (parts.scheme != "https" or parts.netloc != "w2tch.com"
                or not parts.path.startswith(prefix) or parts.query or parts.fragment):
            raise ValueError("Unexpected title link")
        charts[kind][rank] = {"rank":rank, "title":title, "year":year,
                              "score":score, "tmdb_id":ident,
                              "imdb_id":row["imdb_id"] or None,
                              "wikidata_id":row["wikidata_id"] or None, "url":url}
    if len(dates) != 1:
        raise ValueError("Ranking file must have one date")
    for ranks in charts.values():
        if not set(range(1, 101)).issubset(ranks):
            raise ValueError("Incomplete top 100; retaining last valid publication")
        scores = [ranks[n]["score"] for n in range(1, 101)]
        if any(a < b for a, b in zip(scores, scores[1:])):
            raise ValueError("Scores disagree with source rank")
    return {
        "source": "W2TCH Pulse",
        "source_url": SOURCE_URL,
        "dataset_url": DATASET,
        "license": "CC BY 4.0",
        "license_url": LICENSE_URL,
        "metric": "W2TCH Pulse audience-attention score (not streaming views)",
        "note": "Rankings include upcoming titles. Popularity does not indicate availability. Adapted by Flicktown to the first 100 titles per media type.",
        "date": dates.pop().isoformat(),
        "movies": [charts["movie"][n] for n in range(1,101)],
        "shows": [charts["tv"][n] for n in range(1,101)],
    }


def fetch():
    req = Request(SOURCE, headers={"User-Agent": UA, "Accept": "text/csv"})
    with urlopen(req, timeout=30) as response:
        data = response.read(MAX_BYTES + 1)
    if not data or len(data) > MAX_BYTES:
        raise ValueError("Empty or unexpectedly large source file")
    return data.decode("utf-8-sig")


def publish(new, out):
    old = json.loads(out.read_text(encoding="utf-8")) if out.exists() else None
    if old:
        if old["date"] > new["date"]:
            raise ValueError("Stale source date; retaining newer publication")
        # A daily chart is immutable unless W2TCH revises source values.
        if {k:v for k,v in old.items() if k != "updated_at"} == new:
            print("No new chart or revisions: " + new["date"])
            return False
    new = dict(new, updated_at=datetime.now(timezone.utc).isoformat())
    out.parent.mkdir(parents=True, exist_ok=True)
    tmp = out.with_suffix(".tmp")
    tmp.write_text(json.dumps(new, indent=2, ensure_ascii=False, allow_nan=False)+"\n", encoding="utf-8")
    tmp.replace(out)
    print(f"Published {new['date']}: {len(new['movies'])} movies, {len(new['shows'])} shows")
    return True


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--output", type=Path, default=Path("data/trending-pulse.json"))
    p.add_argument("--input-csv", type=Path, help="Offline fixture from W2TCH")
    p.add_argument("--print-json", action="store_true", help="Validate and print without writing")
    args = p.parse_args()
    chart = parse_chart(args.input_csv.read_text(encoding="utf-8-sig") if args.input_csv else fetch())
    if args.print_json:
        chart["updated_at"] = datetime.now(timezone.utc).isoformat()
        print(json.dumps(chart, indent=2, ensure_ascii=False, allow_nan=False))
    else:
        publish(chart, args.output)


if __name__ == "__main__":
    main()
