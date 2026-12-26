#!/usr/bin/env python3
"""Download only individually reviewed, commercial/worldwide redistribution editions."""
import argparse
import datetime as dt
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import sys
import subprocess
import urllib.parse
import urllib.request

GIB = 1024 ** 3
CHUNK = 1024 * 1024
EXTENSIONS = {".mp4", ".webm", ".ogv", ".mkv", ".mov"}
FLAGS = ("downloadAllowed", "redistributionAllowed", "commercialAllowed", "soundtrackCleared")
KINDS = {"movie", "show", "documentary", "short"}
LICENSES = {"cc0", "public-domain", "cc-by-4.0", "cc-by-3.0",
            "cc-by-sa-4.0", "cc-by-sa-3.0", "cc-by-2.5", "written-permission"}


def https(value):
    try:
        u = urllib.parse.urlsplit(value)
        return (u.scheme == "https" and bool(u.hostname) and not u.username
                and not u.password and not u.fragment and u.port in (None, 443))
    except (ValueError, TypeError, AttributeError):
        return False


def review(item):
    """Return the reason for holding an entry without contacting the host."""
    if not isinstance(item, dict):
        return "not an object"
    ident = item.get("id")
    if not isinstance(ident, str) or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]{0,119}", ident):
        return "invalid edition ID"
    if any(not isinstance(item.get(k), str) or not item[k].strip() for k in ("title", "reviewedAt")):
        return "title/review date missing"
    try:
        when = dt.date.fromisoformat(item["reviewedAt"][:10])
        if when > dt.date.today():
            return "future review date"
    except ValueError:
        return "invalid review date"
    if item.get("kind") not in KINDS:
        return "not a full work category"
    try:
        duration = float(item.get("durationSeconds"))
        if not 0 < duration <= 12*3600:
            return "invalid duration"
    except (ValueError, TypeError):
        return "duration missing"
    languages = item.get("languages")
    if not isinstance(languages, list) or not languages or any(
        not isinstance(x, str) or not re.fullmatch(r"(?:[a-z]{2,3}(?:-[a-z0-9]{2,8})?|silent)",x)
        or x in {"und", "unk"} for x in languages):
        return "explicit language or silent required"
    if item.get("rightsStatus") != "approved":
        return "not individually approved"
    r = item.get("rights")
    if not isinstance(r, dict) or r.get("basis") not in LICENSES:
        return "unrecognized rights basis"
    if any(r.get(flag) is not True for flag in FLAGS):
        return "download, commercial, redistribution and soundtrack permission must all be true"
    if r.get("musicStatus") not in {"none","public-domain"}:
        return "embedded music must be independently confirmed absent or public-domain"
    if r.get("territory") != "worldwide":
        return "territory must be worldwide; no geofence is available"
    if not r.get("licensor") or not r.get("attribution"):
        return "licensor or attribution missing"
    if not all(https(x) for x in (r.get("licenseUrl"),item.get("sourceUrl"),item.get("downloadUrl"))):
        return "HTTPS source, license and exact media URL required"
    evidence=r.get("evidenceUrls")
    if not isinstance(evidence,list) or not evidence or not all(https(x) for x in evidence):
        return "review evidence missing"
    ext=Path(urllib.parse.unquote(urllib.parse.urlsplit(item["downloadUrl"]).path)).suffix.lower()
    if ext not in EXTENSIONS:
        return "direct supported media file required"
    return None


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        raise ValueError("Redirect blocked: review and enter the exact final media URL")


def digest(path):
    sha=hashlib.sha256()
    with path.open("rb") as reader:
        for block in iter(lambda:reader.read(CHUNK),b""):
            sha.update(block)
    return sha.hexdigest()


def folder(item):
    langs=item["languages"]
    return "english" if "en" in langs else "spanish" if "es" in langs else "silent" if set(langs) <= {"silent","zxx"} else "foreign"


