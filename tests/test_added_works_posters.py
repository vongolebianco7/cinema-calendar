import json
from pathlib import Path
import unittest

ROWS = json.loads((Path(__file__).resolve().parents[1] / "data/tv.json").read_text())["movies"]


class AddedWorksHavePosters(unittest.TestCase):
    """Works added by hand need a poster and a TMDB id so the review area works."""

    def test_manual_tv_rows(self):
        for row in ROWS:
            if row.get("source_id") != "manual_curated_tv_schedule" or row.get("poster_unavailable_reason"):
                continue
            checked = row.get("checked_at", "")
            if checked >= "2026-12-05":
                self.assertTrue(row.get("poster"), row["title"])
            if checked >= "2026-12-06":
                self.assertTrue(row.get("id") or row.get("tmdb"), row["title"])


if __name__ == "__main__":
    unittest.main()
