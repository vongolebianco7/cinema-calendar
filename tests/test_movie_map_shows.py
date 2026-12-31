"""Settings map: wrestling shows stay off it, films with a similar name stay on it, and journeys through Japan keep all their places."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from build_movie_settings import is_show, trim  # noqa: E402


class ShowsTest(unittest.TestCase):
    def test_shows(self):
        for title in ('STARDOM in CHIBA 2025', 'Stardom 5STAR Grand Prix 2025 - Day 1', 'Marigold Summer Gold Shine 2024 ~ Day 2',
                      'スターダム旗揚げ15周年記念シリーズ NEW YEAR STARS 2026 in OSAKA DAY1', '第15回 ゴッデス・オブ・スターダム ～タッグリーグ開幕戦～ in KORAKUEN',
                      "東京女子プロレス'26", 'TJPW Texas Stampede in Austin ~ Day 1', 'NEW BLOOD 30', 'WrestleMania 40'):
            self.assertTrue(is_show(title), title)

    def test_films(self):
        for title in ('Marigold', 'Marigold Fields Forever', 'Marigolds in Flower', 'Stardom', '大阪プロレス飯店', 'ヘッド・ロック ＧＯ！ＧＯ！アメリカン・プロレス',
                      'New Blood', 'Pride and Prejudice', 'The Wrestler', 'スターダム'):
            self.assertFalse(is_show(title), title)

    def test_journeys_keep_their_places(self):
        names = ('Tokyo', 'Kobe', 'Miyazaki Prefecture')
        places = [[n, n, 35, 135, 1, [0, 1]] for n in names]
        films = [[916224, 'すずめの戸締まり', '2022', '/a.jpg', 9], [1, 'Another film', '2022', '/b.jpg', 1]]
        counts = {'Tokyo': [0, 4], 'Kobe': [0, 1], 'Miyazaki Prefecture': [0, 0]}
        rows, _ = trim(places, films, {'916224': counts, '1': counts})
        self.assertEqual({r[0]: r[5] for r in rows}, {'Tokyo': [0, 1], 'Kobe': [0], 'Miyazaki Prefecture': [0]})

    def test_sex_films(self):
        from adult_films import OUT, STAY, adult_films
        import json, tempfile
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'tags.json'
            path.write_text(json.dumps({'tags': {'pink film': [10, 35018], 'erotic movie': [11, 12], 'sexploitation': [13]}}))
            found = adult_films(path, lambda film: {11: 5000}.get(film, 5))
        self.assertEqual(found - OUT, {10, 12}, 'a well-known film, a checked one and an action film stay')
        self.assertFalse(OUT & STAY)
        self.assertFalse(OUT & {24, 393, 86666, 28830, 10995})


if __name__ == '__main__':
    unittest.main()
