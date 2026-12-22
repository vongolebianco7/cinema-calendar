const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs');
const html=fs.readFileSync('rankings.html','utf8');
test('ranking gauges and award cards are built only near the screen, a few per frame',()=>{
  assert.match(html,/async function mountRankingGauges\(\)/);
  assert.match(html,/new IntersectionObserver\([^\n]*rootMargin:'700px 0px'/);
  assert.match(html,/performance\.now\(\)-started<8/,'work per frame is time-boxed');
  assert.match(html,/typeof IntersectionObserver!=='function'/,'older browsers still mount everything');
  assert.match(html,/async function hydrateOne\(card\)/);
  assert.match(html,/data-award-poster loading="lazy"/);
});
test('far-off ranking cards skip layout with remembered intrinsic size',()=>{
  assert.match(html,/\.awardGrid>\.awardCard\{content-visibility:auto;contain-intrinsic-size:auto 620px\}/);
  assert.match(html,/\.rankReviewWrap\{content-visibility:auto/);
});
