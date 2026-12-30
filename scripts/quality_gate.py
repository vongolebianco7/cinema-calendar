#!/usr/bin/env python3
"""Fast, zero-LLM quality gate for CINELVA's active product surface."""
from pathlib import Path
import re, subprocess, sys, tempfile
ROOT=Path(__file__).resolve().parents[1];failures=[]
def run(cmd):
 if cmd[0]=='python': cmd=[sys.executable,*cmd[1:]]
 print('+',' '.join(cmd));r=subprocess.run(cmd,cwd=ROOT,text=True,capture_output=True)
 if r.stdout: print(r.stdout,end='')
 if r.returncode:
  if r.stderr: print(r.stderr,end='',file=sys.stderr)
  failures.append(' '.join(cmd))
for html in sorted(ROOT.glob('*.html')):
 text=html.read_text(encoding='utf-8')
 for i,script in enumerate(re.findall(r'<script(?:\s[^>]*)?>(.*?)</script>',text,flags=re.S|re.I)):
  if not script.strip(): continue
  with tempfile.NamedTemporaryFile('w',suffix='.js',encoding='utf-8',delete=False) as f:f.write(script);tmp=f.name
  r=subprocess.run(['node','--check',tmp],text=True,capture_output=True);Path(tmp).unlink(missing_ok=True)
  if r.returncode: print(f'{html.name} inline script #{i}:\n{r.stderr}',file=sys.stderr);failures.append(f'{html.name} inline script #{i}')
