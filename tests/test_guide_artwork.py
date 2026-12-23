"""Exercise cover matching without live feeds or writes to the real guide."""
import datetime as dt
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import xml.etree.ElementTree as ET

from scripts import update_tv_guide as guide


ART = "https://images.pluto.tv/series/abc/cover.jpg"
START = "20261222201000 +0000"
END = "20261222211000 +0000"


def program(title="Feature", image=ART, station="US"):
    p = ET.Element("programme", channel=station, start=START, stop=END)
    ET.SubElement(p, "title").text = title
    if image:
        ET.SubElement(p, "image").text = image
    return p


class GuideCovers(unittest.TestCase):
    def test_icon_and_rejected_images(self):
        for url in (ART + "?redirect", ART + "?auth=abc", ART + "#anchor",
                    ART.replace("https:", "http:"), ART.replace("/series/", "/channels/"),
                    ART.replace("cover.jpg", "default.jpg"), ART.replace("jpg", "svg"),
                    "https://images.pluto.tv@example.org/a.jpg", "https://example.org/a.jpg"):
            with self.subTest(url=url):
                self.assertEqual(guide.program_art(program(image=url)), "")
        p = program(image=None)
        ET.SubElement(p, "icon", src=ART + "?w=250&fit=clip")
        self.assertEqual(guide.program_art(p), ART + "?w=250&fit=clip")

    def test_shared_art_is_not_a_program_cover(self):
        metadata = guide.program_metadata(
            [program(), program("A different title", ART + "?w=400")], {"US": "A"})
        self.assertEqual(len(metadata), 2)
        self.assertFalse(any("image" in x for x in metadata.values()))

    def test_merge_only_same_airing_and_station(self):
        first = program(image=None)
        for label in ["Comedy", "Comedy", "N/A", "Unknown", "Drama"]:
            ET.SubElement(first, "category").text = label
        later = program(image=None)
        later.set("start", END)
        later.set("stop", "20261222221000 +0000")
        values = guide.program_metadata(
            [first, program(), later, program(station="other", image=None),
             program(station="unmatched")], {"US": "A", "other": "B"})
        self.assertEqual(len(values), 3)
        self.assertEqual(values[("A", START, END, "Feature")],
                         {"categories": ["Comedy", "Drama"], "image": ART})
        self.assertEqual(values[("B", START, END, "Feature")], {})
        self.assertEqual(values[("A", END, later.get("stop"), "Feature")], {})

    def test_export_keeps_the_original_listing_even_without_an_image(self):
        for source, expected in ((guide.US_GUIDE, ART), ("https://example.org/feed.xml", None)):
            root = ET.Element("tv")
            root.extend([program(), program(image=None), program("News", "http://example.org/a.png")])
            api = {"streams.json": [{"channel": "US", "url": "https://example.org/stream"}],
                   "guides.json": [{"channel": "US", "sources": [{"url": source}]}]}
            now = dt.datetime(2026, 12, 22, 20, tzinfo=dt.timezone.utc)
            with self.subTest(source=source), tempfile.TemporaryDirectory() as folder, \
                    patch.multiple(guide, NOW=now, ROOT=Path(folder), json_api=api.__getitem__), \
                    patch.object(guide, "fetch", return_value=ET.tostring(root)):
                guide.main()
                data = json.loads((Path(folder) / "data/tv-guide.json").read_text())
                entries = data["channels"]["US"]
                self.assertEqual([p["title"] for p in entries], ["Feature", "News"])
                self.assertEqual(entries[0].get("image"), expected)
                self.assertNotIn("image", entries[1])
                self.assertEqual(entries[1]["source"], source)
                self.assertEqual(data["sourceCounts"], {source: 2})


if __name__ == "__main__":
    unittest.main()
