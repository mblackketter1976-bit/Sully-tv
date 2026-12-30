#!/usr/bin/env python3
"""Stop adult, untrusted or uncontrolled content before it is published.

Offline: reads the repository only. Exit 0 when everything passes, 1 with a list of problems otherwise.
Problems name the list and record id, never the title, so an adult title is not repeated in public logs.
"""
import argparse
import hashlib
import json
import re
import sys
from pathlib import Path
from urllib.parse import urlsplit

POLICY = "data/content-policy.json"
SHOWN = ("data/provider-titles.json", "data/free-source-titles.json")
CANDIDATES = ("data/legal-library.json", "data/archive-titles.json", "data/acquisition-manifest.json")
TEXT_LISTS = ("data/trending-pulse.json", "data/trending-tvmaze-artwork.json", "data/tv-guide.json",
              "data/channel-index.json", "luna-videos.json")
PAGES = ("index.html", "house-ads.js", "house-commercials.html", "sw.js")
ADULT_RATINGS = {"X", "XXX", "NC-17", "R18", "R18+", "X18+"}
# Anything that would let a visitor send a file or text to a server, or let a page embed an arbitrary site.
FORBIDDEN = {
    "file upload field": r"""type\s*=\s*\\?["']?file\b|\.type\s*=\s*["']file["']""",
    "upload or submission": r"""\bFormData\b|sendBeacon|showOpenFilePicker|method\s*[:=]\s*\\?["'](?:post|put|patch)["']""",
    "live connection": r"\bnew\s+(?:WebSocket|RTCPeerConnection|EventSource)\b",
    "embedded page": r"""<(?:iframe|embed|object|frame)\b|createElement\(\s*["'](?:embed|object|frame)["']|\bsrcdoc\b""",
}


def load(root, name):
    return json.loads((root / name).read_text(encoding="utf-8"))


def digest(record_id):
    return hashlib.sha256(str(record_id).encode("utf-8")).hexdigest()


def texts(value):
    if isinstance(value, dict):
        for v in value.values():
            yield from texts(v)
    elif isinstance(value, list):
        for v in value:
            yield from texts(v)
    elif isinstance(value, str):
        yield value


class Policy:
    def __init__(self, data):
        self.data = data
        self.blocked = re.compile(data["blockedPattern"], re.I)
        self.review = re.compile(data["reviewPattern"], re.I)
        self.withheld = {x["id"] for x in data["withheld"]}
        self.reviewed = data["reviewed"]

    def refuse(self, record):
        """Why a record may not be stored at all, or None. The discovery jobs call this before adding anything."""
        if digest(record.get("id", "")) in self.withheld:
            return "withheld after review"
        if record.get("is_nsfw") or record.get("explicit") is True or record.get("adult") is True:
            return "marked adult by its source"
        if str(record.get("rating", "")).upper() in ADULT_RATINGS:
            return "adult rating"
        # Hyphens and underscores join words in ids and addresses.
        joined = re.sub(r"[_\-/%]+", " ", " ".join(texts(record)))
        if self.blocked.search(joined) or any(self.blocked.search(t) for t in texts(record)):
            return "adult term"
        return None


def policy(root=Path(".")):
    return Policy(load(root, POLICY))


def host_problem(url, allowed):
    parts = urlsplit(str(url or ""))
    if parts.scheme != "https" or parts.username or parts.password or parts.port:
        return "not a plain https address"
    return None if parts.hostname in allowed else "site is not on the trusted list: " + str(parts.hostname)


def check_data(root, rules):
    problems = []
    for name in SHOWN + CANDIDATES:
        if not (root / name).exists():
            continue
        shown = name in SHOWN
        for item in load(root, name).get("items", []):
            where = name + " " + (digest(item.get("id"))[:12] if rules.refuse(item) else str(item.get("id")))
            reason = rules.refuse(item)
            if reason:
                problems.append(where + ": " + reason)
            if shown:
                bad = host_problem(item.get("url"), rules.data["catalogueHosts"])
                if bad and item.get("url") not in rules.data["exactLinks"]:
                    problems.append(where + ": " + bad)
                if rules.review.search(" ".join([str(item.get("title", "")), *map(str, item.get("genres") or [])])) \
                        and not str(rules.reviewed.get(str(item.get("id")), "")).strip():
                    problems.append(where + ": needs a person's review before it is shown")
    for name in TEXT_LISTS:
        if (root / name).exists() and any(rules.blocked.search(t) for t in texts(load(root, name))):
            problems.append(name + ": adult term")
    grants = load(root, "data/playback-permissions.json")
    if grants.get("mode") != "default-deny":
        problems.append("data/playback-permissions.json: must stay default-deny")
    for entry in grants.get("externalChannels", []):
        bad = host_problem(entry.get("watchUrl"), rules.data["channelHosts"])
        if bad:
            problems.append("channel " + str(entry.get("id")) + ": " + bad)
    return problems


def check_pages(root, rules):
    problems = []
    names = [n for n in PAGES if (root / n).exists()]
    names += sorted(str(p.relative_to(root)) for p in (root / "features").glob("*.js"))
    for name in names:
        text = (root / name).read_text(encoding="utf-8")
        for label, pattern in FORBIDDEN.items():
            if re.search(pattern, text, re.I):
                problems.append(name + ": " + label)
        for host in sorted({h.lower() for h in re.findall(r"https?://([a-zA-Z0-9.-]+\.[a-z]+)", text)}):
            if host not in rules.data["siteHosts"]:
                problems.append(name + ": outside site is not on the trusted list: " + host)
    index = (root / "index.html").read_text(encoding="utf-8")
    # One fixed player for three hand-picked official uploads. Its address must be a constant site plus a listed id.
    frames = re.findall(r"""createElement\(\s*["']iframe["']\s*\)[^\n]*?\.src\s*=\s*["']https://([^/"']+)/""", index)
    if len(frames) != len(re.findall(r"""createElement\(\s*["']iframe["']""", index)) \
            or any(h not in rules.data["embedHosts"] for h in frames):
        problems.append("index.html: an embedded player does not use a trusted fixed address")
    if "frame-src https://" + " https://".join(rules.data["embedHosts"]) + ";" not in index:
        problems.append("index.html: the browser rule that limits embedded pages is missing or different")
    if "archive-titles.json" in index:
        problems.append("index.html: the unreviewed Internet Archive list must not be shown")
    if "const sofaheadBlocked=/" + rules.data["blockedPattern"] + "/i;" not in index:
        problems.append("index.html: sofaheadBlocked does not match " + POLICY)
    for key, value in (("sofaheadTrusted", "catalogueHosts"), ("sofaheadExact", "exactLinks")):
        if "const " + key + "=new Set(" + json.dumps(rules.data[value], separators=(",", ":")) + ");" not in index:
            problems.append("index.html: " + key + " does not match " + POLICY)
    return problems


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--root", default=".")
    p.add_argument("--data-only", action="store_true", help="Skip the page checks (used by jobs that only change lists)")
    args = p.parse_args()
    root = Path(args.root)
    rules = policy(root)
    problems = check_data(root, rules) + ([] if args.data_only else check_pages(root, rules))
    for line in problems:
        print("::error::" + line)
    print("Content safeguards: " + (str(len(problems)) + " problem(s)" if problems else "passed"))
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