commands=[['node','--check','js/cinelva-poster-quiz.js'],['node','--test','tests/cinelva-poster-quiz.test.cjs'],['node','--check','js/cinelva-records-page.js'],['node','--check','js/cinelva-data-quality.js'],['node','--check','js/cinelva-official-offers.js'],['node','--check','js/cinelva-share-image.js'],['node','--test','tests/cinelva-data-quality.test.cjs','tests/cinelva-share-image.test.cjs'],['node','--test','tests/cinelva-mobile-smoke-readiness.test.cjs'],['python','-m','unittest','tests.test_availability_update','tests.test_award_identity'],['python','scripts/check_release_data.py'],['node','--test','tests/cinelva-modal-boxoffice-regression.test.cjs'],['node','--test','tests/cinelva-eight-issues.test.cjs'],['node','--test','tests/cinelva-theme.test.cjs'],['node','--test','tests/cinelva-insights.test.cjs','tests/cinelva-library-records.test.cjs','tests/cinelva-storage.test.cjs','tests/cinelva-backup.test.cjs','tests/cinelva-my-page-contract.test.cjs'],['python','scripts/test_autonomous_execution_contract.py'],['python','-m','unittest','tests.test_autonomy_state_machine','-v'],['python','tests/test_my_cinemap_three_column_export.py'],['python','-m','unittest','discover','-s','tests','-p','test_brand_identity.py','-v'],['python','scripts/check_sources.py'],['python','scripts/check_discovery_ui.py'],['python','scripts/check_core_journey.py'],['python','scripts/check_screening_formats.py'],['python','scripts/check_work_state.py'],['python','-m','unittest','tests.test_work_state'],['node','--test','tests/ocean-photo-four-points.test.cjs'],['node','--test','tests/ocean-visible-density.test.cjs'],['node','--test','tests/ocean-natural-population-layout.test.cjs'],['node','--test','tests/ocean-500-natural-density.test.cjs'],['node','--test','tests/ocean-500-performance-contract.test.cjs'],['node','--test','tests/ocean-milestone-stars.test.cjs'],['node','--test','tests/ocean-ecosystem.test.cjs'],['node','--test','tests/ocean-renderer-contract.test.cjs'],['node','--test','tests/ocean-renderer-compliance.test.cjs'],['node','--test','tests/ocean-renderer-quality.test.cjs'],['node','--test','tests/ocean-schooling.test.cjs'],['node','--test','tests/ocean-creature-diversity.test.cjs'],['node','--test','tests/ocean-growth-moment.test.cjs'],['node','--test','tests/ocean-poc-selection.test.cjs'],['node','--test','tests/ocean-real-fish-binary.test.cjs'],['node','--test','tests/ocean-real-fish-motion.test.cjs'],['node','--test','tests/ocean-photo-mount-order.test.cjs'],['node','--test','tests/ocean-photo-integration.test.cjs'],['node','--test','tests/ocean-photo-ecosystem.test.cjs'],['node','--test','tests/ocean-rating-ecology.test.cjs'],['node','--test','tests/ocean-photo-natural-motion.test.cjs'],['node','--test','tests/ocean-history-ecology.test.cjs'],['node','--test','tests/ocean-photo-fallback.test.cjs'],['node','--test','tests/ocean-creature-unlocks.test.cjs'],['node','--test','tests/ocean-distinct-photo-assets.test.cjs'],['node','--test','tests/ocean-biodiversity-assets.test.cjs'],['node','--test','tests/ocean-real-scale-catalog.test.cjs'],['node','--test','tests/ocean-ordinary-species-expansion.test.cjs'],['node','--test','tests/ocean-habitat-depth.test.cjs'],['node','--test','tests/ocean-population-schools.test.cjs'],['node','--test','tests/ocean-terrain-map.test.cjs'],['node','--test','tests/ocean-terrain-reaction.test.cjs'],['node','--test','tests/ocean-approved-background.test.cjs'],['node','--test','tests/ocean-record-driven-maturity.test.cjs'],['node','--test','tests/ocean-rated-maturity.test.cjs'],['node','--test','tests/ocean-rating-spectrum.test.cjs'],['node','--test','tests/ocean-continuous-mesh-deformation.test.cjs'],['python','tests/test_ocean_living_renderer.py']]
commands.append(['node','scripts/check_dependency_licenses.cjs'])
active_node_tests=sorted(str(p.relative_to(ROOT)) for p in (ROOT/'tests').glob('cinelva-*.test.cjs'))
commands.append(['python','-m','unittest','discover','-s','tests','-p','test_streaming_poster_enrichment.py'])
commands.append(['python','-m','unittest','tests.test_boxoffice_poster_backfill'])
commands.append(['python','-m','unittest','tests.test_added_works_posters'])
commands.append(['python','-m','unittest','tests.test_movie_map_shows'])
commands.append(['python','-m','unittest','tests.test_poster_swaps'])
run(['node','--test',*active_node_tests])
run(['python','-m','unittest','tests.test_streaming_discovery_compliance'])
run(['python','-m','unittest','discover','-s','tests','-p','test_streaming_sirat_catalog_regression.py'])
run(['python','-m','unittest','tests.test_streaming_coverage_audit'])
run(['python','-m','unittest','tests.test_atomic_streaming_publish'])
run(['python','-m','unittest','tests.test_manual_theatrical'])
run(['python','-m','unittest','tests.test_godzilla_zero_dolby_evidence'])
run(['python','-m','unittest','tests.test_streaming_event_normalization'])
run(['python','-m','unittest','tests.test_streaming_quality_gate_contract'])
run(['python','-m','unittest','tests.test_external_data_registry','tests.test_update_rankings','tests.test_data_write_queue','tests.test_availability_time_budget','tests.test_film_event_refresh','tests.test_outdoor_event_refresh','tests.test_syoboi_tv_movies'])
run(['node','--test','tests/calendar-dedupe.test.cjs'])
run(['python','-m','unittest','tests.test_discover_catalog'])
run(['python','-m','unittest','tests.test_director_enrichment','tests.test_now_playing_update','tests.test_streaming_announcement_import','tests.test_theater_equipment_preservation','tests.test_theatrical_duplicate_identity'])
for cmd in commands:
 if cmd[:2]==['node','--test'] and all(path in active_node_tests for path in cmd[2:]): continue
 if any('ocean-' in token or 'ocean_' in token or token.startswith('test_ocean') for token in cmd): continue
 if (ROOT/cmd[1]).exists() if len(cmd)>1 and ('/' in cmd[1] or cmd[1].endswith('.js') or cmd[1].endswith('.cjs')) else True: run(cmd)
if failures:
 print('\nQUALITY GATE FAILED:',file=sys.stderr)
 for f in failures: print(' -',f,file=sys.stderr)
 sys.exit(1)
print('\nQUALITY GATE PASSED')
