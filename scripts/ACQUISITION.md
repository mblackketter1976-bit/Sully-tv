# Rights-reviewed local media acquisition

The six-hour workflows discover **candidate metadata only**. Commons and Archive uploader licenses are claims, not clearance. Discovery does not approve, fetch full media, or advertise titles as playable. Existing catalog records are not deleted by these jobs. A human or authorized reviewer must independently document the exact edition, soundtrack and other third-party rights, worldwide redistribution and commercial permission, and full runtime before adding it to the separate `data/acquisition-manifest.json` allowlist. No DRM, login wall, HLS capture or commercial streaming scrape.

## Acquisition manifest v1
Each item has id (stable filename-safe work/edition identifier), title, year, kind, languages (ISO audio language codes, or silent), durationSeconds, sourceUrl, downloadUrl (exact direct HTTPS video file), rightsStatus: approved, reviewedAt (ISO date), and rights with basis, licenseUrl, evidenceUrls, licensor, attribution, territory: worldwide, downloadAllowed, redistributionAllowed, commercialAllowed, soundtrackCleared (all true), musicStatus: none or public-domain with independent music evidence included in evidenceUrls. A protected or unknown soundtrack blocks remote media acquisition even if the film may legally be shared. Optional sha256 from publisher. Use different IDs for different dubs or editions. Evidence must explicitly concern the identified edition; a public-domain work may have a protected later soundtrack or restoration.

## Run locally, outside the repository
Dry run (no media network):
```
python scripts/acquire_reviewed_media.py --storage "D:\FlicktownMedia"
```
Only after reviewing the eligible list, execute:
```
python scripts/acquire_reviewed_media.py --storage "D:\FlicktownMedia" --download
```
The defaults are 2 GiB per file, 4 GiB per run, 10 GiB disk-space reserve. Change caps via `--max-file-gib`, `--max-run-gib`, `--reserve-gib` only when storage has been verified. Files are sorted into english/spanish/foreign/silent with a JSON sidecar retaining provenance and SHA256. Exact URL redirects are blocked for manual review; a failed partial is retained and skipped next run; no unsafe resume. Review it separately; never overwrite existing files or publish a partial. GitHub Actions refuses `--download`; no media goes into GitHub, Actions artifacts, or GitHub Pages. A local scheduler can run the command on an owner's authorized PC only after storage and network budget are approved. Offline fixture: `python scripts/test_acquire_reviewed_media.py`.

Public source links and authorized on-site playback must be treated separately from actual downloaded inventory. Rehosting needs a separately authorized, capacity-appropriate host; downloads are not automatic permission to insert ads or alter works.
