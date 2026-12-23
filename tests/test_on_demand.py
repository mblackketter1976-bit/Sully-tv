"""Offline checks for the reviewed U.S. editions and provider boundaries."""
import json
import unittest
from pathlib import Path
from urllib.parse import urlparse

DATA = Path(__file__).resolve().parents[1] / 'data'


def catalog(filename):
    return json.loads((DATA / filename).read_text(encoding='utf-8'))['items']


class OnDemandTest(unittest.TestCase):
    def setUp(self):
        self.direct = {i['id']: i for i in catalog('legal-library.json')}
        self.providers = {i['id']: i for i in catalog('provider-titles.json')}

    def test_sound_editions(self):
        for key, duration, name in [
            ('commons:184762716', 4657, 'Moby_Dick_%281930_film%29.webm'),
            ('commons:202804898', 5484, 'The_Girl_Said_No_%281930%29.webm'),
        ]:
            with self.subTest(key=key):
                item = self.direct[key]
                url = urlparse(item['playback']['url'])
                self.assertEqual((url.scheme, url.hostname), ('https', 'upload.wikimedia.org'))
                self.assertTrue(url.path.endswith('/' + name + '.480p.vp9.webm'))
                self.assertEqual(item['durationSeconds'], duration)
                self.assertEqual(item['audioLabel'], 'English audio')
                self.assertEqual(item['rights']['territory'], 'US')
                self.assertTrue(item['rights']['references'])
                self.assertRegex(item['edition']['sha256'], r'^[a-f0-9]{64}$')
                self.assertEqual(item['country'], 'US')

    def test_silent_print(self):
        movie = self.direct['commons:75489164']
        self.assertIn('No audio track', movie['audioLabel'])
        self.assertEqual(movie['playback']['url'], SAFETY_URL)

    def test_provider_pages_only(self):
        for key in ['loc-hitch-hiker-1953', 'commons-paywall-2018',
                    'nara-2569670', 'nara-2569547']:
            with self.subTest(key=key):
                record = self.providers[key]
                self.assertNotIn('playback', record)
                self.assertNotIn(key, self.direct)
                url = urlparse(record['url'])
                self.assertEqual(url.scheme, 'https')
                self.assertIn(url.hostname, {'www.loc.gov', 'commons.wikimedia.org'})
                self.assertTrue(url.path.startswith(('/item/', '/wiki/File:')))
                self.assertFalse(any(i['rights']['source'] == record['url']
                                     for i in self.direct.values()))


SAFETY_URL = 'https://upload.wikimedia.org/wikipedia/commons/d/d0/Safety_Last_%281923%29.webm?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=original'
