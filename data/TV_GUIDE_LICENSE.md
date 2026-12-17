# Partial TV guide listings

The test updater adapts US episode schedules from [TVmaze](https://www.tvmaze.com/api#licensing). The adapted schedule data are available under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). TVmaze is credited in the guide and the dataset. Changes: select reviewed US networks and stream-feed IDs, normalize source times to UTC, remove expired, invalid, duplicate and overlapping entries, and reformat as Sully TV JSON. TVmaze does not endorse Sully TV. The data license does not cover channel playback.

This is partial coverage: no invented programs, local-affiliate mappings, reruns filled in by guesswork, or promises that a live feed matches the published network schedule. An empty or failed refresh leaves the last good file in place. The test branch does not include a generated data snapshot or change the live site.

Test with `python -m unittest discover -s tests` and generate a review snapshot with `python scripts/update_tv_guide.py --output /tmp/sully-guide.json`.
