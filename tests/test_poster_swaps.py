import io
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import build_poster_swaps as b


def detail(*rows):
    return {'images': {'posters': [{'file_path': p, 'iso_639_1': lang, 'vote_count': votes} for p, lang, votes in rows]}}


class PosterSwaps(unittest.TestCase):
    def test_a_japanese_poster_replaces_only_unreadable_ones(self):
        film = detail(('/en.jpg', 'en', 9), ('/ja.jpg', 'ja', 0))
        self.assertEqual(b.pick_swaps({'/ko.jpg', '/en.jpg', '/ja.jpg'}, film, lambda p: True), {'/ko.jpg': '/ja.jpg'})
        self.assertEqual(b.pick_swaps({'/en.jpg'}, film, lambda p: True), {})
        self.assertEqual(b.pick_swaps({'/ko.jpg'}, None, lambda p: True), {})

    def test_a_blank_teaser_is_passed_over(self):
        film = detail(('/black.jpg', 'en', 9), ('/plain.jpg', None, 3))
        self.assertEqual(b.pick_swaps({'/ko.jpg'}, film, lambda p: p != '/black.jpg'), {'/ko.jpg': '/plain.jpg'})
        self.assertEqual(b.pick_swaps({'/ko.jpg'}, film, lambda p: False), {}, 'the original poster stays')

    def test_blank_pictures_are_recognised(self):
        try:
            from PIL import Image, ImageDraw
        except ImportError:
            self.skipTest('Pillow is only installed where posters are fetched')

        def data(image):
            out = io.BytesIO()
            image.save(out, 'JPEG')
            return out.getvalue()
        black = Image.new('RGB', (154, 231), (2, 14, 8))
        ImageDraw.Draw(black).rectangle((8, 105, 146, 125), fill='white')
        self.assertTrue(b.mostly_blank(data(black)))
        self.assertFalse(b.mostly_blank(data(Image.linear_gradient('L').resize((154, 231)).convert('RGB'))))

    def test_posters_are_collected_by_film_without_the_quiz(self):
        path = '/abcdefghijklmnopqrstuvwxyz1.jpg'
        with tempfile.TemporaryDirectory() as folder:
            (Path(folder) / 'data').mkdir()
            (Path(folder) / 'data/movies.json').write_text(json.dumps({'movies': {'42': {'title': 'A', 'poster': 'https://image.tmdb.org/t/p/w500' + path}}}))
            (Path(folder) / 'data/poster-quiz.json').write_text(json.dumps([{'id': 7, 'title': 'B', 'poster': path}]))
            self.assertEqual(b.shown_posters(Path(folder)), ({'42': {path}}, {'42'}))

    def test_a_year_is_not_a_film(self):
        # The yearly charts list films under "2003", which is also the number of a film on TMDB.
        path = '/abcdefghijklmnopqrstuvwxyz1.jpg'
        with tempfile.TemporaryDirectory() as folder:
            (Path(folder) / 'data').mkdir()
            (Path(folder) / 'data/boxoffice.json').write_text(json.dumps({'by_year': {'2003': [{'title': 'A', 'poster': path}, {'title': 'B', 'tmdbId': 5, 'poster': path}]}}))
            self.assertEqual(dict(b.shown_posters(Path(folder))[0]), {'5': {path}})


if __name__ == '__main__':
    unittest.main()
