# Sully TV on demand review

December 22, 2026 · U.S. test branch

## What to try

Open On Demand and choose Movies. Moby Dick and The Girl Said No play in the site. Safety Last! retains the original video and shows that the file lacks audio. Choose Provider links to open outside sources. When browsing a category, links to other services appear below the direct results.

The separate owner-only navigation preview uses the same six selections. Try “Free movies with sound” in Search or ask Sully. The preview explores a different layout and includes a subset of the original catalog. This branch preserves the existing site and its navigation.

## Two reviewed editions

| Original work | File and provenance | Playback measurement |
| --- | --- | --- |
| Moby Dick (1930), Lloyd Bacon | [Commons file](https://commons.wikimedia.org/wiki/File:Moby_Dick_\(1930_film\).webm) · [AFI, Warner Bros. and Vitaphone](https://catalog.afi.com/Film/10817-MOBY-DICK) | 1 h 17 min 37.069 s · 111,658 frames · mean audio level −23.1 dB |
| The Girl Said No (1930), Sam Wood | [Commons file](https://commons.wikimedia.org/wiki/File:The_Girl_Said_No_\(1930\).webm) · [AFI, MGM sound and silent editions](https://catalog.afi.com/Film/9373-THE-GIRL-SAID-NO) | 1 h 31 min 24.086 s · 126,134 frames · mean audio level −33.5 dB |

The catalog pins the reviewed URLs, byte lengths and SHA-256 digests of the 480p VP9/Opus WebM transcodes. Only references and metadata are committed. Source hosts can change the files at those URLs. A change in bytes, cut, dubbing or score needs a fresh review. The player uses the original host and does not enforce the digest in the browser.

The U.S. assessment follows [Duke’s 2026 public domain analysis](https://cspd.law.duke.edu/publicdomainday/2026) and the [Copyright Office’s discussion of motion picture soundtracks](https://www.copyright.gov/comp3/chap800/ch800-performing-arts.pdf). It covers the sound accompanying these original 1930 U.S. releases. No new score was identified in the edition records or inspected credits. The song AFI identifies for the MGM film was [published in 1929](https://levysheetmusic.mse.jhu.edu/collection/044/070a). Separate recordings, modern scores and foreign distribution require their own review. The U.S. label is informational. It does not enforce a geographic restriction.

The opening and closing frames were inspected. The displayed lengths come from the media. AFI gives 70 minutes for Moby Dick and [Turner Classic Movies](https://www.tcm.com/watchtcm/titles/325) gives 77. AFI gives 90 or 92 minutes for The Girl Said No. These feature-length copies have not been compared frame by frame with original negatives.

## Links to other services

The following entries open source pages. They have no player URLs or redistribution approval in the Sully catalog. Durations here are from the source records. End-to-end playback on these outside services remains untested.

| Program | External record | Open issue for direct playback |
| --- | --- | --- |
| The Hitch-Hiker (1953) | [Library of Congress print](https://www.loc.gov/item/2023602025/) · 70 min 58 s | The [Registry list](https://www.loc.gov/free-to-use/public-domain-films-from-the-national-film-registry/) identifies the film as public domain. Confirm the scope for the Leith Stevens score in this print. |
| Paywall, The Business of Scholarship (2018) | [Commons file](https://commons.wikimedia.org/wiki/File:2018_documentary_%27Paywall_%E2%80%93_The_Business_of_Scholarship%27.ogg) · 64 min 48 s | [LSE](https://blogs.lse.ac.uk/impactofsocialsciences/2018/10/27/watch-paywall-the-business-of-scholarship-2018/) credits Jason Schmitt and documents [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The uploader’s author field is inconsistent. Match the Commons 240p WebM to the filmmaker’s master and confirm third-party sound coverage. Avoid the former film domain. |
| The Big Picture, Why NATO? | [Commons file](https://commons.wikimedia.org/wiki/File:The_Big_Picture_-_Why_NATO.ogv) · 28 min 38 s | [National Archives ID 2569670](https://docsteach.org/document/why-north-atlantic-treaty-organization-nato/) · rights unevaluated |
| The Big Picture, The WAC Is a Soldier, Too | [Commons file](https://commons.wikimedia.org/wiki/File:Big_Picture-_The_WAC_is_a_Soldier,_Too.ogv) · 27 min 59 s | [National Archives ID 2569547](https://docsteach.org/document/the-wac-is-a-soldier-too/) · rights unevaluated |

The [National Archives guidance](https://www.archives.gov/research/motion-pictures/permissions) flags third-party material in federal holdings. Confirm the soundtrack and underlying footage for each episode. Another lead is [Longines Chronoscope](https://www.archives.gov/research/guides/catalog-tv-interviews-1951-to-1955.html), whose sponsor donated its program rights. Its music needs an independent check. [WikiFlix](https://commons.wikimedia.org/wiki/WikidataGalleries/WikiFlix), the [National Screening Room](https://www.loc.gov/collections/national-screening-room/) and the Internet Archive are discovery sources. Check each specific copy against independent records.

## Independent films

The first lead is [Jason Schmitt](https://theconversation.com/profiles/jason-schmitt-1138112). Confirm the precise Paywall master and credit line with the filmmaker if the owner approves outreach. Nina Paley’s [Sita Sings the Blues](https://www.sitasingstheblues.com/) is another lead. The filmmaker explicitly lists [music exceptions](https://www.sitasingstheblues.com/license.html) to the CC0 release. Keep it out of direct playback pending clearance.

Draft only. Obtain owner approval before contacting anyone and again before accepting any terms.

> Would you allow Sully TV to stream your complete film in the U.S. on a nonexclusive, zero-fee basis? We can keep the credits intact and link to your preferred site. Please identify your approved master, credit line, permission period, hosting or embedding terms, and removal process. Does your permission cover the music, recordings, stock footage and other third-party material for this use? Please flag any restrictions or fees.

## Playback and regression checks

Both new editions passed full FFmpeg audio and video decode with error-stop enabled. Chromium played the opening, a midpoint seek and the final seconds through the natural end using desktop and emulated Pixel 7 profiles. Network sample checks used a TLS-verified relay with a byte comparison. Both streams also started directly from Commons in desktop Chrome. A narrow phone layout played Moby Dick directly. The tests do not represent uninterrupted real-time viewing or physical phone certification. The existing Safety Last! file header contains a VP8 video stream and no audio stream.

Run the offline tests from the repository root with Python 3 and the same Playwright setup as the navigation tests.

```sh
python -m unittest discover -s tests -p 'test_on_demand.py' -v
node tests/navigation-browser.cjs
node tests/on-demand-browser.cjs
```

The on-demand browser test blocks external requests and checks the unavailable-stream message. For real playback it also accepts SULLY_TEST_MEDIA_DIR pointing to the reviewed moby.webm and girl.webm files. It checks both hashes before playback, serves file ranges locally and tests decoded audio, frames, duration and ending. No video files belong in the repository.
