"""Wrestling shows that TMDB files as films stay off the settings map; films with a similar name stay on it."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from build_movie_settings import is_show  # noqa: E402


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


if __name__ == '__main__':
    unittest.main()
