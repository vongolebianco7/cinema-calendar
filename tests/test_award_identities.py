"""A film shares its title with other films, so an award must point at the one that won."""
import json
import re
import unittest
from collections import defaultdict
from pathlib import Path

DATA = json.loads((Path(__file__).resolve().parents[1] / "data/awards.json").read_text())
CATALOG = {m["id"]: m for m in DATA["catalog"]}
# Checked against the director, cast and first release on TMDB.
REVIEWED = {
    "The Brutalist": 549509, "Sentimental Value": 1124566, "The Artist": 74643, "Atonement": 4347,
    "The Class": 8841, "FATHERLAND": 1437696, "Taxi": 320006, "Jean de Florette": 4480,
    "The Wages of Fear": 204, "教皇選挙": 974576, "Yellow Letters": 1315657, "Salvation": 1401106,
    "Queen at Sea": 1021848, "Everybody Digs Bill Evans": 1378791, "Rose": 1176962,
    "Nina Roza": 1527449, "Yo (Love is a Rebellious Bird)": 1619820,
}


class AwardIdentities(unittest.TestCase):
    def test_reviewed_films_keep_their_identity(self):
        for title, film in REVIEWED.items():
            rows = [r for r in DATA["awards"] if r["film_title"] == title]
            self.assertTrue(rows, title)
            self.assertEqual({r.get("tmdb_id") for r in rows}, {film}, title)

    def test_every_award_has_a_film_and_a_poster(self):
        for row in DATA["awards"]:
            self.assertIn(row.get("tmdb_id"), CATALOG, row["title"])
            self.assertTrue(row.get("poster") or CATALOG[row["tmdb_id"]].get("poster"), row["title"])

    def test_a_known_japanese_title_is_the_one_shown(self):
        japanese = re.compile("[ぁ-んァ-ヶ一-龠]")
        for row in DATA["awards"]:
            if any(japanese.search(row.get(key) or "") for key in ("film_title", "display_title")):
                self.assertRegex(CATALOG[row["tmdb_id"]]["title"], japanese, row["title"])

    def test_one_title_in_neighbouring_years_is_one_film(self):
        films = defaultdict(list)
        for row in DATA["awards"]:
            films[row["film_title"].casefold()].append(row)
        for title, rows in films.items():
            for a in rows:
                for b in rows:
                    if abs(a["year"] - b["year"]) <= 2:
                        self.assertEqual(a["tmdb_id"], b["tmdb_id"], title)


if __name__ == "__main__":
    unittest.main()
