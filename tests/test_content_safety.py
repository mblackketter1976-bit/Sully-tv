import hashlib
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import check_content_safety as safety  # noqa: E402


class ContentSafety(unittest.TestCase):
    def setUp(self):
        self.root = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.root)
        for name in ("data", "features"):
            shutil.copytree(ROOT / name, self.root / name)
        for name in (*safety.PAGES, "luna-videos.json"):
            shutil.copy(ROOT / name, self.root / name)

    def problems(self):
        rules = safety.policy(self.root)
        return safety.check_data(self.root, rules) + safety.check_pages(self.root, rules)

    def add(self, name, **record):
        data = safety.load(self.root, name)
        data["items"].append({"id": "test-item", "title": "A Film", "url": "https://tubitv.com/movies/1/a-film", **record})
        (self.root / name).write_text(json.dumps(data), encoding="utf-8")

    def page(self, text, name="index.html"):
        with open(self.root / name, "a", encoding="utf-8") as f:
            f.write(text)

    def only(self, fragment):
        found = self.problems()
        self.assertTrue(found and all(fragment in p for p in found), found)

    def test_the_repository_passes(self):
        self.assertEqual(self.problems(), [])

    def test_an_ordinary_new_title_on_a_trusted_site_passes(self):
        self.add("data/provider-titles.json")
        self.assertEqual(self.problems(), [])

    def test_untrusted_and_odd_addresses_are_refused(self):
        for url in ("https://example.com/film", "http://tubitv.com/movies/1", "https://tubitv.com.example.com/a", "https://tubitv.com@example.com/a",
                    "https://user:pw@tubitv.com/a", "https://tubitv.com:8443/a", "javascript:alert(1)", "", None,
                    "https://www.youtube.com/watch?v=aaaaaaaaaaa"):
            with self.subTest(url=url):
                self.setUp()
                self.add("data/provider-titles.json", url=url)
                self.assertEqual(len(self.problems()), 1)

    def test_adult_records_are_refused_everywhere_without_repeating_the_title(self):
        for name in (*safety.SHOWN, *safety.CANDIDATES):
            for record in ({"title": "Some Porn Film"}, {"description": "An erotic film"}, {"id": "archive-hardly-xxx-title"}, {"is_nsfw": True},
                           {"explicit": True}, {"rating": "NC-17"}, {"genres": ["Softcore"]}):
                with self.subTest(name=name, record=record):
                    self.setUp()
                    self.add(name, **record)
                    found = self.problems()
                    self.assertEqual(len(found), 1, found)
                    self.assertNotRegex(found[0].lower(), "porn film|xxx-title")

    def test_ambiguous_titles_need_a_written_review(self):
        self.add("data/provider-titles.json", title="Naked Science")
        self.only("needs a person's review")
        rules = safety.load(self.root, safety.POLICY)
        rules["reviewed"]["test-item"] = "Science series; no nudity"
        (self.root / safety.POLICY).write_text(json.dumps(rules), encoding="utf-8")
        self.assertEqual(self.problems(), [])

    def test_ordinary_words_are_not_refused(self):
        rules = safety.policy(ROOT)
        for title in ("Middlesex", "The Essex Serpent", "Sussex Downs", "Escort Carrier", "Dr. Strangelove", "Adult Education", "Cockpit", "Analysis", "XX Olympic Winter Games"):
            self.assertIsNone(rules.refuse({"id": title, "title": title}), title)

    def test_withheld_records_cannot_return(self):
        rules = safety.policy(ROOT)
        self.assertEqual(len(rules.withheld), 6)
        rules.withheld.add(hashlib.sha256(b"archive-plain-name").hexdigest())
        self.assertEqual(rules.refuse({"id": "archive-plain-name", "title": "Plain"}), "withheld after review")
        for name in ("data/archive-titles.json", "data/legal-library.json"):
            self.assertFalse([1 for i in safety.load(ROOT, name)["items"] if safety.digest(i["id"]) in rules.withheld])

    def test_uploads_connections_and_new_embeds_are_refused(self):
        for text, label in (('<input type="file">', "file upload"), ('x.type="file"', "file upload"), ("new FormData()", "submission"), ('fetch("/a",{method:"POST"})', "submission"),
                            ("navigator.sendBeacon('/a')", "submission"), ("new WebSocket(u)", "live connection"), ('<iframe src="x">', "embedded page"), ("f.srcdoc=a", "embedded page"),
                            ("const a='https://unknown.example.org/x'", "not on the trusted list"), ('f=document.createElement("iframe");f.src=anything', "embedded player")):
            with self.subTest(text=text):
                self.setUp()
                self.page(text)
                self.only(label)
        self.setUp()
        self.page('<input type="file">', "features/couch-mode.js")
        self.only("file upload")

    def test_the_browser_rules_cannot_drift(self):
        index = (self.root / "index.html").read_text(encoding="utf-8")
        for old, new, label in (("frame-src https://www.youtube-nocookie.com;", "frame-src *;", "browser rule"), ("const sofaheadBlocked=/", "const sofaheadBlocked=/x", "sofaheadBlocked"),
                                ('const sofaheadTrusted=new Set(["', 'const sofaheadTrusted=new Set(["a.example","', "sofaheadTrusted")):
            (self.root / "index.html").write_text(index.replace(old, new), encoding="utf-8")
            self.only(label)

    def test_playback_stays_default_deny_and_channels_stay_official(self):
        name = "data/playback-permissions.json"
        data = safety.load(self.root, name)
        data["mode"] = "allow"
        data["externalChannels"][0]["watchUrl"] = "https://example.com/live"
        (self.root / name).write_text(json.dumps(data), encoding="utf-8")
        self.assertEqual(len(self.problems()), 2)

    def test_every_job_that_adds_content_is_checked_first(self):
        for path in (ROOT / ".github/workflows").glob("*.yml"):
            text = path.read_text(encoding="utf-8")
            if "contents: write" not in text or path.stem in ("build-app-icons", "refresh-free-popularity"):
                continue
            check = text.find("run: python scripts/check_content_safety.py")
            publish = max(text.find("git commit"), text.rfind("publish_guide.sh"))
            self.assertTrue(0 < check < publish, path.name)

    def test_command_line_result(self):
        script = str(ROOT / "scripts/check_content_safety.py")
        self.assertEqual(subprocess.run([sys.executable, script, "--root", str(self.root)], capture_output=True).returncode, 0)
        self.add("data/provider-titles.json", url="https://example.com/a")
        self.assertEqual(subprocess.run([sys.executable, script, "--root", str(self.root), "--data-only"], capture_output=True).returncode, 1)


if __name__ == "__main__":
    unittest.main()
