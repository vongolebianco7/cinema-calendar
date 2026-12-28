import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import build_ja_titles as b


class JaTitles(unittest.TestCase):
    def test_only_unreadable_titles_need_one(self):
        self.assertTrue(b.needs_title('얼굴') and b.needs_title('Ночной дозор'))
        self.assertFalse(b.needs_title('RRR') or b.needs_title('顔') or b.needs_title('Amélie'))

    def test_chinese_titles_are_not_taken_for_japanese(self):
        self.assertTrue(b.needs_title('不说话的爱') and b.needs_title('长津湖'))
        self.assertFalse(b.needs_title('東京物語') or b.needs_title('愛がきこえる') or b.needs_title('国宝'))
        self.assertEqual(b.pick_title({'title': '长津湖'}), '')

    def test_chinese_films_in_plain_kanji_need_a_title_unless_japan_uses_it(self):
        film = {'original_language': 'cn', 'title': '無間道', 'original_title': '無間道',
                'alternative_titles': {'titles': [{'iso_3166_1': 'JP', 'title': 'インファナル・アフェア', 'type': ''}]}}
        self.assertTrue(b.untranslated_chinese(film))
        self.assertEqual(b.pick_title(film), 'インファナル・アフェア')
        self.assertFalse(b.untranslated_chinese({**film, 'translations': {'translations': [{'iso_639_1': 'ja', 'data': {'title': '無間道'}}]}}))
        self.assertFalse(b.untranslated_chinese({'original_language': 'ja', 'title': '国宝', 'original_title': '国宝'}))

    def test_plain_japanese_release_title_wins(self):
        rows = [{'iso_3166_1': 'JP', 'title': 'Kao', 'type': ''}, {'iso_3166_1': 'JP', 'title': '仮題', 'type': 'working title'},
                {'iso_3166_1': 'JP', 'title': '顔', 'type': ''}, {'iso_3166_1': 'TW', 'title': '臉', 'type': ''}]
        self.assertEqual(b.pick_title({'title': '얼굴', 'alternative_titles': {'titles': rows}}), '顔')
        self.assertEqual(b.pick_title(None), '')

    def test_wikidata_uses_the_article_name_and_skips_ambiguous_ids(self):
        row = lambda t, i, **k: {'tmdb': {'value': t}, 'item': {'value': i}, **{n: {'value': v} for n, v in k.items()}}
        self.assertEqual(b.pick_wikidata([row('1', 'Q1', article='母なる証明 (映画)', label='x'), row('2', 'Q2', label='破果'),
                                          row('3', 'Q3', label='甲'), row('3', 'Q4', label='乙'), row('4', 'Q5', label='Abc')]), {'1': '母なる証明', '2': '破果'})

    def test_english_title_and_readable_poster_stand_in_until_japan_has_one(self):
        detail = {'poster_path': '/ko.jpg', 'translations': {'translations': [{'iso_639_1': 'ko', 'data': {'title': '돈'}}, {'iso_639_1': 'en', 'data': {'title': 'Money'}}]},
                  'images': {'posters': [{'file_path': '/plain.jpg', 'iso_639_1': None, 'vote_count': 9}, {'file_path': '/en.jpg', 'iso_639_1': 'en', 'vote_count': 1}]}}
        self.assertEqual(b.pick_english(detail), 'Money')
        self.assertEqual(b.pick_poster(detail), ['/ko.jpg', '/en.jpg'])
        self.assertIsNone(b.pick_poster({**detail, 'poster_path': '/plain.jpg'}))
        self.assertIsNone(b.pick_poster({'poster_path': '/ko.jpg', 'images': {'posters': []}}))
        self.assertEqual((b.pick_english(None), b.pick_poster(None)), ('', None))

    def test_films_listed_by_key_are_found(self):
        import json, tempfile
        with tempfile.TemporaryDirectory() as folder:
            (Path(folder) / 'data').mkdir()
            (Path(folder) / 'data/availability.json').write_text(json.dumps({'movies': {'42': {'title': '돈'}, '43': {'title': '顔'}}}))
            self.assertEqual(b.film_ids(Path(folder)), ['42'])


if __name__ == '__main__':
    unittest.main()
