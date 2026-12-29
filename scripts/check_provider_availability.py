#!/usr/bin/env python3
"""Re-check whether a rotating free provider still offers the exact title pages we link to.

DISABLED: no provider is approved yet. A host works only after a person reviews that provider's
terms on automated access and records it in TERMS_REVIEWED. Until then nothing is requested.

Once enabled it is report-only by default; --write updates `availability` in
data/provider-titles.json. It reads public title pages only: no sign-in, media or player requests.
Every record is kept. Only explicit positive evidence becomes "available"; doubt is "unverified".
"""
import argparse
import datetime as dt
import html
import json
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.request
import urllib.robotparser
from pathlib import Path
from urllib.parse import urlparse

CATALOG = Path(__file__).resolve().parents[1] / "data/provider-titles.json"
UA = "FlicktownLinkCheck/1.0 (+https://github.com/mblackketter1976-bit/Sully-tv)"
HOSTS = {"tubitv.com"}
REGIONS = {"US"}
# host -> {"reviewedBy": name, "reviewedAt": YYYY-MM-DD, "terms": URL}. Deliberately empty.
TERMS_REVIEWED = {}
MONTHS = {m: n for n, m in enumerate("jan feb mar apr may jun jul aug sep oct nov dec".split(), 1)}


def visible_text(page):
    page = re.sub(r"(?is)<!--.*?-->|<(script|style|noscript|template)\b.*?</\1>", " ", page)
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"(?s)<[^>]+>", " ", page))).strip()


def title_id(url):
    match = re.match(r"^/(movies|tv-shows|series|live)/(\d+)(?:/|$)", urlparse(url).path)
    return match.groups() if match else (None, None)


def same_site(url, host):
    """HTTPS, the exact host, the default port and no credentials."""
    try:
        parts = urlparse(url)
        return parts.scheme == "https" and parts.hostname == host and parts.port in (None, 443) and not parts.username and not parts.password
    except ValueError:
        return False


def plain(title):
    title = unicodedata.normalize("NFKC", title).replace("\u2013", "-").replace("\u2014", "-").replace("\u2019", "'")
    return re.sub(r"\s+", " ", re.sub(r"\s*\(\d{4}\)\s*$", "", title)).strip().casefold()


def classify(requested, final, content_type, page, title, year, region, today):
    """Return (status, detail, extra). Every check must pass before anything is 'available'."""
    host, want, got = urlparse(requested).hostname, title_id(requested), title_id(final)
    if region not in REGIONS:
        return "unverified", "The checking region is not a supported one.", {}
    if host not in HOSTS or not same_site(requested, host) or not same_site(final, host):
        return "unverified", "The address left the provider's own secure site.", {}
    if (content_type or "").split(";")[0].strip().lower() != "text/html":
        return "unverified", "The provider did not return a web page.", {}
    if got[0] == "live" and got[1]:
        return "live-only", "Provider redirected to a live airing page.", {}
    if want[1] is None or got != want:
        return "unavailable", "Provider redirected to a different page: " + urlparse(final).path[:120], {}
    heading = re.search(r"(?is)<title[^>]*>(.*?)</title>", page)
    named = re.fullmatch(r"\s*Watch (.+) \((\d{4})\) - Free (?:Movies|TV Shows) \| Tubi\s*", html.unescape(heading.group(1)) if heading else "")
    if not named or not year or plain(named.group(1)) != plain(title) or int(named.group(2)) != int(year):
        return "unverified", "Page did not carry the exact title and year.", {}
    text = visible_text(page)
    if re.search(r"\bcontent unavailable\b", text, re.I):
        return "unavailable", "Provider page says content unavailable.", {}
    coming = re.search(r"\bComing (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* (\d{1,2})\b", text)
    if coming:
        month, day = MONTHS[coming.group(1).lower()], int(coming.group(2))
        try:
            when = dt.date(today.year, month, day)
            if when < today:
                when = dt.date(today.year + 1, month, day)
        except ValueError:
            return "unverified", "Provider page has an unreadable return date.", {}
        return "scheduled", "Provider page says " + coming.group(0) + ".", {"availableFrom": when.isoformat()}
    if re.search(r"\b(Remind Me|Set Reminder|Coming Soon|Not available)\b", text, re.I):
        return "unverified", "Provider page has a reminder or an unclear notice.", {}
    if not re.search(r"\b(Stream Free|Watch Free|Watch Now|Play Now)\b", text, re.I):
        return "unverified", "Exact page loaded without explicit watch evidence.", {}
    return "available", "Exact title, year and an explicit watch control were on the page. Playback was not tested.", {}


