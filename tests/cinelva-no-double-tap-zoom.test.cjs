const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),cp=require('child_process');
// 全ページで、連続タップによるダブルタップズームを止める（ピンチズームは残す）。
test('every page disables double-tap zoom without blocking pinch zoom',()=>{
  const pages=cp.execSync('git ls-files "*.html"',{encoding:'utf8'}).split('\n').filter(Boolean);
  assert.ok(pages.length>=20);
  for(const f of pages){const s=fs.readFileSync(f,'utf8');
    assert.match(s,/id="cinelvaNoDoubleTapZoom">html\{touch-action:manipulation\}/,f+' has the rule');
    assert.doesNotMatch(s,/user-scalable=no|maximum-scale=1[^0-9]/,f+' keeps pinch zoom')}
  assert.match(fs.readFileSync('scripts/build-movie-pages.cjs','utf8'),/cinelvaNoDoubleTapZoom/,'generated movie pages too');
});
