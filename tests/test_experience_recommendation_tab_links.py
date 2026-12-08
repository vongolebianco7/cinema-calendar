from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]

class ExperienceRecommendationTabLinksTests(unittest.TestCase):
    def test_cards_link_to_the_guide_comparison(self):
        text = (ROOT / 'experience.html').read_text(encoding='utf-8')
        self.assertIn('window.switchExperienceTab', text)
        self.assertIn('a[href="#aspect"]', text)
        self.assertNotIn('role="button"', text)

if __name__ == '__main__':
    unittest.main()