def local_media_bytes(root):
    """Conservatively count all media and partial files, even interrupted copies."""
    total=0
    if not root.exists():
        return 0
    for path in root.rglob("*"):
        if path.is_symlink():
            continue
        if path.is_file() and (path.suffix.lower() in EXTENSIONS or path.suffix.lower()==".part"):
            total+=path.stat().st_size
    return total


def verify_local(item, root):
    """Local-only full decode. Keep the immutable acquisition note and write a separate result."""
    ext=Path(urllib.parse.unquote(urllib.parse.urlsplit(item["downloadUrl"]).path)).suffix.lower()
    directory=root/folder(item)
    if directory.is_symlink() or directory.resolve().parent!=root:
        raise ValueError("media folder must not redirect outside storage")
    final=directory/(item["id"]+ext)
    note=directory/(item["id"]+".json")
    result=directory/(item["id"]+".verification.json")
    if result.exists():
        print("SKIP verification already recorded:",item["id"]);return
    if not final.is_file() or not note.is_file() or final.is_symlink() or note.is_symlink():
        print("SKIP local edition missing:",item["id"]);return
    record=json.loads(note.read_text(encoding="utf-8"))
    if (record.get("id")!=item["id"] or record.get("downloadUrl")!=item["downloadUrl"]
            or record.get("bytes")!=final.stat().st_size or record.get("sha256")!=digest(final)):
        raise ValueError("local edition differs from acquisition note")
    # Only local absolute paths and file protocol; no embedded remote references.
    probed=subprocess.run(["ffprobe","-v","error","-protocol_whitelist","file,crypto,data",
                           "-show_format","-show_streams","-of","json",str(final)],
                           capture_output=True,text=True,timeout=120,check=True)
    info=json.loads(probed.stdout)
    video=[s for s in info.get("streams",[]) if s.get("codec_type")=="video"]
    audio=[s for s in info.get("streams",[]) if s.get("codec_type")=="audio"]
    duration=float(info.get("format",{}).get("duration",0))
    tolerance=max(10,float(item["durationSeconds"])*0.02)
    if (not video or abs(duration-float(item["durationSeconds"]))>tolerance):
        raise ValueError("local stream missing video or duration differs from approved edition")
    if set(item["languages"])-{"silent","zxx"} and not audio:
        raise ValueError("spoken-language edition has no audio stream")
    if item.get("expectedSha1") and audio:
        raise ValueError("pinned silent edition unexpectedly contains audio; do not decode it")
    subprocess.run(["ffmpeg","-nostdin","-v","error","-xerror","-protocol_whitelist","file,crypto,data",
                    "-i",str(final),"-map","0:v:0","-map","0:a?","-f","null","-"],
                    capture_output=True,timeout=1800,check=True)
    with result.open("x",encoding="utf-8") as f:
        json.dump({"id":item["id"],"sha256":record["sha256"],"playbackStatus":"full-decode-passed",
                   "durationSeconds":duration,"audioStreams":len(audio),"videoStreams":len(video),
                   "verifiedAt":dt.datetime.now(dt.timezone.utc).isoformat()},f,indent=2)
        f.write("\n")
    print("VERIFIED LOCAL",item["id"])


def preflight_exact_silent(item):
    """Recheck Commons file metadata before any media request for pinned silent editions."""
    expected=item.get("expectedSha1")
    if not expected:
        return
    u=urllib.parse.urlsplit(item["sourceUrl"])
    if (u.hostname!="commons.wikimedia.org" or not u.path.startswith("/wiki/File:")
            or not re.fullmatch(r"[0-9a-f]{40}",expected) or set(item["languages"])-{"silent","zxx"}):
        raise ValueError("invalid pinned silent edition")
    query=urllib.parse.urlencode({"action":"query","titles":urllib.parse.unquote(u.path[len("/wiki/"):]),
                  "prop":"imageinfo","iiprop":"url|size|mime|sha1|metadata|extmetadata","format":"json"})
    request=urllib.request.Request("https://commons.wikimedia.org/w/api.php?"+query,
               headers={"User-Agent":"FlicktownRightsReviewedAcquisition/1.0 (metadata only)"})
    with urllib.request.build_opener(NoRedirect()).open(request,timeout=30) as response:
        info=json.load(response)
    pages=list(info.get("query",{}).get("pages",{}).values())
    files=pages[0].get("imageinfo",[]) if len(pages)==1 else []
    if len(files)!=1:
        raise ValueError("exact Commons metadata unavailable")
    media=files[0]
    fields={row["name"]:row.get("value") for row in media.get("metadata",[])}
    if (media.get("sha1")!=expected or media.get("size")!=item.get("expectedBytes")
            or media.get("url","").split("?")[0]!=item["downloadUrl"]
            or media.get("mime")!="video/webm"
            or media.get("extmetadata",{}).get("LicenseShortName",{}).get("value")!="CC BY 3.0"
            or "video" not in fields or "audio" in fields):
        raise ValueError("pinned silent edition metadata changed or audio status uncertain")


