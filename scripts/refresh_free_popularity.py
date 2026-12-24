"""Refresh a transparent free-catalog ranking from Wikimedia article pageviews.

No video or audio is fetched. No provider scraping or availability inference.
"""
import datetime as dt
import json
import urllib.request
import urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
URL = "https://en.wikipedia.org/w/api.php"
UA = "Flicktown free catalogue popularity (https://github.com/mblackketter1976-bit/Sully-tv)"

def get_stats(articles):
    params = {"action":"query","format":"json","prop":"pageviews",
              "pvipdays":30,"titles":"|".join(articles),"redirects":1}
    aliases={}
    pages={}
    for _ in range(15):
        req = urllib.request.Request(URL+"?"+urllib.parse.urlencode(params),headers={"User-Agent":UA,"Accept":"application/json"})
        with urllib.request.urlopen(req,timeout=45) as r:
            result=json.load(r)
        if "error" in result or "query" not in result:
            raise ValueError("Wikipedia metrics unavailable")
        query=result["query"]
        aliases.update({x["from"]:x["to"] for x in query.get("normalized",[])+query.get("redirects",[])})
        for x in query.get("pages",{}).values():
            if "missing" not in x and x.get("ns")==0 and x.get("pageviews"):
                pages[x["title"]]=x
        if not result.get("continue"): break
        params.update(result["continue"])
    else: raise RuntimeError("Metrics pagination incomplete")
    def resolve(a):
        seen=set()
        while a in aliases and a not in seen:
            seen.add(a);a=aliases[a]
        return a
    return {a:pages.get(resolve(a),{}) for a in articles}

def refresh():
    src=json.loads((ROOT/"data/free-source-titles.json").read_text())
    article_map=dict(src["article_map"])
    article_map.update({i["id"]:i["wikiArticle"] for i in src["items"] if i.get("wikiArticle")})
    # The same date window is applied to every article, not a mix of periods.
    end=dt.datetime.now(dt.timezone.utc).date()-dt.timedelta(days=2)
    start=end-dt.timedelta(days=27)
    dates=[str(start+dt.timedelta(days=i)) for i in range(28)]
    out={}
    articles=sorted(set(article_map.values()))
    for offset in range(0,len(articles),35):
        out.update(get_stats(articles[offset:offset+35]))
    scores={}
    for id,article in article_map.items():
        p=out.get(article,{})
        vals=p.get("pageviews",{})
        if not all(isinstance(vals.get(d),int) and vals[d]>=0 for d in dates):
            continue
        scores[id]={"article":p["title"],"views":sum(vals[d] for d in dates)}
    if len(scores)<len(article_map)*0.7:
        raise RuntimeError(f"Only {len(scores)}/{len(article_map)} exact article metrics; preserve previous snapshot.")
    snapshot={"source":"Wikimedia PageViewInfo","source_url":"https://doc.wikimedia.org/generated-data-platform/aqs/analytics-api/documentation/access-policy.html","license":"CC0 1.0","metric":"English Wikipedia article page views (28 days; interest proxy, not streams)","start":str(start),"end":str(end),"scores":scores}
    dest=ROOT/"data/free-popularity.json"
    dest.write_text(json.dumps(snapshot,ensure_ascii=False,indent=2)+"\n")
    print(f"Rankable {len(scores)}/{len(article_map)} mapped titles: {start} to {end}")
if __name__=="__main__": refresh()
