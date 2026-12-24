import csv
from datetime import date
import io
import unittest
from unittest.mock import Mock
from scripts.refresh_pulse import parse_chart, publish, REQUIRED

DAY = date(2026,12,23)

def fixture(change=None):
    rows = []
    for kind, path in (("movie", "movies"), ("tv", "shows")):
        for rank in range(1, 102):
            rows.append(dict(date=str(DAY), media_type=kind, pulse_rank=str(rank),
                             pulse_score=str(101-rank), title=f"{kind} {rank}",
                             year="2026", tmdb_id=str(rank), imdb_id="",
                             wikidata_id="", url=f"https://w2tch.com/{path}/{rank}/"))
    if change:
        change(rows)
    buf = io.StringIO()
    writer = csv.DictWriter(buf, fieldnames=sorted(REQUIRED))
    writer.writeheader()
    writer.writerows(rows)
    return buf.getvalue()

class ChartTests(unittest.TestCase):
    def parse(self, change=None):
        return parse_chart(fixture(change), DAY)

    def test_separate_exact_top_100_and_source(self):
        chart = self.parse()
        self.assertEqual(len(chart["movies"]), 100)
        self.assertEqual(len(chart["shows"]), 100)
        self.assertEqual(chart["movies"][-1]["rank"], 100)
        self.assertEqual(chart["shows"][0]["title"], "tv 1")
        self.assertEqual(chart["date"], str(DAY))
        self.assertEqual(chart["license"], "CC BY 4.0")
        self.assertNotIn("play_url", chart["shows"][0])

    def test_incomplete(self):
        with self.assertRaises(ValueError):
            self.parse(lambda rows: rows.pop(0))

    def test_duplicate_rank(self):
        with self.assertRaises(ValueError):
            self.parse(lambda rows: rows[1].update(pulse_rank="1"))

    def test_mixed_dates(self):
        with self.assertRaises(ValueError):
            self.parse(lambda rows: rows[1].update(date="2026-12-22"))

    def test_wrong_source_url(self):
        with self.assertRaises(ValueError):
            self.parse(lambda rows: rows[0].update(url="https://example.com/movies/1"))

    def test_future_date(self):
        with self.assertRaises(ValueError):
            self.parse(lambda rows: rows[0].update(date="2026-12-24"))

    def test_invalid_score(self):
        with self.assertRaises(ValueError):
            self.parse(lambda rows: rows[0].update(pulse_score="nan"))

    def test_unchanged_is_not_published(self):
        from json import dumps
        new = self.parse()
        out = Mock()
        out.exists.return_value = True
        out.read_text.return_value = dumps(dict(new, updated_at="2026-12-23T23:00:00Z"))
        self.assertFalse(publish(new, out))
        out.parent.mkdir.assert_not_called()

    def test_stale_does_not_overwrite(self):
        from json import dumps
        new = self.parse()
        out = Mock()
        out.exists.return_value = True
        out.read_text.return_value = dumps(dict(new, date="2026-12-24"))
        with self.assertRaises(ValueError):
            publish(new, out)
        out.parent.mkdir.assert_not_called()

if __name__ == "__main__":
    unittest.main()
