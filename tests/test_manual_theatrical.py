"""Manual theatrical additions: films TMDB has no Japanese release date for."""
import json
import re
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from manual_theatrical import load_manual, needs_fetch, pick_title, valid_entries  # noqa: E402


class ManualTheatricalTests(unittest.TestCase):
    def test_valid_entries_filters_bad_rows_and_range(self):
        rows = [
            {"id": 1, "date": "2026-06-19", "source": "https://example.com/a", "title_hint": "A"},
            {"id": 1, "date": "2026-07-01"},               # duplicate id is dropped
            {"id": "2", "date": "2026-06-19"},             # id must be an int
            {"id": True, "date": "2026-06-19"},            # bool is not an id
            {"id": 3, "date": "2026-6-19"},                # not ISO
            {"id": 4, "date": "2024-01-01"},               # before the window
            {"id": 5, "date": "2030-01-01"},               # after the window
            "oops",
        ]
        out = valid_entries(rows, "2025-12-20", "2027-12-20")
        self.assertEqual([e["id"] for e in out], [1])
        self.assertEqual(out[0]["date"], "2026-06-19")
        self.assertEqual(out[0]["title_hint"], "A")

    def test_needs_fetch(self):
        self.assertTrue(needs_fetch(None, "2026-06-19"))
        row = {"date": "2026-07-10"}
        self.assertFalse(needs_fetch(row, "2026-07-10", "2026-12-28", "2026-12-29"))
        self.assertTrue(needs_fetch(row, "2026-07-10", "2026-12-28", "2026-12-21"))
        self.assertFalse(needs_fetch(row, "2026-07-10"))
        self.assertTrue(needs_fetch({"date": "2026-06-26"}, "2026-06-19"))
        self.assertFalse(needs_fetch({"date": "2026-06-19"}, "2026-06-19"))

    def test_pick_title_falls_back_only_without_japanese(self):
        self.assertEqual(pick_title("I Was a Stranger", "アイ・ワズ・ア・ストレンジャー"), "アイ・ワズ・ア・ストレンジャー")
        self.assertEqual(pick_title("アイ・ワズ・ア・ストレンジャー", "別名"), "アイ・ワズ・ア・ストレンジャー")
        self.assertEqual(pick_title("I Was a Stranger", None), "I Was a Stranger")
        self.assertEqual(pick_title("长安的荔枝", "長安のライチ"), "長安のライチ")

    def test_load_manual_tolerates_missing_or_broken_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertEqual(load_manual(str(Path(tmp) / "none.json")), [])
            bad = Path(tmp) / "bad.json"
            bad.write_text("{", encoding="utf-8")
            self.assertEqual(load_manual(str(bad)), [])

    def test_repo_list_is_well_formed(self):
        rows = json.loads((ROOT / "data" / "manual-theatrical.json").read_text(encoding="utf-8"))["movies"]
        self.assertTrue(rows)
        ids = [r["id"] for r in rows]
        self.assertEqual(len(ids), len(set(ids)), "duplicate TMDB ids")
        for r in rows:
            self.assertIsInstance(r["id"], int)
            self.assertRegex(r["date"], r"^\d{4}-\d{2}-\d{2}$")
            self.assertTrue(str(r.get("source", "")).startswith("https://"), "each entry needs a source URL for the date")
        self.assertIn(1193128, ids)


if __name__ == "__main__":
    unittest.main()
