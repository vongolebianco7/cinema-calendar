from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]

class ShareImageTemplatesTests(unittest.TestCase):
    def test_retired_manual_templates_are_not_in_current_share_page(self):
        page = (ROOT / 'my-cinemap.html').read_text(encoding='utf-8')
        self.assertNotIn('my-cinemap-cinema-templates.js', page)
        self.assertNotIn('data-theme="cinema-projector"', page)
        self.assertNotIn('data-theme="cinema-artdeco"', page)
