#!/usr/bin/env python3
"""Offline regression of the acquisition entrypoint; all URLs are synthetic."""
import copy
import contextlib
import io
import json
from pathlib import Path
import unittest
from unittest.mock import patch
import acquire_reviewed_media as app

FIXTURE={"id":"work1-en-edition1","title":"Synthetic test movie","year":"2020","kind":"movie",
         "languages":["en"],"durationSeconds":5400,"sourceUrl":"https://example.invalid/movie",
         "downloadUrl":"https://example.invalid/movie.mp4","rightsStatus":"approved","reviewedAt":"2020-12-01",
         "rights":{"basis":"cc-by-4.0","licenseUrl":"https://example.invalid/license",
                   "evidenceUrls":["https://example.invalid/evidence"],"licensor":"Test creator",
                   "attribution":"Test creator, synthetic license","territory":"worldwide","musicStatus":"none",
                   **{flag:True for flag in app.FLAGS}}}

class Gate(unittest.TestCase):
    def test_all_flags(self):
        self.assertIsNone(app.review(FIXTURE))
        for flag in app.FLAGS:
            item=copy.deepcopy(FIXTURE);item["rights"][flag]=False
            self.assertIsNotNone(app.review(item))
    def test_hold_missing_and_invalid(self):
        for key,value in (("rightsStatus","pending"),("downloadUrl","https://example.invalid/index.m3u8"),
                          ("languages",["und"]),("id","../bad"),("sourceUrl","http://example.invalid"),
                          ("durationSeconds",0)):
            item={**FIXTURE,key:value};self.assertIsNotNone(app.review(item),key)
        item=copy.deepcopy(FIXTURE);item["rights"]["territory"]="US";self.assertIsNotNone(app.review(item))
        item=copy.deepcopy(FIXTURE);item["rights"]["evidenceUrls"]=[];self.assertIsNotNone(app.review(item))
    def test_music_gate(self):
        for value in (None,"unknown","licensed-copyrighted"):
            item=copy.deepcopy(FIXTURE);item["rights"]["musicStatus"]=value
            self.assertIsNotNone(app.review(item))
        item=copy.deepcopy(FIXTURE);item["rights"]["musicStatus"]="public-domain"
        self.assertIsNone(app.review(item))
    def test_languages(self):
        self.assertEqual(app.folder(FIXTURE),"english")
        self.assertEqual(app.folder({**FIXTURE,"languages":["es"]}),"spanish")
        self.assertEqual(app.folder({**FIXTURE,"languages":["de"]}),"foreign")
        self.assertEqual(app.folder({**FIXTURE,"languages":["silent"]}),"silent")
    def test_dry_run(self):
        data={"version":1,"items":[FIXTURE,FIXTURE,{**FIXTURE,"id":"bad","rightsStatus":"pending"}]}
        out=io.StringIO()
        with patch.object(Path,"read_text",return_value=json.dumps(data)), patch.object(app,"acquire") as acquire, contextlib.redirect_stdout(out):
            self.assertEqual(app.main(["--storage","/tmp/flicktown-offline-test"]),0)
            acquire.assert_not_called()
        self.assertIn("ELIGIBLE (dry run; no network)",out.getvalue())
        self.assertIn("duplicate edition ID",out.getvalue())
        self.assertIn("not individually approved",out.getvalue())

if __name__=="__main__":
    unittest.main()