def acquire(item, root, file_cap, run_remaining, reserve, library_cap):
    """Publish a complete copy atomically without overwrite. No unreviewed redirect."""
    dest=root/folder(item)
    dest.mkdir(parents=True,exist_ok=True)
    if dest.is_symlink() or dest.resolve().parent!=root:
        raise ValueError("media folder must not redirect outside storage")
    ext=Path(urllib.parse.unquote(urllib.parse.urlsplit(item["downloadUrl"]).path)).suffix.lower()
    final=dest/(item["id"]+ext)
    part=dest/(item["id"]+ext+".part")
    note=dest/(item["id"]+".json")
    if final.exists() or note.exists() or part.exists():
        print("SKIP existing file/sidecar/partial (never overwritten):",item["id"])
        return 0
    if shutil.disk_usage(dest).free < reserve:
        raise OSError("free-space reserve reached")
    preflight_exact_silent(item)
    opener=urllib.request.build_opener(NoRedirect())
    req=urllib.request.Request(item["downloadUrl"],headers={
        "User-Agent":"FlicktownRightsReviewedAcquisition/1.0","Accept-Encoding":"identity",
        "Accept":"video/*,application/octet-stream"})
    with opener.open(req,timeout=45) as response:
        if response.geturl()!=item["downloadUrl"]:
            raise ValueError("exact media URL changed")
        content_type=response.headers.get_content_type()
        if not (content_type.startswith("video/") or content_type in {"application/octet-stream","application/ogg","application/x-matroska"}):
            raise ValueError("not a media response")
        size=int(response.headers.get("Content-Length","0"))
        cap=min(file_cap, run_remaining, shutil.disk_usage(dest).free-reserve, library_cap-local_media_bytes(root))
        if size<=0 or size>cap:
            raise ValueError("missing content length or size exceeds per-file/run/disk cap")
        if item.get("expectedSha1") and size!=item.get("expectedBytes"):
            raise ValueError("pinned silent edition size changed")
        # Exclusive mode, never overwrite. Incomplete partial is preserved for diagnosis.
        written=0
        with part.open("xb") as stream:
            while True:
                chunk=response.read(CHUNK)
                if not chunk:break
                if (written+len(chunk)>size or shutil.disk_usage(dest).free-len(chunk)<reserve
                        or local_media_bytes(root)+len(chunk)>library_cap):
                    raise OSError("byte/disk limit reached")
                stream.write(chunk);written+=len(chunk)
            stream.flush();os.fsync(stream.fileno())
        if written!=size:
            raise OSError("incomplete response; partial kept for diagnosis")
        checksum=digest(part)
        if item.get("expectedSha1"):
            sha1=hashlib.sha1()
            with part.open("rb") as reader:
                for block in iter(lambda:reader.read(CHUNK),b""):
                    sha1.update(block)
            if sha1.hexdigest()!=item["expectedSha1"]:
                raise ValueError("pinned silent edition SHA-1 mismatch")
        expected=item.get("sha256")
        if expected and checksum!=str(expected).lower():
            raise ValueError("approved checksum mismatch")
        # link creates name atomically and fails if it exists (NTFS/POSIX).
        # No fallback overwrite. Unsupported filesystems fail safely.
        os.link(part,final)
        metadata={**item,"downloadedAt":dt.datetime.now(dt.timezone.utc).isoformat(),
                  "fileName":final.name,"bytes":written,"sha256":checksum,"playbackStatus":"pending-full-decode"}
        with note.open("x",encoding="utf-8") as f:
            json.dump(metadata,f,ensure_ascii=False,indent=2);f.write("\n")
        # Only remove our own redundant staging name, not user content.
        part.unlink()
        print("ACQUIRED",item["id"],written,checksum)
        return written


