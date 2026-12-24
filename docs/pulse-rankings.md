# W2TCH Pulse rankings

`data/trending-pulse.json` contains the separately ranked top 100 movies and top 100 shows from [W2TCH Pulse](https://w2tch.com/press/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The [dataset card](https://huggingface.co/datasets/w2tch/daily-pulse) explains the metrics and archived full daily charts. Flicktown adapts the data by extracting the first 100 titles per media type and serializing the permitted ranking, score, title, year, public identifiers and information links.

Pulse measures aggregated audience *attention*, not number of viewers, watch time, a US-specific chart, or availability. Upcoming titles can be ranked. Links lead to information pages, not video files or licensed viewing rights. No artwork or video content is included. Display attribution, the measured date, and the source / license links beside the chart.

The source publishes daily; the scheduled job checks six-hourly. It refuses invalid/partial/mixed-date/stale files rather than changing the previous snapshot. `updated_at` changes only with changed source data (including revisions on the same date). Historical source rankings remain available on the linked dataset; no redundant copies of past daily files are downloaded by this job.

Manual validation:
```sh
python -m unittest discover -s tests -p 'test_pulse.py'
python scripts/refresh_pulse.py --print-json
```
