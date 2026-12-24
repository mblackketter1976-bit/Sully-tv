import datetime as dt
import importlib.util
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location("refresh_trending", Path(__file__).parents[1] / "scripts" / "refresh_trending.py")
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

class TrendingTest(unittest.TestCase):
    def setUp(self):
        self.now = dt.datetime(2026,12,24,tzinfo=dt.timezone.utc)
        self.t = int(self.now.timestamp())

    def row(self, i, **overrides):
        return dict(id="xabc%04d"%i, created_time=self.t-300, explicit=False,
                    verified=True, language="en", **overrides)

    def test_rank_dedup_limit(self):
        first=[self.row(i) for i in range(70)]
        second=[self.row(i) for i in range(60,140)]
        data={1:{"list":first,"has_more":True},2:{"list":second,"has_more":False}}
        out=m.select(data.__getitem__,self.now)
        self.assertEqual(len(out["ids"]),100)
        self.assertEqual(out["ids"],["xabc%04d"%i for i in range(100)])
        self.assertNotIn("title",out)

    def test_reject_explicit_old_unverified_and_invalid(self):
        baseline=self.row(0)
        rows=[dict(baseline,id="xabc0001",explicit=True),dict(baseline,id="xabc0002",verified=False),
              dict(baseline,id="xabc0003",language="es"),dict(baseline,id="xabc0004",created_time=self.t-86401),
              dict(baseline,id="https://bad.invalid"),baseline]
        out=m.select(lambda _:{"list":rows,"has_more":False},self.now)
        self.assertEqual(out["ids"],[baseline["id"]])

    def test_empty_fails_closed(self):
        with self.assertRaises(RuntimeError):
            m.select(lambda _:{"list":[],"has_more":False},self.now)
