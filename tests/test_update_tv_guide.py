import gzip
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from update_tv_guide import unpack  # noqa: E402


class GuideDownloadTests(unittest.TestCase):
    def test_gzip_is_unpacked_and_plain_xml_is_untouched(self):
        self.assertEqual(unpack(gzip.compress(b"<tv></tv>")), b"<tv></tv>")
        self.assertEqual(unpack(b"<tv></tv>"), b"<tv></tv>")

    def test_expansion_is_bounded(self):
        with self.assertRaises(ValueError):
            unpack(gzip.compress(b"0" * 5000), limit=1000)


if __name__ == "__main__":
    unittest.main()
