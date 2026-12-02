from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]

class ExperienceRecommendationEvidenceTests(unittest.TestCase):
    def test_reasons_are_only_shown_with_concrete_evidence(self):
        for name in ('experience.html', 'cinelva/experience.html'):
            text = (ROOT / name).read_text(encoding='utf-8')
            self.assertIn('function evidenceHtml(row)', text)
            self.assertIn('確認できた根拠', text)
            self.assertIn('row.verifiedVersion', text)
            self.assertIn("if(row.key==='standard')return ''", text)
            self.assertNotIn('作品ジャンルとの相性を基準にした目安で、作品固有の上映仕様は未確認なら加点していません。', text)

    def test_page_uses_shared_screening_model_not_a_private_copy(self):
        for name in ('experience.html', 'cinelva/experience.html'):
            text = (ROOT / name).read_text(encoding='utf-8')
            self.assertIn('js/screening-model-v7.js', text)
            self.assertIn('V7.scoreMovie(', text)
            self.assertIn('V7.pickBest(', text)
            self.assertIn('data/screening_live_formats.json', text)
            self.assertNotIn('function scoreMovie(m)', text)
            self.assertNotIn("const imaxClassics=", text)

if __name__ == '__main__':
    unittest.main()
