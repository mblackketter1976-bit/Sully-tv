"""Catalog checks supplement manual viewing of each creator's video previews."""
import json
from pathlib import Path
import unittest


class VideoPodcasts(unittest.TestCase):
    def test_only_reviewed_full_episodes_from_youtube(self):
        source = Path(__file__).resolve().parents[1] / "data" / "video-podcasts.json"
        catalog = json.loads(source.read_text(encoding="utf-8"))
        self.assertTrue(catalog)
        urls = set()
        for episode in catalog:
            with self.subTest(title=episode["title"]):
                self.assertEqual(episode["format"], "filmed-episode")
                self.assertEqual(episode["verifiedFrames"], [1, 2, 3])
                self.assertEqual(episode["provider"], "YouTube")
                self.assertRegex(episode["url"], r"^https://www\.youtube\.com/watch\?v=[A-Za-z0-9_-]{11}$")
                self.assertNotIn(episode["url"], urls)
                urls.add(episode["url"])
                self.assertFalse({"direct", "audio", "stream"} & episode.keys())
                for field in ("title", "series", "creator", "category"):
                    self.assertTrue(episode[field].strip())
                self.assertGreater(episode["mins"], 0)
                self.assertIsInstance(episode["year"], int)


if __name__ == "__main__":
    unittest.main()
