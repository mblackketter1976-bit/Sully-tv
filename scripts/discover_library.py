#!/usr/bin/env python3
"""Discover directly playable, freely licensed Wikimedia Commons videos.
Runs in GitHub Actions; standard library only. Existing catalog entries are preserved.
"""
import html
import json
import os
import re
import time
import urllib.parse
import urllib.request
import urllib.error
from pathlib import Path

from check_content_safety import policy

CATALOG = Path("data/legal-library.json")
API = "https://commons.wikimedia.org/w/api.php"
HEADERS = {"User-Agent": "SullyTVLibraryDiscovery/1.0 (GitHub project mblackketter1976-bit/Sully-tv; contact via GitHub)", "Accept": "application/json"}
SEARCHES = [
    "filetype:video película completa", "filetype:video documental español",
    "filetype:video cortometraje animación", "filetype:video episodio televisión",
    "filetype:video film complet", "filetype:video documentaire",
    "filetype:video vollständiger film", "filetype:video dokumentarfilm",
    "filetype:video filme completo", "filetype:video documentário",
    "filetype:video full-length feature film", "filetype:video television episode",
    "filetype:video documentary", "filetype:video short film",
    "filetype:video public domain film", "filetype:video historical film",
    "filetype:video nature wildlife", "filetype:video science",
    "filetype:video space NASA", "filetype:video travel",
    "filetype:video comedy film", "filetype:video animation",
    "filetype:video silent film", "filetype:video educational film",
    "filetype:video western film", "filetype:video romantic comedy",
    "filetype:video horror film", "filetype:video action film",
    "filetype:video sports documentary", "filetype:video true crime",
    "filetype:video cartoons", "filetype:video space documentary",
]
ALLOWED = {"cc0", "public-domain", "pd", "cc-by-4.0", "cc-by-3.0", "cc-by-sa-4.0", "cc-by-sa-3.0"}
VIDEO_EXT = (".webm", ".ogv", ".ogg", ".mp4")
LIMIT_PER_RUN = 60

def request(params):
    url = API + "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=35) as response:
        return json.load(response)

def plain(value):
    return re.sub(r"<[^>]*>", "", html.unescape(str(value or ""))).strip()

def classify(title, description):
    text = (title + " " + description).lower()
    if re.search(r"documentary|documental|documentaire|dokumentarfilm|documentário|nature film|historical film|science film|educational film", text):
        return "documentary"
    if re.search(r"short film|short movie|shortfilm|cortometraje|court métrage|kurzfilm|curta-metragem", text):
        return "short"
    if re.search(r"feature film|full movie|silent film|motion picture|película completa|film complet|vollständiger film|filme completo", text):
        return "movie"
    if re.search(r"episode|episodio|épisode|folge|television series|tv show", text):
        return "show"
    return "other"

def genres_for(title, description):
    """Return conservative catalog tags from source title/description."""
    text = title + " " + description
    patterns = {
        "Animation": r"animation|animated|cartoon",
        "Documentary": r"documentary|educational film",
        "Nature": r"nature|wildlife",
        "Science": r"science|scientific|astronomy",
        "Space": r"nasa|space|astronomy|lunar|telescope",
        "History": r"history|historical|silent film",
        "Comedy": r"comedy|comic",
        "Horror": r"horror",
        "Western": r"western",
        "Sports": r"sports?|football|baseball|basketball",
        "Travel": r"travel",
    }
    return [genre for genre, pattern in patterns.items()
            if re.search(r"\b(?:" + pattern + r")\b", text, re.I)]

def worthwhile(title, description, kind):
    text=(title+" "+description).lower()
    junk=r"test footage|logo|sample clip|animation test|loop animation|render test|tutorial demo|test animation|screensaver|stock footage"
    if re.search(junk,text):return False
    if kind in ("movie","show","short","documentary"):return True
    return bool(re.search(r"nasa|astronomy|wildlife|nature documentary|space mission|history of|science documentary|educational film|animated short",text))

