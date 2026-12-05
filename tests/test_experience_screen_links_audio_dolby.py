from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]

class ExperienceScreenLinksAudioDolbyTests(unittest.TestCase):
    def setUp(self):
        self.text = (ROOT / 'experience.html').read_text(encoding='utf-8')

    def test_each_format_button_links_to_supported_screens(self):
        for fmt in ('IMAX', 'IMAX GT', 'Dolby Cinema', '4DX', 'MX4D', 'SCREENX'):
            self.assertIn(f'data-fmt="{fmt}" href="theaters.html?format={fmt.replace(" ", "%20")}"', self.text)

    def test_dolby_atmos_screens_stay_reachable(self):
        self.assertIn('theaters.html?format=Dolby%20Atmos', self.text)

if __name__ == '__main__':
    unittest.main()
