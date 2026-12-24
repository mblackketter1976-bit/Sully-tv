# TVmaze chart artwork links

The TVmaze [API documentation](https://www.tvmaze.com/api) explicitly allows direct image CDN linking and licenses its API data under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). A TVmaze administrator [confirmed commercial data use and advised direct linking to their CDN](https://www.tvmaze.com/threads/6552/using-posters-and-data-from-tvmaze-api-on-a-commercial-website) so that studios' and networks' takedown requests can take effect on TVmaze's side. This is permission to use the links as described, not a blanket claim that the underlying poster images are Creative Commons. No posters are downloaded, modified, cached by the site, or rehosted.

`data/trending-tvmaze-artwork.json` is an extracted and adapted TVmaze URL/identity map under CC BY-SA 4.0, separate from the W2TCH Pulse ranking data (CC BY 4.0). Each entry is keyed by IMDb ID and includes that exact ID, current W2TCH title and first-air year, verified TVmaze medium-size poster URL, TVmaze show page and TVmaze show ID, and verification timestamp. Lookup requires the TVmaze external IMDb identifier, normalized title, and exact premiered year all agree. No uncertain aliases or missing dates are accepted. Only HTTPS TVmaze show pages and medium portrait URLs on static.tvmaze.com are permitted.

Render only an entry whose ID, title and year match the current chart item. Link the title's TVmaze page for attribution and provide a visible source and CC BY-SA link. Missing or unavailable images should fall back to original typography. No playback rights are implied.

Six-hourly checks are staggered after the Pulse refresh. Successful previous identity matches are reused for seven days; transient provider failure retains only exact prior matches and preserves their original timestamp. A definitive missing image or identity mismatch removes the entry. If every attempted lookup fails and none was cached, the previous file remains unchanged. Lookups have four workers and a pace gate, named user agent, timeouts and bounded 429 backoff. The CDN itself handles poster removals.

Tests:
```sh
python -m unittest discover -s tests -p 'test_tvmaze_artwork.py'
python scripts/refresh_tvmaze_artwork.py --print-json
```