def main(argv=None):
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--manifest",default="data/acquisition-manifest.json")
    p.add_argument("--storage",required=True,help="Owner-selected local folder OUTSIDE repository")
    mode=p.add_mutually_exclusive_group()
    mode.add_argument("--download",action="store_true",help="Explicitly enable media transfer; default is dry run")
    mode.add_argument("--verify-local",action="store_true",help="Verify locally stored editions only with FFmpeg/FFprobe (no network)")
    p.add_argument("--max-file-gib",type=float,default=2)
    p.add_argument("--max-run-gib",type=float,default=4)
    p.add_argument("--reserve-gib",type=float,default=20)
    p.add_argument("--max-library-gib",type=float,default=30)
    args=p.parse_args(argv)
    if any(not 0<v<=10000 for v in (args.max_file_gib,args.max_run_gib,args.reserve_gib,args.max_library_gib)):
        p.error("limits must be positive and finite")
    root=Path(args.storage).resolve()
    repo=Path(__file__).resolve().parent.parent
    if root==repo or repo in root.parents:
        p.error("storage must be outside the repository")
    if "GITHUB_ACTIONS" in os.environ and args.download:
        p.error("media downloads are forbidden in GitHub Actions")
    raw=json.loads(Path(args.manifest).read_text(encoding="utf-8"))
    if raw.get("version")!=1 or not isinstance(raw.get("items"),list):
        p.error("unsupported manifest; expected version 1 with items")
    lock=None
    if args.download:
        root.mkdir(parents=True,exist_ok=True)
        lock=root/".flicktown-acquisition.lock"
        try:
            with lock.open("x") as f: f.write(str(os.getpid())+"\n")
        except FileExistsError:
            p.error("acquisition lock exists; another job may be running or ended unexpectedly")
    try:
        return process(raw,args,root)
    finally:
        if lock is not None: lock.unlink()


def process(raw,args,root):
    seen=set();urls=set();remaining=int(args.max_run_gib*GIB);errors=0
    for item in raw["items"]:
        reason=review(item)
        ident=item.get("id","?") if isinstance(item,dict) else "?"
        if reason:
            print("HOLD",ident,reason);continue
        if ident.casefold() in seen or item["downloadUrl"] in urls:
            print("HOLD",ident,"duplicate edition ID or media URL");continue
        seen.add(ident.casefold());urls.add(item["downloadUrl"])
        if args.verify_local:
            try:
                verify_local(item,root)
            except Exception as exc:
                errors+=1
                print("LOCAL VERIFICATION FAILED",ident,str(exc),file=sys.stderr)
            continue
        if not args.download:
            print("ELIGIBLE (dry run; no network)",ident,folder(item),item["title"])
            continue
        if remaining<=0:
            print("STOP run transfer limit reached");break
        if local_media_bytes(root)>=int(args.max_library_gib*GIB):
            print("STOP persistent library cap reached");break
        try:
            remaining-=acquire(item,root,int(args.max_file_gib*GIB),remaining,int(args.reserve_gib*GIB),int(args.max_library_gib*GIB))
        except Exception as exc:
            errors+=1
            print("FAILED",ident,str(exc),file=sys.stderr)
            break  # interrupted partial may have consumed run quota; stop safely
    print("Eligible unique editions:",len(seen),"Transfer failures:",errors)
    return 1 if errors else 0

if __name__=="__main__":
    raise SystemExit(main())
