#!/usr/bin/env python3
"""Build a small TVmaze link-only map for current W2TCH TV rankings."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, date, timedelta, timezone
import json
from pathlib import Path
import re
import sys
import threading
import time
import unicodedata
from urllib.error import HTTPError, URLError
from urllib.parse import urlparse
from urllib.request import Request, HTTPRedirectHandler, build_opener

API = "https://api.tvmaze.com/lookup/shows?imdb="
UA = "FlicktownArtwork/1.0 (+https://github.com/mblackketter1976-bit/Sully-tv)"
RECHECK = timedelta(days=7)
MAX_RESPONSE = 500_000
# An IMDb lookup may redirect once; starts spaced >1s keep total requests
# under TVmaze's 20 requests per 10 seconds guidance even with redirects.
START_INTERVAL = 1.2
START_LOCK = threading.Lock()
LAST_START = 0.0
BACKOFF_UNTIL = 0.0

class SafeRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        p = urlparse(newurl)
        if p.scheme != "https" or p.netloc != "api.tvmaze.com" or not re.fullmatch(r"/shows/\d+", p.path) or p.query or p.fragment:
            raise ValueError("Unexpected TVmaze redirect")
        return super().redirect_request(req, fp, code, msg, headers, newurl)

def normal_title(value):
    if not isinstance(value, str):
        return ""
    return " ".join(unicodedata.normalize("NFKC", value).replace("’","'").replace("–","-").replace("—","-").split()).casefold()

def valid_imdb(value):
    return isinstance(value, str) and re.fullmatch(r"tt\d+", value) is not None

def valid_image(value):
    if not isinstance(value, str):
        return False
    p = urlparse(value)
    return p.scheme == "https" and p.netloc == "static.tvmaze.com" and not p.query and not p.fragment and re.fullmatch(r"/uploads/images/medium_portrait/\d+/\d+\.(?:jpg|jpeg|png|webp)", p.path, re.I) is not None

def valid_source(value, source_id):
    if not isinstance(value,str) or type(source_id) is not int or source_id <= 0:
        return False
    p = urlparse(value)
    return p.scheme == "https" and p.netloc == "www.tvmaze.com" and not p.query and not p.fragment and re.fullmatch(rf"/shows/{source_id}/[^/]+/?", p.path) is not None

def exact_match(item, show, now):
    """Return only the permitted URL plus identity and attribution metadata."""
    if not isinstance(show, dict):
        return None
    ext = show.get("externals")
    image = show.get("image")
    if not isinstance(ext,dict) or not isinstance(image,dict):
        return None
    imdb = item.get("imdb_id")
    if not valid_imdb(imdb) or ext.get("imdb") != imdb:
        return None
    if not normal_title(item.get("title")) or normal_title(item.get("title")) != normal_title(show.get("name")):
        return None
    year = item.get("year")
    try:
        premiered = date.fromisoformat(show.get("premiered")).year
    except (ValueError, TypeError):
        return None
    if type(year) is not int or premiered != year:
        return None
    source_id, source_url = show.get("id"),show.get("url")
    if not valid_image(image.get("medium")) or not valid_source(source_url,source_id):
        return None
    return {"imdb_id":imdb,"title":item["title"],"year":year,
            "url":image["medium"],"source_url":source_url,
            "source_id":source_id,"verified_at":now.isoformat()}

def matching_prior(item, old):
    return (isinstance(old,dict) and valid_imdb(item.get("imdb_id"))
            and old.get("imdb_id")==item.get("imdb_id")
            and old.get("title")==item.get("title")
            and type(item.get("year")) is int and old.get("year")==item.get("year")
            and valid_source(old.get("source_url"),old.get("source_id"))
            and valid_image(old.get("url")))

def recent(old,now):
    try:
        checked = datetime.fromisoformat(old["verified_at"])
        return timedelta(0) <= now-checked < RECHECK
    except (ValueError, TypeError, KeyError):
        return False

def request_start():
    global LAST_START
    with START_LOCK:
        time.sleep(max(0, LAST_START+START_INTERVAL-time.monotonic(), BACKOFF_UNTIL-time.monotonic()))
        LAST_START=time.monotonic()

def pause_after_limit(exc):
    global BACKOFF_UNTIL
    try:
        delay=max(5,min(30,int(exc.headers.get("Retry-After","5"))))
    except (ValueError, TypeError):
        delay=5
    with START_LOCK:
        BACKOFF_UNTIL=max(BACKOFF_UNTIL,time.monotonic()+delay)

def lookup(imdb):
    """Return a show or None for definitive not found. Raise on transient errors."""
    for attempt in range(2):
        request_start()
        opener=build_opener(SafeRedirect)
        try:
            with opener.open(Request(API+imdb,headers={"User-Agent":UA,"Accept":"application/json"}),timeout=12) as response:
                data=response.read(MAX_RESPONSE+1)
            break
        except HTTPError as exc:
            exc.close()
            if exc.code==404:
                return None
            if exc.code==429:
                pause_after_limit(exc)
                if attempt==0:
                    continue
            raise
    if len(data)>MAX_RESPONSE:
        raise ValueError("Oversized API response")
    payload=json.loads(data)
    if not isinstance(payload,dict):
        raise ValueError("Unexpected API response")
    return payload

def refresh(chart, prior, now=None, getter=lookup, workers=4):
    now = now or datetime.now(timezone.utc)
    shows=chart["shows"]
    if len(shows)!=100 or {x["rank"] for x in shows}!=set(range(1,101)):
        raise ValueError("Incomplete chart; no update")
    day=date.fromisoformat(chart["date"])
    if day>now.date() or (prior.get("pulse_date") and date.fromisoformat(prior["pulse_date"])>day):
        raise ValueError("Invalid or stale ranking date; no update")
    existing=prior.get("artwork",{})
    result={}
    stats={"cached":0,"verified":0,"missing_or_mismatch":0,"transient":0,"retained":0,"no_identity":0}
    pending=[]
    for item in shows:
        imdb=item.get("imdb_id")
        if not valid_imdb(imdb) or not item.get("title") or type(item.get("year")) is not int:
            stats["no_identity"]+=1
            continue
        old=existing.get(imdb)
        old=old if matching_prior(item,old) else None
        if old and recent(old,now):
            result[imdb]=old
            stats["cached"]+=1
        else:
            pending.append((item,old))
    # No images are downloaded. Only the API JSON is fetched.
    def task(pair):
        item,old=pair
        try:
            show=getter(item["imdb_id"])
            return item,exact_match(item,show,now),old,False
        except (URLError,TimeoutError,ValueError,OSError) as exc:
            print(f"Transient lookup {item['imdb_id']}: {type(exc).__name__}",file=sys.stderr)
            return item,None,old,True
    with ThreadPoolExecutor(max_workers=workers) as pool:
        for item,new,old,error in pool.map(task,pending):
            key=item["imdb_id"]
            if error:
                stats["transient"]+=1
                if old:
                    result[key]=old
                    stats["retained"]+=1
            elif new:
                result[key]=new
                stats["verified"]+=1
            else:
                # Definitive absence or identity mismatch: remove artwork.
                stats["missing_or_mismatch"]+=1
    if pending and stats["transient"]==len(pending) and not stats["cached"]:
        raise RuntimeError("TVmaze unavailable; retaining previous published snapshot")
    print(json.dumps(stats),file=sys.stderr)
    return {"source":"TVmaze","source_url":"https://www.tvmaze.com/api",
            "license":"CC BY-SA 4.0 (API data; image rights remain with owners)",
            "license_url":"https://creativecommons.org/licenses/by-sa/4.0/",
            "image_permission_url":"https://www.tvmaze.com/threads/6552/using-posters-and-data-from-tvmaze-api-on-a-commercial-website",
            "note":"TVmaze-authorized direct CDN links; no images copied or rehosted. Identity matched by IMDb ID, title and first-air year. Extracted URL map adapted from TVmaze API (CC BY-SA 4.0). Matching chart identities from W2TCH Pulse (CC BY 4.0).",
            "chart_source_url":"https://w2tch.com/press/",
            "pulse_date":chart["date"],"artwork":result}

def publish(out, result, old, now):
    if {k:v for k,v in old.items() if k!="updated_at"}==result:
        print("No artwork updates.",file=sys.stderr)
        return False
    result=dict(result,updated_at=now.isoformat())
    out.parent.mkdir(parents=True,exist_ok=True)
    tmp=out.with_suffix(".tmp")
    tmp.write_text(json.dumps(result,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
    tmp.replace(out)
    return True

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--pulse",type=Path,default=Path("data/trending-pulse.json"))
    p.add_argument("--output",type=Path,default=Path("data/trending-tvmaze-artwork.json"))
    p.add_argument("--print-json",action="store_true")
    args=p.parse_args()
    chart=json.loads(args.pulse.read_text(encoding="utf-8"))
    prior=json.loads(args.output.read_text(encoding="utf-8")) if args.output.exists() else {}
    now=datetime.now(timezone.utc)
    result=refresh(chart,prior,now)
    if args.print_json:
        print(json.dumps(dict(result,updated_at=now.isoformat()),indent=2,ensure_ascii=False))
    else:
        publish(args.output,result,prior,now)

if __name__=="__main__":
    main()
