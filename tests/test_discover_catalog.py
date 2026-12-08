import importlib.util
import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("build_discover_catalog", ROOT / "scripts/build_discover_catalog.py")
catalog = importlib.util.module_from_spec(spec)
spec.loader.exec_module(catalog)


def fake_results(params):
    base = int(params["page"]) * 100 + len(params.get("primary_release_date.gte", ""))
    return {"results": [
        {"id": base + i, "title": f"t{base + i}", "release_date": "1994-09-10", "vote_average": 8.1,
         "vote_count": 900, "popularity": 1.5, "poster_path": "/p.jpg"} for i in range(40)
    ] + [{"id": 1, "title": "dup", "release_date": "1990-01-01"}, {"id": 2, "adult": True}]}


class DiscoverCatalogTest(unittest.TestCase):
    def test_params_mirror_backend_route(self):
        p = catalog.tmdb_params({"from": "2000", "to": "2015", "rating": "7.3", "votes": "400"}, 3)
        self.assertEqual(p["primary_release_date.gte"], "2000-01-01")
        self.assertEqual(p["primary_release_date.lte"], "2015-12-31")
        self.assertEqual(p["vote_average.gte"], "7.3")
        self.assertEqual(p["vote_count.gte"], "400")
        self.assertEqual(p["sort_by"], "vote_average.desc")
        self.assertEqual((p["language"], p["region"], p["page"]), ("ja-JP", "JP", "3"))

    def test_true_story_and_short_flags(self):
        def fetcher(params):
            ids = [1]
            if params.get("with_keywords"):
                ids = [1, 2]
            if params.get("with_runtime.lte"):
                ids = [3]
            return {"total_pages": 1, "results": [{"id": i, "title": str(i)} for i in ids]}
        movies = {m["id"]: m for m in catalog.build(fetcher, {})}
        self.assertEqual(sorted(movies), [1, 2, 3])
        self.assertTrue(movies[1]["trueStory"] and movies[2]["trueStory"] and movies[3]["shortFeature"])
        self.assertNotIn("trueStory", movies[3])

    def test_build_dedupes_and_matches_api_shape(self):
        movies = catalog.build(fake_results, {"101": 142})
        ids = [m["id"] for m in movies]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertNotIn(2, ids)
        first = next(m for m in movies if m["id"] == 101)
        self.assertEqual(first["runtime"], 142)
        self.assertEqual(first["poster"], "https://image.tmdb.org/t/p/w342/p.jpg")
        self.assertEqual((first["year"], first["score"], first["votes"], first["catalog"]), ("1994", 8.1, 900, True))

    def test_missing_runtimes_are_looked_up_once(self):
        calls = []

        def detail(movie_id):
            calls.append(movie_id)
            if movie_id == "3":
                raise OSError("down")
            return {"runtime": 120}

        movies = [{"tmdbId": 1}, {"tmdbId": 2, "runtime": None}, {"tmdbId": 2}, {"tmdbId": 3}]
        catalog.fill_runtimes(movies, {"1": 97}, detail)
        self.assertEqual(calls, ["2", "3"])
        self.assertEqual([m.get("runtime") for m in movies], [97, 120, 120, None])

    def test_feature_file_is_not_rewritten(self):
        with tempfile.TemporaryDirectory() as tmp:
            features = Path(tmp) / "discover-features.json"
            text = '{"features":{"xmas":[{"tmdbId":7}]}}'
            features.write_text(text, encoding="utf-8")
            with mock.patch.object(catalog, "FEATURES", features):
                self.assertEqual(catalog.feature_runtimes({}, lambda _: {"runtime": 135}), {"7": 135})
            self.assertEqual(features.read_text(encoding="utf-8"), text)

    def test_failure_keeps_existing_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "discover-catalog.json"
            out.write_text('{"movies":["old"]}', encoding="utf-8")
            with mock.patch.object(catalog, "OUT", out), mock.patch.dict("os.environ", {"TMDB_API_KEY": "x"}), \
                    mock.patch.object(catalog, "fetch", side_effect=OSError("down")):
                self.assertEqual(catalog.main(), 0)
            self.assertEqual(json.loads(out.read_text(encoding="utf-8")), {"movies": ["old"]})


if __name__ == "__main__":
    unittest.main()
