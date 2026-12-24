# Free-to-watch chart methodology

The movie and show charts use only existing verified direct catalogue records or
free external source links from the viewing directory. Paid, candidate/archive,
generic searches and upcoming releases do not enter the chart. An external link
is not a claim that Flicktown owns or rebroadcasts the film; availability can
rotate by region and provider. No media is downloaded for discovery or ranking.

The common ranking metric is the last 28 complete days of English Wikipedia
article pageviews, with a two-day lag, from PageViewInfo (Wikimedia analytics data:
CC0, https://doc.wikimedia.org/generated-data-platform/aqs/analytics-api/documentation/access-policy.html).
These are attention, not streams, viewers, ratings or a global top chart. Article
identity mappings are exact to the film/series, not actors or generic subjects.
Only mapped records with complete data are assigned contiguous ranks, up to 100.
Unmapped free titles appear separately; we never fill a ranking with guessed
scores. Home genres use the same metric; unranked entries follow.

The initial expanded source directory includes original film editions from
Wikidata/WikiFlix (CC0 facts; source https://www.wikidata.org/wiki/Help:WikiFlix):
film years through 1930, full-film-length Commons source file, Commons page
license identified as public domain, English dialogue or silent-era film.
The entries are external source-page links, not a new rights clearance for
soundtracks, restorations, or rehosting. Alternate titles are not duplicate ranks
when they map to the same Wikipedia article. Where Commons item artwork was
marked public domain, exact image source provenance is included. No protected
studio artwork is downloaded. PBS and PBS KIDS official selected-free-episode
series pages are also included; older episodes may require Passport.

Refresh script uses Wikimedia's public API, honors continuation and does not
request media. It preserves the prior scores when an API response is materially
incomplete. A new source title needs a verified free source and an exact article
mapping before it can be ranked. Previous W2TCH and TVmaze snapshots and artwork
remain intact, but the free charts no longer use unavailable W2TCH titles.
