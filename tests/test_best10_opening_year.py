"""My Best 10 opens on the newest year that has enough films to choose from."""
import importlib.util
import unittest
from pathlib import Path

SPEC = importlib.util.spec_from_file_location("build_best10_candidates", Path(__file__).resolve().parents[1] / "scripts/build_best10_candidates.py")
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


def films(out, announced=0):
    return [{"date": "2026-01-01"}] * out + [{}] * announced


class OpeningYear(unittest.TestCase):
    def test_january_still_opens_on_last_year(self):
        self.assertEqual(MODULE.opening_year({"2027": films(7, 60), "2026": films(170), "2025": films(1)}, 2027), 2026)

    def test_the_new_year_takes_over_once_thirty_films_are_out(self):
        self.assertEqual(MODULE.opening_year({"2027": films(30), "2026": films(170)}, 2027), 2027)

    def test_without_enough_anywhere_the_newest_year(self):
        self.assertEqual(MODULE.opening_year({"2027": films(2), "2026": films(3)}, 2027), 2027)
        self.assertEqual(MODULE.opening_year({}, 2027), 2027)


if __name__ == "__main__":
    unittest.main()
