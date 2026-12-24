#!/usr/bin/env python3
"""Review source metadata only. Do not fetch external audiovisual samples."""
import datetime as dt
import json
import re
import subprocess
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from discover_library import request, plain

CATALOG = Path("data/legal-library.json")
UA = {"User-Agent": "SullyTVLibraryVerification/1.0 (https://github.com/mblackketter1976-bit/Sully-tv)"}
SAMPLE_LIMIT = 1024 * 1024
BATCH = 10
MIN_SECONDS = {"movie": 40*60, "show": 15*60, "documentary": 15*60, "short": 2*60}
EXCLUDE = re.compile(r"\b(trailers?|teasers?|excerpts?|fragments?|clips?|preview|test footage|compilation|restor(?:ed|ation)|reconstruction|reaction|review)\b", re.I)
DATE = re.compile(r"\b(18\d\d|19[0-2]\d|1930)\b")


def safe_url(url, host):
    u = urllib.parse.urlsplit(url)
    return u.scheme == "https" and u.hostname == host and not u.username and not u.password


def get_info(ids):
    data = request({"action":"query","pageids":"|".join(ids),"prop":"imageinfo",
                    "iiprop":"url|mime|metadata|extmetadata",
                    "iiextmetadatafilter":"LicenseShortName|LicenseUrl|Artist|Credit|ImageDescription|Copyrighted",
                    "format":"json","formatversion":2})
    return {str(p.get("pageid")):p for p in data.get("query",{}).get("pages",[])}


def candidate(item, page):
    """No ambiguous or partial film is automatically published."""
    info = (page.get("imageinfo") or [{}])[0]
    meta = info.get("extmetadata", {})
    field = lambda k: plain((meta.get(k) or {}).get("value",""))
    title = str(page.get("title","")).removeprefix("File:").rsplit(".",1)[0]
    description = field("ImageDescription")
    kind = item.get("kind")
    if kind not in MIN_SECONDS or EXCLUDE.search(title+" "+description) or not title:
        return None
    # Be conservative: public-domain early films or clearly government-produced
    # documentaries/episodes only; other creator claims should receive review.
    license_name = field("LicenseShortName").lower().replace(" ","-")
    if license_name not in {"public-domain","pd","cc0"} or field("Copyrighted").lower()=="true":
        return None
    government = bool(re.search(r"\b(National Aeronautics and Space Administration|NASA|United States Department of Agriculture|U\.S\. National Archives|National Archives and Records Administration)\b", field("Artist"), re.I))
    if re.search(r"\b(third.party|associated press|Reuters|AFP|copyrighted material)\b",description,re.I):
        return None
    early = bool(DATE.search(title) and re.search(r"\b(silent film|American film|film directed|feature film)\b",description,re.I))
    if not (government or (kind in {"movie","show"} and early)):
        return None
    fields = {m.get("name"):m.get("value") for m in info.get("metadata",[]) if isinstance(m,dict)}
    duration = fields.get("playtime_seconds")
    if not isinstance(duration,(float,int)) or not MIN_SECONDS[kind] <= duration <= 4*3600:
        return None
    url = info.get("url","")
    if not safe_url(url,"upload.wikimedia.org") or info.get("mime") not in {"video/webm","video/mp4","video/ogg"}:
        return None
    source = info.get("descriptionurl") or "https://commons.wikimedia.org/wiki/"+urllib.parse.quote(page["title"].replace(" ","_"),safe=":_/()")
    if not safe_url(source,"commons.wikimedia.org"):return None
    return {"url":url,"source":source,"duration":round(duration),"license":license_name,
            "licenseUrl":field("LicenseUrl"),"attribution":field("Artist") or field("Credit")}


def verify():
    data=json.loads(CATALOG.read_text())
    items=data["items"]
    pending=[i for i in items if i.get("status")=="pending-playback" and i.get("kind") in MIN_SECONDS and re.fullmatch(r"commons:\d+",i.get("id",""))]
    # Examine full-length film and show candidates first; rotate deterministically
    # by most recent attempted date so a bad item never starves the queue.
    pending.sort(key=lambda x:(x.get("verificationAttempt",""),0 if x["kind"] in {"movie","show"} else 1,x["id"]))
    chosen=pending[:BATCH]
    if not chosen:
        print("No pending long-form candidates")
        return 0
    try: pages=get_info([i["id"].split(":")[1] for i in chosen])
    except (OSError,ValueError) as e:
        print("Metadata verification deferred:",e)
        return 0
    if not pages:
        print("Metadata verification deferred: source returned no pages")
        return 0
    today=dt.datetime.now(dt.timezone.utc).date().isoformat()
    added=0
    for item in chosen:
        checked=pages.get(item["id"].split(":")[1])
        if not checked:continue
        result=candidate(item,checked)
        if not result:
            item["verificationAttempt"]=today
            continue
        item["verificationAttempt"]=today
        item["playback"]={"type":"direct","url":result["url"]}
        item["durationSeconds"]=result["duration"]
        item["rights"].update(basis=result["license"],source=result["source"],licenseUrl=result["licenseUrl"],attribution=result["attribution"],metadataSampledAt=today)
        item["lastChecked"]=today
        item["rightsStatus"]="needs-review"
        item["playbackStatus"]="unverified"
        item["playbackCheck"]="Metadata duration confirmed; no media fetched or rights approved"
        added+=1
        print("Metadata checked",item["title"],result["duration"],"seconds")
    CATALOG.write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print("New metadata checks (not rights/playback approved):",added)
    return added


if __name__ == "__main__":
    verify()
