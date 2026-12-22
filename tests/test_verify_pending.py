import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
import verify_pending as v
import discover_archive as a
import discover_library as d

def page(title="File:Feature (1923).webm",description="An American silent film",duration=3600,license="Public domain",url="https://upload.wikimedia.org/a.webm"):
    fields={"ImageDescription":description,"LicenseShortName":license,"Copyrighted":"False","Artist":"Film studio"}
    return {"title":title,"imageinfo":[{"url":url,"mime":"video/webm","metadata":[{"name":"playtime_seconds","value":duration}],
          "extmetadata":{k:{"value":x} for k,x in fields.items()}}]}

class GateTests(unittest.TestCase):
    def test_valid_full_movie(self):
        self.assertEqual(v.candidate({"kind":"movie"},page())["duration"],3600)
    def test_reject_partial_clip(self):
        self.assertIsNone(v.candidate({"kind":"movie"},page(description="American silent film excerpts")))
    def test_reject_short(self):
        self.assertIsNone(v.candidate({"kind":"movie"},page(duration=90)))
    def test_reject_copyright_and_nonhost(self):
        self.assertIsNone(v.candidate({"kind":"movie"},page(license="All rights reserved")))
        self.assertIsNone(v.candidate({"kind":"movie"},page(url="https://example.com/a.webm")))
    def test_unknown_show_not_verified(self):
        self.assertIsNone(v.candidate({"kind":"show"},page(title="File:TV series episode.webm",description="Television episode",duration=1500)))
    def test_archive_exact_license_validation(self):
        self.assertTrue(a.license_ok("https://creativecommons.org/licenses/by/4.0/"))
        self.assertFalse(a.license_ok("https://creativecommons.org.evil.com/licenses/by/4.0/"))
        self.assertFalse(a.license_ok("https://creativecommons.org/licenses/by-nc/4.0/"))
    def test_rate_limit_stops_search(self):
        import tempfile
        with tempfile.TemporaryDirectory() as folder:
            catalog=Path(folder)/"catalog.json";catalog.write_text('{"items":[]}')
            with patch.object(d,"CATALOG",catalog),patch.object(d,"SEARCHES",["a","b","c"]),patch.object(d,"request",side_effect=HTTPError("https://commons.wikimedia.org",429,"rate limited",{},None)) as req:
                d.discover()
                self.assertEqual(req.call_count,1)
                self.assertEqual(catalog.read_text(),'{"items":[]}')
