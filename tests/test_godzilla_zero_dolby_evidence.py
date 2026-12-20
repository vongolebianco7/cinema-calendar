"""ゴジラ-0.0 のDolby Cinema表記: Atmos版ありとして扱い、出典を持つ。"""
import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class GodzillaZeroDolbyEvidenceTests(unittest.TestCase):
    def test_atmos_mix_is_recorded_with_a_source(self):
        data = json.loads((ROOT / "data" / "screening_format_evidence.json").read_text(encoding="utf-8"))
        f = data["title_fixtures"]["ゴジラ-0.0|2026"]
        self.assertIs(f["dolby_cinema_release"], True)
        self.assertIs(f["dolby_atmos_mix"], True)
        urls = [s["url"] for s in f["sources"] if "dolby_cinema" in s.get("formats", [])]
        self.assertTrue(urls and all(u.startswith("https://") for u in urls))


if __name__ == "__main__":
    unittest.main()
