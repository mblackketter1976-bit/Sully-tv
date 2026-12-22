#!/usr/bin/env python3
"""Index explicitly openly licensed Internet Archive films, without copying media files."""
import json,re,time,os,urllib.parse,urllib.request,urllib.error
from pathlib import Path
OUT=Path("data/archive-titles.json")
HEAD={"User-Agent":"SullyTVCatalog/1.0 (github.com/mblackketter1976-bit/Sully-tv)"}
# Exact license values avoid Archive's failing wildcard URL query.
LICENSES = (
    "https://creativecommons.org/licenses/by/4.0/",
    "https://creativecommons.org/licenses/by-sa/4.0/",
    "https://creativecommons.org/publicdomain/zero/1.0/",
    "https://creativecommons.org/publicdomain/mark/1.0/",
)
LICENSE_QUERY = "(" + " OR ".join('licenseurl:"'+u+'"' for u in LICENSES) + ")"
QUERIES = [
    "mediatype:movies AND collection:feature_films AND year:[1900 TO 1930] AND " + LICENSE_QUERY,
    "mediatype:movies AND collection:prelinger AND " + LICENSE_QUERY,
]
def get(url):
    req=urllib.request.Request(url,headers=HEAD)
    with urllib.request.urlopen(req,timeout=35) as r:
        data=json.load(r)
    if data.get("error") or "response" not in data:
        raise ValueError("Archive search backend did not return valid results")
    return data

def license_ok(url):
    u=urllib.parse.urlsplit(str(url or ""))
    return (u.scheme in ("http","https") and u.netloc=="creativecommons.org"
            and not u.query and not u.fragment
            and "https://creativecommons.org"+u.path.rstrip("/")+"/" in LICENSES)

def genre(text):
 rules={"Comedy":r"comedy|comic|funny|humor","Horror":r"horror|scary|monster|vampire","Action":r"action|martial|adventure","Romance":r"romance|romantic|love","Western":r"western|cowboy","Sci-Fi":r"sci.fi|science fiction|space|alien","Animation":r"animat|cartoon","Documentary":r"documentary|nonfiction","History":r"history|historical|silent|vintage","Nature":r"nature|wildlife|animal","Science":r"science|technology|experiment","Sports":r"sport|football|baseball","Crime":r"crime|mystery|detective","Music":r"music|concert"}
 return [g for g,p in rules.items() if re.search(p,text,re.I)]
def main():
 data=json.loads(OUT.read_text()) if OUT.exists() else {"items":[]}
 found={x["id"]:x for x in data["items"]}
 added=0
 successful=0
 for query in QUERIES:
  for page in [1 + int(os.environ.get("GITHUB_RUN_NUMBER","0")) % 12]:
   try:
    args=[("q",query),("output","json"),("rows","20"),("page",str(page)),("sort[]","identifier asc")]
    args += [("fl[]",k) for k in ("identifier","title","year","description","subject","licenseurl","mediatype","collection","runtime")]
    docs=get("https://archive.org/advancedsearch.php?"+urllib.parse.urlencode(args)).get("response",{}).get("docs",[])
    successful+=1
   except urllib.error.HTTPError as e:
    print("Archive search failed",e.code)
    if e.code in (429,503):
     print("Archive requested backoff; ending the run")
     break
    continue
   except Exception as e:
    print("Search failed",str(e));continue
   for d in docs:
    ident=str(d.get("identifier",""))
    lic=d.get("licenseurl","")
    if isinstance(lic,list):lic=lic[0] if lic else ""
    if not ident or not license_ok(lic):continue
    collections=d.get("collection") or []
    if isinstance(collections,str):collections=[collections]
    if not {"feature_films","prelinger"}.intersection(collections):continue
    title=d.get("title","")
    if isinstance(title,list):title=title[0] if title else ""
    if not title or re.search(r"\b(trailer|excerpt|fragment|clip|test footage)\b",str(title),re.I):continue
    year=str(d.get("year",""))[:4]
    # Only early feature films are linked automatically; Prelinger is a
    # curated institutional archive. These are source links, never direct
    # playback or legal clearance based solely on uploader assertions.
    if "prelinger" not in collections and (not year.isdigit() or not 1900<=int(year)<=1930):continue
    subject=d.get("subject",[])
    if isinstance(subject,str):subject=[subject]
    desc=d.get("description","")
    if isinstance(desc,list):desc=" ".join(map(str,desc))
    tags=genre(" ".join([str(title),str(desc)[:300],*map(str,subject[:12])]))
    # Archive metadata alone does not establish that a video is a complete film.
    # Keep these clearly labeled as unverified source links, not playable movies.
    kind="archive"
    entry={"id":"archive-"+ident,"title":str(title)[:180],"year":year,"kind":kind,"genres":tags,"provider":"Internet Archive","access":"Archive source · rights claim requires review","url":"https://archive.org/details/"+urllib.parse.quote(ident,safe=""),"licenseUrl":lic}
    if entry["id"] not in found:found[entry["id"]]=entry;added+=1
   time.sleep(1)
 if not successful:
  print("No valid Archive response; preserving previous index");return
 data={"updated":time.strftime("%Y-%m-%d"),"description":"Open-license metadata index. Watch on source site; licensing assertions are uploader-provided and require review before rehosting.","items":list(found.values())[:5000]}
 OUT.write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n")
 print("New indexed source links (rights not independently cleared):",added,"Total:",len(data["items"]))
if __name__=="__main__":main()

