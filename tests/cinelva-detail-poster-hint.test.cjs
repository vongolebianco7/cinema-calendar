const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs');
const index=fs.readFileSync('index.html','utf8'),search=fs.readFileSync('search.html','utf8');
test('calendar hands the poster to the work page and the work page shows it while loading',()=>{
  assert.match(index,/function rememberPosterHint\(m\)/);
  assert.match(index,/rememberPosterHint\(m\);warmWorkDetail\(m\)/);
  assert.match(index,/sessionStorage\.setItem\("cinelva\.posterHint"/);
  assert.match(search,/function loadingPreviewHtml\(id\)/);
  assert.match(search,/detail\.innerHTML=loadingPreviewHtml\(initialId\)/);
  assert.match(search,/String\(h\.id\)===String\(id\)/,'hint must only apply to the same work');
  assert.match(search,/\^https:/,'only https posters are used');
});
