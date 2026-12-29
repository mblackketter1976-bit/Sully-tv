import copy
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from build_channel_index import build, validate  # noqa: E402

CHANNELS = [
    {"id": "A.us", "name": "A", "country": "US", "categories": ["news"], "website": "https://a.test"},
    {"id": "B.us", "name": "B", "country": "US"},
    {"id": "Adult.us", "name": "X", "country": "US", "is_nsfw": True},
    {"id": "Closed.us", "name": "C", "country": "US", "closed": "2020-01-01"},
    {"id": "Unlisted.us", "name": "U", "country": "US"},
]
FEEDS = [{"channel": "A.us", "languages": ["eng"]}]
COUNTRIES = [{"code": "US", "name": "United States"}, {"code": "FR", "name": "France"}]
GUIDE = {"updated": "2026-12-29T00:00:00+00:00", "channels": {"B.us": [], "Adult.us": [], "Closed.us": [], "Unknown.us": []}}
LINKS = {"externalChannels": [{"id": "A.us"}], "direct": []}


class ChannelIndexTests(unittest.TestCase):
    def setUp(self):
        self.index = build(CHANNELS, FEEDS, COUNTRIES, GUIDE, LINKS)

    def test_keeps_only_scheduled_or_linked_open_channels(self):
        self.assertEqual([c["id"] for c in self.index["channels"]], ["A.us", "B.us"])
        self.assertEqual(self.index["channels"][0]["languages"], ["eng"])
        self.assertEqual([c["code"] for c in self.index["countries"]], ["US"])
        self.assertEqual(self.index["excluded"], ["Adult.us", "Closed.us", "Unknown.us"])
        validate(self.index, GUIDE, LINKS)

    def test_refuses_to_drop_a_verified_link(self):
        with self.assertRaises(ValueError):
            build(CHANNELS, [], [], GUIDE, {"externalChannels": [{"id": "Gone.us"}]})

    def test_validation_rejects_damage(self):
        spoils = (
            lambda d: d.update(version=1), lambda d: d.update(guideUpdated="older"), lambda d: d["channels"].append(d["channels"][0]),
            lambda d: d["channels"][0].update(name=""), lambda d: d["channels"][0].update(categories="news"), lambda d: d["channels"][0].update(url="https://x.test/a.m3u8"),
            lambda d: d["excluded"].remove("Closed.us"), lambda d: d["excluded"].append("A.us"), lambda d: d["channels"].pop(0),
        )
        for spoil in spoils:
            damaged = copy.deepcopy(self.index)
            spoil(damaged)
            with self.assertRaises(ValueError):
                validate(damaged, GUIDE, LINKS)

    def test_older_schedule_is_accepted_only_when_asked_and_still_covered(self):
        newer = {**GUIDE, "updated": "2026-12-30T00:00:00+00:00"}
        validate(self.index, newer, LINKS, allow_older_schedule=True)
        with self.assertRaises(ValueError):
            validate(self.index, {**newer, "channels": {**GUIDE["channels"], "New.us": []}}, LINKS, allow_older_schedule=True)

    def test_published_index_is_small_complete_and_has_no_streams(self):
        raw = (ROOT / "data/channel-index.json").read_text(encoding="utf-8")
        load = lambda name: json.loads((ROOT / "data" / name).read_text(encoding="utf-8"))
        validate(json.loads(raw), load("tv-guide.json"), load("playback-permissions.json"), allow_older_schedule=True)
        self.assertLess(len(raw.encode()), 150_000)
        self.assertNotRegex(raw, r"m3u8|\.mpd|\.mp4")


@unittest.skipUnless(shutil.which("git") and shutil.which("bash"), "needs git and bash")
class PublishTests(unittest.TestCase):
    """Exercise the real publish script against local throwaway repositories."""

    def git(self, folder, *args):
        return subprocess.run(["git", "-C", str(folder), "-c", "user.name=t", "-c", "user.email=t@t.test", *args], check=True, capture_output=True, text=True).stdout.strip()

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.base = Path(temp.name)
        seed = self.base / "seed"
        (seed / "data").mkdir(parents=True)
        (seed / "scripts").mkdir()
        for name in ("build_channel_index.py", "publish_guide.sh"):
            shutil.copy(ROOT / "scripts" / name, seed / "scripts" / name)
        self.write(seed, GUIDE)
        (seed / "data/playback-permissions.json").write_text(json.dumps(LINKS))
        self.git(self.base, "init", "-q", "-b", "main", str(seed))
        self.git(seed, "add", ".")
        self.git(seed, "commit", "-qm", "seed")
        self.git(self.base, "clone", "-q", "--bare", str(seed), "origin.git")
        for name in ("bot", "other"):  # Actions checks out one commit deep.
            self.git(self.base, "clone", "-q", "--depth", "1", "file://" + str(self.base / "origin.git"), name)
            self.git(self.base / name, "config", "user.name", name)
            self.git(self.base / name, "config", "user.email", name + "@t.test")
        self.bot, self.other = self.base / "bot", self.base / "other"

    def write(self, folder, guide):
        (folder / "data/tv-guide.json").write_text(json.dumps(guide))
        (folder / "data/channel-index.json").write_text(json.dumps(build(CHANNELS, FEEDS, COUNTRIES, guide, LINKS)))

    def publish(self):
        return subprocess.run(["bash", "scripts/publish_guide.sh", "main"], cwd=self.bot, capture_output=True, text=True, env={**os.environ, "PUBLISH_RETRY_SECONDS": "0", "PYTHONDONTWRITEBYTECODE": "1"})

    def push_other(self, name, text):
        (self.other / name).write_text(text)
        self.git(self.other, "add", ".")
        self.git(self.other, "commit", "-qm", "other bot")
        self.git(self.other, "push", "-q", "origin", "main")

    def log(self):
        return self.git(self.base / "origin.git", "log", "--format=%s", "main").splitlines()

    def test_rebases_over_another_bot_and_keeps_both_commits(self):
        self.write(self.bot, {**GUIDE, "updated": "2026-12-30T00:00:00+00:00"})
        self.push_other("data/other.json", "{}")
        result = self.publish()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.log(), ["Refresh sourced TV Guide program listings", "other bot", "seed"])

    def test_stale_index_is_never_published(self):
        (self.bot / "data/tv-guide.json").write_text(json.dumps({**GUIDE, "updated": "2026-12-30T00:00:00+00:00"}))
        self.assertNotEqual(self.publish().returncode, 0)
        self.assertEqual(self.log(), ["seed"])

    def test_conflicting_schedule_stops_without_force(self):
        self.write(self.bot, {**GUIDE, "updated": "2026-12-30T00:00:00+00:00"})
        self.push_other("data/tv-guide.json", json.dumps({**GUIDE, "updated": "2026-12-31T00:00:00+00:00"}))
        self.assertNotEqual(self.publish().returncode, 0)
        self.assertEqual(self.log(), ["other bot", "seed"])

    def test_link_added_meanwhile_stops_the_mismatch(self):
        self.write(self.bot, {**GUIDE, "updated": "2026-12-30T00:00:00+00:00"})
        self.push_other("data/playback-permissions.json", json.dumps({"externalChannels": [{"id": "A.us"}, {"id": "Unlisted.us"}], "direct": []}))
        self.assertNotEqual(self.publish().returncode, 0)
        self.assertEqual(self.log(), ["other bot", "seed"])

    def test_nothing_new_is_a_quiet_success(self):
        self.assertEqual(self.publish().returncode, 0)
        self.assertEqual(self.log(), ["seed"])


if __name__ == "__main__":
    unittest.main()
