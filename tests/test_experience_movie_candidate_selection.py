from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]

class ExperienceMovieCandidateSelectionTests(unittest.TestCase):
    def test_live_candidates_require_explicit_selection_before_recommendations(self):
        text = (ROOT / 'experience.html').read_text(encoding='utf-8')
        self.assertIn('id="formatCandidates"', text)
        self.assertIn('id="formatSelectedMovie"', text)
        self.assertIn('let candidates=[],selectedMovie=null', text)
        self.assertIn('data-candidate-index', text)
        self.assertIn('selectedMovie=candidates[i]', text)
        self.assertIn('renderSelectedMovie();renderRecommendation()', text)
        self.assertIn('setTimeout(loadCandidates,250)', text)
        self.assertIn("input.addEventListener('input'", text)
        self.assertIn('candidateBox.hidden=false', text)
        self.assertNotIn('id="formatJudge"', text)

    def test_single_best_pick_is_shown_before_alternatives(self):
        text = (ROOT / 'experience.html').read_text(encoding='utf-8')
        self.assertIn('いちばんのおすすめ', text)
        self.assertIn('class="formatBest"', text)
        self.assertIn('class="formatOthers"', text)
        self.assertLess(text.index('class="formatBest"'), text.index('class="formatOthers"'))

    def test_unverified_reason_copy_is_not_shown_as_evidence(self):
        text = (ROOT / 'experience.html').read_text(encoding='utf-8')
        self.assertNotIn('作品ジャンルとの相性を基準にした目安で', text)
        self.assertIn('公式に確認できた上映・仕様は「確認できた根拠」に分けて表示します', text)

if __name__ == '__main__':
    unittest.main()
