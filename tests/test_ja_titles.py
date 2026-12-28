import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import build_ja_titles as b


class JaTitles(unittest.TestCase):
    def test_only_unreadable_titles_need_one(self):
        self.assertTrue(b.needs_title('얼굴') and b.needs_title('Ночной дозор'))
        self.assertFalse(b.needs_title('RRR') or b.needs_title('顔') or b.needs_title('Amélie'))

    def test_plain_japanese_release_title_wins(self):
        rows = [{'iso_3166_1': 'JP', 'title': 'Kao', 'type': ''}, {'iso_3166_1': 'JP', 'title': '仮題', 'type': 'working title'},
                {'iso_3166_1': 'JP', 'title': '顔', 'type': ''}, {'iso_3166_1': 'TW', 'title': '臉', 'type': ''}]
        self.assertEqual(b.pick_title({'title': '얼굴', 'alternative_titles': {'titles': rows}}), '顔')
        self.assertEqual(b.pick_title(None), '')

    def test_wikidata_uses_the_article_name_and_skips_ambiguous_ids(self):
        row = lambda t, i, **k: {'tmdb': {'value': t}, 'item': {'value': i}, **{n: {'value': v} for n, v in k.items()}}
        self.assertEqual(b.pick_wikidata([row('1', 'Q1', article='母なる証明 (映画)', label='x'), row('2', 'Q2', label='破果'),
                                          row('3', 'Q3', label='甲'), row('3', 'Q4', label='乙'), row('4', 'Q5', label='Abc')]), {'1': '母なる証明', '2': '破果'})


if __name__ == '__main__':
    unittest.main()
