"""Image videos that TMDB calls theatrical releases stay out; real films with little data stay in."""
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from not_cinema import IDS, not_cinema  # noqa: E402

BARE = {"id": 1, "title": "山田花子 夏の日", "votes": 0, "genres": [], "countries": ["Japan"], "cast": ["山田花子"], "director": None, "overview": "", "runtime": 120}


class NotCinemaTests(unittest.TestCase):
    def test_listed_videos_and_new_ones_by_the_same_performer(self):
        self.assertTrue(not_cinema({"id": next(iter(IDS)), "title": "x"}))
        self.assertTrue(not_cinema({"id": 5, "title": "霧島聖子 新作"}))
        self.assertTrue(not_cinema({"title": "x"}, next(iter(IDS))))

    def test_marks_of_a_video(self):
        self.assertTrue(not_cinema(BARE))
        self.assertTrue(not_cinema({**BARE, "title": "夏", "overview": "山田花子のイメージ映像。"}))

    def test_films_concerts_and_documentaries_stay(self):
        for change in ({"director": "監督"}, {"overview": "ある夏の物語。"}, {"genres": ["音楽"]}, {"votes": 3}, {"cast": ["山田花子", "鈴木一郎"]}, {"countries": []}, {"runtime": 0}, {"title": "透明な境界線"}):
            self.assertFalse(not_cinema({**BARE, **change}), change)


if __name__ == "__main__":
    unittest.main()
