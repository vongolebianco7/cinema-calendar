import datetime
import importlib.util
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
spec = importlib.util.spec_from_file_location("enrich_movie_details", ROOT / "scripts/enrich_movie_details.py")
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

NOW = datetime.datetime(2026, 12, 8, tzinfo=datetime.timezone.utc)
MOVIE = {"runtime": 124, "release_date": "2009-01-01", "vote_count": 50, "vote_average": 7.1,
         "release_dates": {"results": [{"iso_3166_1": "JP", "release_dates": [
             {"type": 5, "release_date": "2008-01-01T00:00:00Z"}, {"type": 3, "release_date": "2010-02-03T00:00:00Z"}]}]}}


class MovieDetailsTest(unittest.TestCase):
    def test_only_verified_tmdb_ids(self):
        self.assertEqual(module.tmdb_id({"id": 5, "tmdb": "https://www.themoviedb.org/movie/5"}), "5")
        self.assertEqual(module.tmdb_id({"tmdbId": 9}), "9")
        self.assertIsNone(module.tmdb_id({"id": 5}))

    def test_japanese_date_ignores_disc_releases(self):
        self.assertEqual(module.details(MOVIE)["jp_release_date"], "2010-02-03")

    def test_fills_calendar_rows_and_availability(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "movies.json").write_text(json.dumps({"movies": [{"tmdbId": 1}, {"title": "no id"}]}))
            (root / "availability.json").write_text(json.dumps({"movies": {"2": {"title": "b", "flatrate": ["Netflix"]}}}))
            module.enrich(root, lambda _: MOVIE, NOW)
            self.assertEqual(json.loads((root / "movies.json").read_text())["movies"][0]["runtime"], 124)
            item = json.loads((root / "availability.json").read_text())["movies"]["2"]
            self.assertEqual((item["runtime"], item["votes"], item["title"]), (124, 50, "b"))
            self.assertEqual(module.due_availability({"2": item}, NOW), [])

    def test_fills_missing_japanese_synopsis_and_rechecks_later(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            rows = [{"tmdbId": 1, "runtime": 90}, {"tmdbId": 3, "runtime": 90},
                    {"tmdbId": 4, "runtime": 90, "overview_checked_at": "2026-12-01T00:00:00+00:00"}]
            (root / "movies.json").write_text(json.dumps({"movies": rows}))
            (root / "availability.json").write_text(json.dumps({"movies": {"1": {"title": "a"}}}))
            calls = []

            def fetcher(movie_id):
                calls.append(movie_id)
                return {**MOVIE, "overview": "あらすじ" if movie_id == "1" else ""}

            module.enrich(root, fetcher, NOW)
            saved = json.loads((root / "movies.json").read_text())["movies"]
            self.assertEqual(saved[0]["overview"], "あらすじ")
            self.assertNotIn("overview_checked_at", saved[0])
            self.assertEqual(saved[1]["overview_checked_at"], NOW.isoformat())
            self.assertNotIn("4", calls)  # checked within the recheck window
            cached = json.loads((root / "availability.json").read_text())["movies"]["1"]
            self.assertNotIn("overview", cached)


if __name__ == "__main__":
    unittest.main()
