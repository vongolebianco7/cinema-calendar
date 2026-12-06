from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]

class ExperienceMobileTabsTests(unittest.TestCase):
    def test_comparison_table_removed_and_page_is_a_single_screen(self):
        text = (ROOT / "experience.html").read_text(encoding="utf-8")
        self.assertNotIn('id="experienceCompare"', text)
        self.assertNotIn('class="experienceCompare"', text)
        # 上のタブは置かず、劇場・料金も同じ画面に並べる。
        self.assertNotIn('class="expTabs"', text)
        self.assertNotIn('data-exp-tab=', text)
        for section in ("formatFinder", "aspect", "theater-seat-guide", "format-prices"):
            self.assertIn(f'id="{section}"', text)
        self.assertLess(text.index('id="aspect"'), text.index('id="theater-seat-guide"'))
        self.assertLess(text.index('id="theater-seat-guide"'), text.index('id="format-prices"'))

    def test_finder_is_first_section(self):
        text = (ROOT / "experience.html").read_text(encoding="utf-8")
        self.assertIn('id="formatFinder" data-exp-panel="recommend"', text)
        self.assertLess(text.index('id="formatFinder"'), text.index('id="aspect"'))

if __name__ == "__main__":
    unittest.main()
