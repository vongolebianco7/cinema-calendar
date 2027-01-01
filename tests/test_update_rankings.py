"""Rankings are refreshed on schedule and a bad response never replaces them."""
import datetime, json, sys, tempfile, unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import update_rankings as rankings
import link_streaming_identities as linker
import enrich_movie_details as details

NOW = datetime.datetime(2026, 12, 24, 3, tzinfo=datetime.timezone.utc)
FILM = {"id": 1, "title": "映画", "poster_path": "/a.jpg", "release_date": "2026-05-01", "vote_average": 8.0, "vote_count": 300, "original_language": "en"}
POSTER = "https://image.tmdb.org/t/p/w500/"


class RankingTests(unittest.TestCase):
    def run_main(self, root, get, now=NOW):
        (root / "rankings").mkdir(exist_ok=True)
        rankings.main(root, get, now)
        return json.loads((root / "rankings_manifest.json").read_text()) if (root / "rankings_manifest.json").exists() else None

    def test_japanese_films_stay_out_of_the_foreign_list(self):
        get = lambda params: {"results": [FILM, {**FILM, "id": 2, "original_language": "ja"}], "total_pages": 1}
        self.assertEqual([r["id"] for r in rankings.collect(get, "洋画", "ドラマ", None, "2026-12-24", 100)], [1])
        self.assertEqual(len(rankings.collect(get, "邦画", "ドラマ", None, "2026-12-24", 20)), 2)

    def test_recent_files_are_reused_and_old_ones_rebuilt(self):
        calls = []
        get = lambda params: calls.append(1) or {"results": [FILM], "total_pages": 1}
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            manifest = self.run_main(root, get)
            self.assertEqual(manifest["filters"]["邦画"]["アクション"]["〜1979"], {"file": "data/rankings/jp-28-1979.json", "count": 1})
            first = len(calls)
            self.run_main(root, get, NOW + datetime.timedelta(hours=2))
            self.assertEqual(len(calls), first)
            self.run_main(root, get, NOW + datetime.timedelta(days=8))
            self.assertGreaterEqual(len(calls), first * 2)

    def test_last_year_stays_until_the_new_one_has_enough_films(self):
        films = lambda n: [{**FILM, "id": i} for i in range(1, n + 1)]
        year = lambda root: json.loads((root / "rankings_year.json").read_text())["year"]
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            full = lambda params: {"results": films(60), "total_pages": 1}
            self.run_main(root, full)
            self.assertEqual(year(root), 2026)
            january = lambda params: {"results": films(3 if params.get("primary_release_date.gte") == "2027-01-01" else 60), "total_pages": 1}
            self.run_main(root, january, NOW + datetime.timedelta(days=8))
            self.assertEqual(year(root), 2026)
            self.assertTrue(json.loads((root / "rankings_year.json").read_text())["rankings"]["邦画"]["アクション"])
            self.run_main(root, full, NOW + datetime.timedelta(days=90))
            self.assertEqual(year(root), 2027)

    def test_failure_or_small_result_keeps_the_published_files(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            before = self.run_main(root, lambda params: {"results": [FILM], "total_pages": 1})
            later = NOW + datetime.timedelta(days=8)

            def broken(params):
                raise OSError("down")
            self.assertEqual(self.run_main(root, broken, later), before)
            self.assertEqual(self.run_main(root, lambda params: {"results": [], "total_pages": 0}, later), before)

    def test_shard_names_match_the_published_manifest(self):
        published = json.loads((ROOT / "data/rankings_manifest.json").read_text(encoding="utf-8"))["filters"]
        for region, genres in published.items():
            for genre, eras in genres.items():
                for era, entry in eras.items():
                    self.assertEqual(rankings.shard_name(region, genre, era), entry["file"])


class LinkerTests(unittest.TestCase):
    def test_title_and_poster_must_agree(self):
        titles, posters = linker.index([{"movies": {"7": {"title": "コラテラル", "poster": POSTER + "x.jpg"}, "8": {"title": "別の映画", "poster": POSTER + "y.jpg"}}}])
        rows = [{"title": "コラテラル", "poster": POSTER + "x.jpg"}, {"title": "コラテラル", "poster": POSTER + "y.jpg"}, {"title": "コラテラル", "poster": None}]
        self.assertEqual(linker.link(rows, titles, posters), 1)
        self.assertEqual([linker.row_id(r) for r in rows], [7, None, None])

    def test_only_the_untranslated_twin_is_dropped(self):
        row = {"id": 3, "date": "2026-11-20", "service": "Netflix"}
        rows = [{**row, "title": "Steps"}, {**row, "title": "おとぎの王国"}, {**row, "id": 4, "title": "VIVANT"}]
        self.assertEqual([r["title"] for r in linker.merge_translations(rows)], ["おとぎの王国", "VIVANT"])


class KoreanTitleTests(unittest.TestCase):
    def test_korean_title_becomes_english_and_original_is_kept(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "movies.json").write_text(json.dumps({"movies": [{"title": "치킨런", "tmdbId": 5}, {"title": "映画", "tmdbId": 6}]}))
            details.localize_titles(root, lambda movie_id: "Chicken Run")
            rows = json.loads((root / "movies.json").read_text())["movies"]
            self.assertEqual(rows, [{"title": "Chicken Run", "tmdbId": 5, "original_title": "치킨런"}, {"title": "映画", "tmdbId": 6}])


if __name__ == "__main__":
    unittest.main()
