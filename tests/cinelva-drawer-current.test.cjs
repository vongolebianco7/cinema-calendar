const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const src=fs.readFileSync('js/theme.js','utf8');
test('drawer marks the current page for both .html and Cloudflare pretty URLs, and groups use color, not rules',()=>{
  const m=src.match(/const norm = (path => [^\n]+);/);assert.ok(m);const norm=eval(m[1]);
  assert.equal(norm('/rankings.html'),norm('/rankings'));
  assert.equal(norm('/index.html'),norm('/'));
  assert.equal(norm('/my-cinelva/'),norm('/my-cinelva'));
  assert.notEqual(norm('/rankings'),norm('/discover'));
  assert.doesNotMatch(src,/gDrawerGroup\{[^}]*border-top:2px/);
  assert.match(src,/gDrawerGroup\{[^}]*background:rgba\(184,147,79,\.2\)/);
});
test('the current drawer item is marked with a quiet dot, not a band or label',()=>{
  assert.match(src,/a\[aria-current="page"\]::after\{content:"";[^}]*border-radius:50%/);
  assert.doesNotMatch(src,/content:"表示中"/);
  assert.doesNotMatch(src,/a\[aria-current="page"\]\{[^}]*background:/);
});