class SameSiteRedirects(urllib.request.HTTPRedirectHandler):
    """Refuse a redirect that leaves the host or HTTPS before following it."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not same_site(newurl, urlparse(req.full_url).hostname):
            raise ValueError("Refused redirect away from the provider's secure site")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def fetch(url, opener=None):
    if not same_site(url, urlparse(url).hostname):
        raise ValueError("HTTPS on the provider's own host is required")
    request = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "en-US,en"})
    opener = opener or urllib.request.build_opener(SameSiteRedirects)
    with opener.open(request, timeout=25) as response:
        content_type = response.headers.get("Content-Type", "")
        allowed = {"text/plain"} if urlparse(url).path == "/robots.txt" else {"text/html", "application/xhtml+xml"}
        if content_type.split(";", 1)[0].strip().lower() not in allowed:
            raise ValueError("Refused non-document response before reading body")
        return response.geturl(), content_type, response.read(4_000_000).decode("utf-8", "replace")


def approved(host):
    review = TERMS_REVIEWED.get(host)
    try:
        return bool(review and review["reviewedBy"].strip() and dt.date.fromisoformat(review["reviewedAt"]) <= dt.date.today() and same_site(review["terms"], urlparse(review["terms"]).hostname))
    except (KeyError, TypeError, ValueError, AttributeError):
        return False


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true", help="update data/provider-titles.json")
    parser.add_argument("--region", required=True, choices=sorted(REGIONS), help="country this machine exits from")
    parser.add_argument("--delay", type=float, default=5.0, help="seconds between requests (minimum 2)")
    args = parser.parse_args(argv)
    allowed = {host for host in HOSTS if approved(host)}
    if not allowed:
        print("Disabled: no provider's terms have been reviewed for automated checks. Nothing was requested.", file=sys.stderr)
        return 2
    today = dt.datetime.now(dt.timezone.utc).date()
    catalog = json.loads(CATALOG.read_text(encoding="utf-8"))
    robots, changed = {}, 0
    for item in catalog["items"]:
        host = urlparse(item.get("url", "")).hostname
        if host not in allowed:
            continue
        if host not in robots:
            robots[host] = urllib.robotparser.RobotFileParser()
            robots[host].parse(fetch(f"https://{host}/robots.txt")[2].splitlines())
        if not robots[host].can_fetch(UA, item["url"]):
            print("SKIP robots.txt", item["title"])
            continue
        time.sleep(max(2.0, args.delay))
        try:
            final, content_type, page = fetch(item["url"])
            status, detail, extra = classify(item["url"], final, content_type, page, item["title"], item.get("year"), args.region, today)
        except urllib.error.HTTPError as error:
            if error.code in (403, 429):
                print("Provider declined automated checks; stopping without changes to the rest.")
                break
            status, detail, extra = ("unavailable" if error.code in (404, 410) else "unverified"), f"HTTP {error.code}", {}
        except (OSError, ValueError) as error:
            print("KEEP (network)", item["title"], str(error)[:80])
            continue
        before = (item.get("availability") or {}).get("status", "none")
        print(f"{before:>11} -> {status:<11} {item['title']} · {detail}")
        changed += before != status
        item["availability"] = {"status": status, **extra, "checkedAt": today.isoformat(), "region": args.region, "method": "automated page review", "detail": detail}
    print(changed, "status change(s).", "Written." if args.write else "Report only.")
    if args.write:
        CATALOG.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
