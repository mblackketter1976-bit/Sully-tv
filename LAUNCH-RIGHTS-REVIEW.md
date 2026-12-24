# Launch safety gate (review branch, not legal approval)

Flicktown starts with zero direct playback, recording and mid-roll grants. No HLS/video probe or hidden children’s playback test runs in the background. Existing discovery metadata, original direct/source URLs, guide schedules and user recordings are retained; review candidates are not automatically shown as playable. User-initiated official-provider watch pages open the provider's own player in a new tab. The source-page list is not a claim that Flicktown owns or can broadcast the media.

## Permission schema
Only an authorized rights reviewer may add a `direct` entry in `data/playback-permissions.json`. Include exact `kind` ("live" or "on-demand"), `id` (channel or title's catalog ID), exact `sourceUrl` (HTTPS), `rightsStatus` ("approved"), `streamingAllowed` true, `commercialAllowed` true, `territory` ("worldwide"; no geofence), `musicStatus` ("none" or "public-domain" independently confirmed), `licenseUrl`, `evidenceUrls` (independent exact edition and soundtrack evidence), `licensor`, `attribution`, and `reviewedAt` date. Do not add a grant merely because a stream is public, decodable, or CORS-enabled. No protected music is to be fetched from external sources. Exact local acquisition approval and a playback sample are not streaming permission. Request licenses and counsel review before broad distribution.

Separate explicit `recordingAllowed` plus `recordingEvidenceUrls` and `midrollAllowed` plus `midrollEvidenceUrls` are required; midroll also requires existing separate house-ad-permissions.json channel + source grant. Missing, duplicate or ambiguous permission is denied. No grant has been added.

Official watch pages: `externalChannels` records require exact channel ID, `linkType: "official-watch-page"`, an HTTPS `watchUrl`, source evidence and review date. These are external links only, not stream permissions. The 14 starter links were found in broadcaster-owned pages (CBS national and regional news, ABC News Live). The remaining listings are held pending official page review; the source guide and original JSON are left intact.

Before launch: confirm hosting and provider/metadata terms, artwork rights, operator privacy/retention and rights-contact/takedown process, and children's privacy compliance. Parent/caregiver mode is a limited improvement, not COPPA clearance. Local browser storage and existing user recordings are not deleted. No trackers are added. Do not activate direct streaming, recording or midroll ads as a workaround for permissions.

Test fixtures explicitly approve synthetic URLs and deny nonmatching ones. Browser tests intercept third-party network requests; no protected media is played.
