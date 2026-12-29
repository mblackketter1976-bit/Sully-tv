"""Synthetic pages only. These tests never contact a provider."""
import contextlib
import datetime as dt
import io
import json
import sys
import unittest
import urllib.request
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import check_provider_availability as checker  # noqa: E402

TODAY = dt.date(2026, 12, 29)
URL = "https://tubitv.com/movies/123/fixture"
NAME = "Watch Fixture (1960) - Free Movies | Tubi"


def check(body="Fixture <button>Stream Free</button>", final=URL, name=NAME, kind="text/html; charset=utf-8", title="Fixture (1960)", year=1960, region="US", requested=URL):
    page = f"<html><head><title>{name}</title><script>'Remind Me content unavailable Watch Free'</script></head><body><!-- Watch Free -->{body}</body></html>"
    return checker.classify(requested, final, kind, page, title, year, region, TODAY)


class ClassifierTests(unittest.TestCase):
    def test_all_evidence_together_is_available(self):
        self.assertEqual(check()[0], "available")

    def test_positive_evidence_must_be_visible(self):
        self.assertEqual(check("Fixture 1960")[0], "unverified")

    def test_title_and_year_must_match_exactly(self):
        for name in ("Tubi", "Watch Fixture (2016) - Free Movies | Tubi", "Watch Fixture Two (1960) - Free Movies | Tubi", "Watch The Fixture (1960) - Free Movies | Tubi", NAME + " extra"):
            self.assertEqual(check(name=name)[0], "unverified", name)
        self.assertEqual(check(year=None)[0], "unverified")

    def test_punctuation_variants_of_the_same_title_match(self):
        self.assertEqual(check(name="Watch The Hunger Games: Mockingjay - Part 1 (2014) - Free Movies | Tubi", title="The Hunger Games: Mockingjay \u2013 Part 1", year=2014)[0], "available")

    def test_address_must_stay_on_the_same_secure_host(self):
        for final in ("http://tubitv.com/movies/123/fixture", "https://tubitv.com.evil.test/movies/123/fixture", "https://www.tubitv.com/movies/123/fixture", "https://user@tubitv.com/movies/123/fixture", "https://tubitv.com:8443/movies/123/fixture", "https://tubitv.com:bad/movies/123"):
            self.assertEqual(check(final=final)[0], "unverified", final)
        self.assertEqual(check(requested="https://example.test/movies/123/x", final="https://example.test/movies/123/x")[0], "unverified")

    def test_content_type_and_region_are_required(self):
        for kind in ("application/json", "", None, "text/plain"):
            self.assertEqual(check(kind=kind)[0], "unverified")
        for region in ("CA", "", None, "unspecified"):
            self.assertEqual(check(region=region)[0], "unverified")

    def test_provider_notices_beat_watch_controls(self):
        self.assertEqual(check("content unavailable Watch Free")[0], "unavailable")
        self.assertEqual(check("Set Reminder Watch Free")[0], "unverified")
        status, _, extra = check("Coming Jan 1 Watch Free")
        self.assertEqual((status, extra["availableFrom"]), ("scheduled", "2027-01-01"))
        self.assertEqual(check("Coming Feb 30")[0], "unverified")

    def test_live_redirect_and_changed_edition(self):
        self.assertEqual(check(final="https://tubitv.com/live/123/fixture")[0], "live-only")
        self.assertEqual(check(final="https://tubitv.com/movies/1234/fixture")[0], "unavailable")


class SafetyTests(unittest.TestCase):
    def test_disabled_until_terms_are_reviewed(self):
        self.assertEqual(checker.TERMS_REVIEWED, {})
        before = checker.CATALOG.read_bytes()
        with mock.patch.object(checker, "fetch", side_effect=AssertionError("network")), mock.patch("urllib.request.urlopen", side_effect=AssertionError("network")), contextlib.redirect_stderr(io.StringIO()) as said:
            self.assertEqual(checker.main(["--region", "US", "--write"]), 2)
        self.assertIn("Nothing was requested", said.getvalue())
        self.assertEqual(before, checker.CATALOG.read_bytes())

    def test_incomplete_review_does_not_enable_a_host(self):
        good = {"reviewedBy": "A person", "reviewedAt": "2026-01-01", "terms": "https://tubitv.com/static/terms"}
        for change in ({"reviewedBy": " "}, {"reviewedAt": "2026-02-31"}, {"reviewedAt": "2999-01-01"}, {"terms": "http://tubitv.com/x"}, {"terms": None}):
            with mock.patch.dict(checker.TERMS_REVIEWED, {"tubitv.com": {**good, **change}}):
                self.assertFalse(checker.approved("tubitv.com"), change)
        with mock.patch.dict(checker.TERMS_REVIEWED, {"tubitv.com": good}):
            self.assertTrue(checker.approved("tubitv.com"))

    def test_cross_site_redirect_is_refused_before_it_is_followed(self):
        request, handler = urllib.request.Request(URL), checker.SameSiteRedirects()
        for target in ("https://evil.test/", "http://tubitv.com/movies/123"):
            with self.assertRaises(ValueError):
                handler.redirect_request(request, None, 302, "Found", {}, target)
        self.assertEqual(handler.redirect_request(request, None, 302, "Found", {}, "https://tubitv.com/live/123").full_url, "https://tubitv.com/live/123")

    def test_fetch_rejects_non_document_before_reading_body(self):
        response = mock.MagicMock()
        response.__enter__.return_value = response
        response.headers.get.return_value = "video/mp4"
        response.read.side_effect = AssertionError("body must not be read")
        opener = mock.MagicMock()
        opener.open.return_value = response
        with self.assertRaisesRegex(ValueError, "before reading body"):
            checker.fetch(URL, opener)
        response.read.assert_not_called()

    def test_no_workflow_runs_the_checker(self):
        for workflow in (ROOT / ".github/workflows").glob("*.yml"):
            self.assertNotIn("check_provider_availability.py", workflow.read_text(encoding="utf-8"), workflow.name)


class CatalogTests(unittest.TestCase):
    def test_every_rotating_record_is_kept_with_honest_evidence(self):
        items = json.loads((ROOT / "data/provider-titles.json").read_text(encoding="utf-8"))["items"]
        rotating = [i for i in items if i["provider"] in ("Tubi", "Plex")]
        self.assertGreaterEqual(len(rotating), 19)
        for item in rotating:
            evidence = item["availability"]
            self.assertIn(evidence["status"], ("available", "unavailable", "scheduled", "live-only", "page-only", "unverified"))
            dt.date.fromisoformat(evidence["checkedAt"])
            self.assertTrue(evidence["detail"])
            if evidence["status"] == "available":
                self.assertRegex(evidence["region"], r"^[A-Z]{2}$")
            if evidence["status"] == "scheduled":
                dt.date.fromisoformat(evidence["availableFrom"])


if __name__ == "__main__":
    unittest.main()