def discover():
    safeguards = policy(Path(__file__).resolve().parents[1])
    data = json.loads(CATALOG.read_text(encoding="utf-8"))
    items = data.setdefault("items", [])
    seen = {str(x.get("id")) for x in items}
    added = 0
    # Rotate a small batch rather than issuing 20 expensive searches at once.
    # Respect source rate-limit responses by stopping this run.
    offset = int(os.environ.get("GITHUB_RUN_NUMBER", "0")) * 4 % len(SEARCHES)
    searches = (SEARCHES[offset:] + SEARCHES[:offset])[:4]
    cursors = data.setdefault("discoveryState", {}).setdefault("commons", {})
    changed = False
    for search in searches:
        if added >= LIMIT_PER_RUN:
            break
        try:
            result = request({"action":"query","generator":"search","gsrsearch":search,"gsrnamespace":6,
                              "gsrlimit":20,"prop":"imageinfo","iiprop":"url|extmetadata|mime|metadata",
                              "format":"json","formatversion":2,**cursors.get(search,{})})
            if "error" in result: raise ValueError("Commons API returned error")
            pages = result.get("query",{}).get("pages",[])
        except urllib.error.HTTPError as exc:
            print("Search failed:", search, exc)
            if exc.code in (429, 503):
                print("Source requested backoff; stopping discovery until next scheduled run.")
                break
            continue
        except Exception as exc:
            print("Search failed:", search, exc)
            continue
        for page in pages:
            if added >= LIMIT_PER_RUN:
                break
            pid = page.get("pageid")
            key = "commons:" + str(pid)
            if not pid or key in seen:
                continue
            title = str(page.get("title","")).removeprefix("File:")
            if not title.lower().endswith(VIDEO_EXT):
                continue
            info = (page.get("imageinfo") or [{}])[0]
            url = info.get("url","")
            if not url.startswith("https://") or not info.get("mime","").startswith("video/"):
                continue
            metadata = info.get("extmetadata") or {}
            def field(name):
                return plain((metadata.get(name) or {}).get("value",""))
            license_code = re.sub(r"\s+", "-", field("LicenseShortName").lower().strip())
            license_url = field("LicenseUrl")
            if license_code not in ALLOWED:
                continue
            # Require a source and a recognizable license; do not assume all Commons uploads are free.
            if license_code not in {"cc0","pd","public-domain"} and not license_url.startswith("https://"):
                continue
            description = field("ImageDescription")
            attribution = field("Artist") or field("Credit")
            source = "https://commons.wikimedia.org/wiki/" + urllib.parse.quote(page["title"].replace(" ","_"),safe=":/_()")
            clean_title = re.sub(r"\.(webm|ogv|ogg|mp4)$","",title,flags=re.I).replace("_"," ").strip()
            if not clean_title:
                continue
            kind=classify(clean_title,description)
            technical = {m.get("name"):m.get("value") for m in info.get("metadata",[]) if isinstance(m,dict)}
            duration = technical.get("playtime_seconds")
            # Search language is only a hint; never claim the soundtrack language.
            declared = field("Language")
            language_hint = search
            if not worthwhile(clean_title,description,kind):
                continue
            item = {"id":key,"title":clean_title,"kind":kind,
                    "year":"","genres":genres_for(clean_title,description),"description":description[:450] or "Freely licensed video on Wikimedia Commons",
                    "poster":"","playback":{"type":"direct","url":url},
                    "rights":{"basis":license_code,"source":source,"licenseUrl":license_url,
                              "attribution":attribution,"notes":"License metadata from Wikimedia Commons; review third-party rights for redistribution"},
                    "status":"pending-playback","rightsStatus":"needs-review","playbackStatus":"unverified",
                    "languageEvidence":declared or "", "discoveryQuery":language_hint,
                    "durationSeconds":duration if isinstance(duration,(int,float)) else None,
                    "metadataChecked":time.strftime("%Y-%m-%d")}
            if safeguards.refuse(item):
                continue
            items.append(item)
            seen.add(key)
            added += 1
        # Advance exact API continuation only when every returned page was processed.
        if added < LIMIT_PER_RUN:
            cursors[search] = result.get("continue",{})
            changed = True
        time.sleep(3)
    if added or changed:
        CATALOG.write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print("Added",added,"new videos; total",len(items))

if __name__ == "__main__":
    discover()

