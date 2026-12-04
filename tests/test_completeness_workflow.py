import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WORKFLOW = ROOT / '.github' / 'workflows' / 'completeness-scorecard.yml'


class CompletenessWorkflowTests(unittest.TestCase):
    def test_workflow_has_required_score_producer_jobs(self):
        text = WORKFLOW.read_text(encoding='utf-8')
        for job in ['mobile-e2e:', 'journey-e2e:', 'data-compliance:', 'score:']:
            self.assertIn(job, text)
        self.assertIn('needs: [mobile-e2e, journey-e2e, data-compliance]', text)
        self.assertNotIn('ocean:', text)

    def test_journey_job_runs_both_mobile_browsers(self):
        text = WORKFLOW.read_text(encoding='utf-8')
        self.assertIn('tests/journeys/core-journeys.mjs', text)
        self.assertIn('CINEMAP_BROWSER=chromium', text)
        self.assertIn('CINEMAP_BROWSER=webkit', text)

    def test_mobile_job_scores_performance_bands(self):
        text = WORKFLOW.read_text(encoding='utf-8')
        self.assertIn('tests/product/performance-score.mjs', text)

    def test_retired_ocean_job_and_mapper_are_not_run(self):
        text = WORKFLOW.read_text(encoding='utf-8')
        self.assertNotIn('Ocean', text)
        self.assertNotIn('ocean', text)

    def test_data_compliance_job_reuses_existing_source_and_critic_checks(self):
        text = WORKFLOW.read_text(encoding='utf-8')
        for required in [
            'scripts/check_sources.py',
            'scripts/check_core_journey.py',
            'scripts/check_critic_map.py',
            'scripts/check_critic_evidence.js',
            'scripts/map_data_compliance_metrics.py',
        ]:
            self.assertIn(required, text)

    def test_score_job_can_fetch_main_baseline_after_bootstrap_merge(self):
        text = WORKFLOW.read_text(encoding='utf-8')
        self.assertIn('push:', text)
        self.assertIn('branches: [main]', text)
        self.assertIn('actions: read', text)
        self.assertIn('gh run list', text)
        self.assertIn('--branch main', text)
        self.assertIn('completeness-score', text)
        self.assertIn('--baseline artifacts/completeness/main-score.json', text)
        self.assertIn('--enforce-phase-a', text)
        self.assertIn('Scorecard version changed', text)

    def test_all_producer_metrics_reach_score_job_without_artifact_storage(self):
        text = WORKFLOW.read_text(encoding='utf-8')
        self.assertEqual(text.count('metrics: ${{ steps.metrics.outputs.metrics }}'), 3)
        for job in ['mobile-e2e', 'journey-e2e', 'data-compliance']:
            self.assertIn('needs.%s.outputs.metrics' % job, text)
        self.assertNotIn('actions/download-artifact', text)

    def test_scorecard_browsers_run_only_for_scorecard_changes(self):
        text = WORKFLOW.read_text(encoding='utf-8')
        pull_request = text.split('  pull_request:', 1)[1].split('  push:', 1)[0]
        self.assertIn('paths:', pull_request)
        for path in [
            "'quality/scorecard.json'",
            "'quality/external-data-registry.json'",
            "'quality/route-manifest.json'",
            "'scripts/score_quality.py'",
            "'scripts/quality_report.py'",
            "'tests/product/**'",
        ]:
            self.assertIn(path, pull_request)
        self.assertNotIn("'quality/**'", pull_request)
        self.assertNotIn("'quality/production-proof.json'", pull_request)
        self.assertNotIn("'*.html'", pull_request)
        self.assertNotIn("'my-cinelva/**'", pull_request)


if __name__ == '__main__':
    unittest.main()
