"""A big release of the last 30 days is ranked by TMDB popularity until its votes catch up."""
import datetime
import importlib.util
import unittest
from pathlib import Path

SPEC = importlib.util.spec_from_file_location(
    "build_best10_candidates", Path(__file__).resolve().parents[1] / "scripts" / "build_best10_candidates.py")
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)
TODAY = datetime.date(2026, 12, 19)


class RecentRankTest(unittest.TestCase):
    def test_new_big_release_is_raised_by_popularity(self):
        self.assertEqual(MODULE.recent_rank(28, "2026-12-18", TODAY, 1742.7), 17427.0)

    def test_votes_win_when_larger(self):
        self.assertEqual(MODULE.recent_rank(500, "2026-12-18", TODAY, 24.0), 500)

    def test_old_release_keeps_its_votes(self):
        self.assertEqual(MODULE.recent_rank(10, "2026-10-01", TODAY, 900.0), 10)

    def test_no_popularity_or_bad_date_keeps_votes(self):
        self.assertEqual(MODULE.recent_rank(7, "2026-12-18", TODAY, 0.0), 7)
        self.assertEqual(MODULE.recent_rank(7, "not-a-date", TODAY, 500.0), 7)

    def test_future_release_is_not_raised(self):
        self.assertEqual(MODULE.recent_rank(3, "2027-01-01", TODAY, 500.0), 3)


if __name__ == "__main__":
    unittest.main()
