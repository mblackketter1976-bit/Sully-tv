import unittest
from datetime import datetime, timedelta, timezone
from urllib.error import URLError
from scripts.refresh_tvmaze_artwork import exact_match, matching_prior, refresh

NOW=datetime(2026,12,24,tzinfo=timezone.utc)
ITEM={"rank":1,"title":"The Gilded Age","year":2022,"imdb_id":"tt4406178"}
SHOW={"id":34685,"name":"The Gilded Age","premiered":"2022-01-24",
      "externals":{"imdb":"tt4406178"},
      "image":{"medium":"https://static.tvmaze.com/uploads/images/medium_portrait/648/1622443.jpg"},
      "url":"https://www.tvmaze.com/shows/34685/the-gilded-age"}

def chart(item=ITEM):
    return {"date":"2026-12-23","shows":[item]+[{"rank":r,"imdb_id":None} for r in range(2,101)]}

class TVmazeTests(unittest.TestCase):
    def test_exact(self):
        x=exact_match(ITEM,SHOW,NOW)
        self.assertEqual(x["source_id"],34685)
        self.assertEqual(x["year"],2022)
        self.assertEqual(x["imdb_id"],"tt4406178")
    def test_imdb_mismatch(self):
        self.assertIsNone(exact_match(ITEM,dict(SHOW,externals={"imdb":"tt0000123"}),NOW))
    def test_name_mismatch(self):
        self.assertIsNone(exact_match(ITEM,dict(SHOW,name="The Gilded Ages"),NOW))
    def test_year_mismatch_or_missing(self):
        for value in ("2023-01-01",None):
            self.assertIsNone(exact_match(ITEM,dict(SHOW,premiered=value),NOW))
        self.assertIsNone(exact_match(dict(ITEM,year=None),SHOW,NOW))
    def test_non_cdn_and_original(self):
        for value in ("https://example.com/placeholder.jpg",
                      "https://static.tvmaze.com/uploads/images/original_untouched/648/1622443.jpg"):
            self.assertIsNone(exact_match(ITEM,dict(SHOW,image={"medium":value}),NOW))
    def test_bad_source(self):
        self.assertIsNone(exact_match(ITEM,dict(SHOW,url="https://www.tvmaze.com/shows/1/other"),NOW))
    def test_prior_mismatch(self):
        old=exact_match(ITEM,SHOW,NOW)
        self.assertFalse(matching_prior(dict(ITEM,title="Something Else"),old))
        self.assertFalse(matching_prior(dict(ITEM,year=2021),old))
    def test_cache(self):
        old=exact_match(ITEM,SHOW,NOW)
        def fail(_): raise AssertionError("A recent exact match should not be fetched")
        result=refresh(chart(),{"artwork":{ITEM["imdb_id"]:old}},NOW,getter=fail)
        self.assertEqual(result["artwork"][ITEM["imdb_id"]],old)
    def test_definitive_not_found_removes_old(self):
        old=exact_match(ITEM,SHOW,NOW-timedelta(days=9))
        result=refresh(chart(),{"artwork":{ITEM["imdb_id"]:old}},NOW,getter=lambda _:None)
        self.assertEqual(result["artwork"],{})
    def test_total_network_failure_preserves_previous_output(self):
        old=exact_match(ITEM,SHOW,NOW-timedelta(days=9))
        def fail(_): raise URLError("test only")
        with self.assertRaises(RuntimeError):
            refresh(chart(),{"artwork":{ITEM["imdb_id"]:old}},NOW,getter=fail)
    def test_stale_chart(self):
        with self.assertRaises(ValueError):
            refresh(chart(),{"pulse_date":"2026-12-24"},NOW,getter=lambda _: SHOW)

if __name__=="__main__":
    unittest.main()
