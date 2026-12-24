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
        self.assertEqual(app.folder({**FIXTURE,"languages":["zxx"]}),"silent")
        self.assertIsNone(app.review({**FIXTURE,"languages":["zxx"]}))
    def test_cc_25(self):
        item=copy.deepcopy(FIXTURE);item["rights"]["basis"]="cc-by-2.5"
        self.assertIsNone(app.review(item))
    def test_persistent_cap(self):
        from types import SimpleNamespace
        args=SimpleNamespace(verify_local=False,download=True,max_run_gib=4,max_file_gib=2,reserve_gib=20,max_library_gib=30)
        with patch.object(app,"local_media_bytes",return_value=30*app.GIB),patch.object(app,"acquire") as acquire,contextlib.redirect_stdout(io.StringIO()) as out:
            self.assertEqual(app.process({"items":[FIXTURE]},args,Path("/tmp/fixture")),0)
            acquire.assert_not_called()
        self.assertIn("persistent library cap reached",out.getvalue())
    def test_verify_local_mode_never_downloads(self):
        data={"version":1,"items":[FIXTURE]}
        with patch.object(Path,"read_text",return_value=json.dumps(data)),patch.object(app,"verify_local") as verify,patch.object(app,"acquire") as acquire,contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(app.main(["--storage","/tmp/flicktown-offline-test","--verify-local"]),0)
            verify.assert_called_once();acquire.assert_not_called()
    def test_local_full_decode_commands(self):
        from types import SimpleNamespace
        import subprocess
        data={"id":FIXTURE["id"],"downloadUrl":FIXTURE["downloadUrl"],"bytes":8,"sha256":"fixture"}
        probe={"format":{"duration":"5400"},"streams":[{"codec_type":"video"},{"codec_type":"audio"}]}
        sink=io.StringIO()
        class KeepOpen:
            def __enter__(self): return sink
            def __exit__(self,*args): return False
        commands=[SimpleNamespace(stdout=json.dumps(probe)),SimpleNamespace(stdout="")]
        with patch.object(Path,"resolve",lambda self:self),patch.object(Path,"exists",return_value=False),patch.object(Path,"is_file",return_value=True),patch.object(Path,"is_symlink",return_value=False),patch.object(Path,"stat",return_value=SimpleNamespace(st_size=8)),patch.object(Path,"read_text",return_value=json.dumps(data)),patch.object(Path,"open",return_value=KeepOpen()),patch.object(app,"digest",return_value="fixture"),patch.object(subprocess,"run",side_effect=commands) as run,contextlib.redirect_stdout(io.StringIO()):
            app.verify_local(FIXTURE,Path("/tmp/fixture"))
        self.assertEqual([x.args[0][0] for x in run.call_args_list],["ffprobe","ffmpeg"])
        self.assertIn("-xerror",run.call_args_list[1].args[0])
        self.assertTrue(all("file,crypto,data" in x.args[0] for x in run.call_args_list))
        self.assertEqual(json.loads(sink.getvalue())["playbackStatus"],"full-decode-passed")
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
