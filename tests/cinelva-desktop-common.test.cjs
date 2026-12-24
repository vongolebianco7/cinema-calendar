'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),read=file=>fs.readFileSync(path.join(root,file),'utf8');
test('every rendered page loads the shared desktop styles only on wide screens',()=>{
 const pages=JSON.parse(read('quality/route-manifest.json')).routes.map(r=>r.path).filter(p=>!['agent.html','streaming.html'].includes(p));
 for(const page of pages){
  const html=read(page);
  assert.match(html,/<link rel="stylesheet" href="(?:\.\.\/)?assets\/desktop-common\.css\?v=[\w-]+" media="\(min-width:900px\)">/,page);
  assert.match(html,/js\/cinelva-rail-nav\.js\?v=[\w-]+" defer/,page);
 }
});
test('rail arrows are limited to mouse-driven wide screens',()=>{
 assert.match(read('js/cinelva-rail-nav.js'),/\(min-width:900px\) and \(hover:hover\) and \(pointer:fine\)/);
});
test('the format stage starts at its final ratio instead of growing from zero',()=>{
 const tick=read('js/cinelva-format-3d.js').split('function tick(now)')[1].split('const wakeDraw')[0];
 assert.ok(tick.indexOf('if (!shown) shown = target')>=0);
 assert.ok(tick.indexOf('if (!shown) shown = target')<tick.indexOf('lerp(shown'));
});
test('reduced-motion visitors can start the format animation themselves',()=>{
 assert.match(read('js/cinelva-format-3d.js'),/calm\.matches && root\.dataset\.motion !== 'on'/);
 assert.match(read('js/cinelva-fourd-effects.js'),/root\.dataset\.motion !== 'on'/);
});
test('Windows starts the format animation even with system animations off, and keeps the stop button',()=>{
 const source=read('js/cinelva-format-3d.js');
 assert.match(source,/calm\.matches && !root\.dataset\.motion && \/Windows\/\.test\(navigator\.userAgent\)\) root\.dataset\.motion = 'on'/);
 assert.match(source,/play\.hidden = !calm\.matches/);
 for(const file of ['js/cinelva-format-3d.js','js/cinelva-fourd-effects.js'])assert.doesNotMatch(read(file),/e\[0\]\.isIntersecting/,'the newest visibility report decides');
});
test('feedback submit styling does not leak into the header search button',()=>{
 assert.doesNotMatch(read('assets/feedback.css'),/\.feedbackPage button\[type=submit\]/);
});
test('public pages describe themselves to search engines and unknown URLs get a real 404',()=>{
 for(const page of ['index.html','discover.html','rankings.html','theaters.html','revivals.html','search.html','experience.html','my-cinelva/index.html'])assert.match(read(page),/<meta name="description" content="[^"]{15,}"/,page);
 assert.match(read('scripts/build-static.cjs'),/'404\.html'/);
});
test('the hidden My Best 10 record box stays hidden',()=>{
 assert.match(read('my-best10.html'),/\.best10Backup\[hidden\][^}]*display:none!important/);
});
test('the space held for the theme shelf follows the real shelf height, not the full screen width',()=>{
 assert.match(read('discover.html'),/\.popularShelves\{min-height:calc\(318px \+ 28vw\)\}/);
});
