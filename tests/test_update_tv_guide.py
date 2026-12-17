from datetime import datetime, timezone
import json
from pathlib import Path
import tempfile
import unittest
from scripts.update_tv_guide import collect, refresh, STREAMS

NOW = datetime(2026, 12, 17, 1, tzinfo=timezone.utc)
CNN = {"channel": "CNN.us", "feed": "HD", "url": "https://example.test"}
NEWS = {"title": "ignored", "runtime": 60, "airstamp": "2026-12-17T01:00:00Z",
        "show": {"name": "Example show", "network": {"id": 40, "name": "CNN", "country": {"code": "US"}}}}

def fetcher(streams, episodes):
    return lambda url, limit: streams if url == STREAMS else episodes

class TestGuide(unittest.TestCase):
    def test_current_deduplicated_with_ui_fields(self):
        guide = collect(NOW, fetcher([CNN], [NEWS, NEWS]))
        entries = guide["channels"]["CNN.us"]
        self.assertEqual(len(entries), 1)
        self.assertEqual(entries[0]["end"], "2026-12-17T02:00:00+00:00")
        self.assertEqual(entries[0]["source"], "TVmaze")

    def test_unreviewed_feed_does_not_get_listings(self):
        self.assertFalse(collect(NOW, fetcher([CNN, dict(CNN, feed="West")], [NEWS]))["channels"])

    def test_missing_runtime_expired_wrong_identity_and_undated_are_ignored(self):
        wrong = dict(NEWS, show=dict(NEWS["show"], network=dict(NEWS["show"]["network"], name="CNN International")))
        episodes = [wrong, dict(NEWS, runtime=None), dict(NEWS, airstamp="2026-12-16T17:00:00Z"),
                    dict(NEWS, airstamp="2026-12-17T01:00:00")]
        self.assertFalse(collect(NOW, fetcher([CNN], episodes))["channels"])

    def test_empty_or_error_preserves_last_good_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            destination = Path(tmp) / "guide.json"
            destination.write_text("last good")
            refresh(destination, NOW, fetcher([CNN], []))
            self.assertEqual(destination.read_text(), "last good")
            def fail(url, limit):
                raise TimeoutError("provider failed")
            with self.assertRaises(TimeoutError):
                refresh(destination, NOW, fail)
            self.assertEqual(destination.read_text(), "last good")
            refresh(destination, NOW, fetcher([CNN], [NEWS]))
            self.assertIn("CNN.us", json.loads(destination.read_text())["channels"])

if __name__ == "__main__":
    unittest.main()
