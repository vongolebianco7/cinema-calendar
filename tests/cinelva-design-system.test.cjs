const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const root=path.join(__dirname,'..'),css=fs.readFileSync(path.join(root,'assets/theme.css'),'utf8');

test('every spacing, type, corner and breakpoint value is on the design scale',()=>{
 const run=spawnSync('python3',['scripts/apply_design_scale.py','--check'],{cwd:root,encoding:'utf8'});
 assert.equal(run.status,0,`${run.stdout}\n${run.stderr}\nRun: python3 scripts/apply_design_scale.py`);
});

test('the spacing tokens are one scale of 4px steps',()=>{
 const tokens=[...css.matchAll(/--space-(\d+):(\d+)px/g)];
 assert.ok(tokens.length>=10);
 for(const [,step,px] of tokens)assert.equal(Number(px),Number(step)*4);
});

test('small type stays at 11px or more and touch targets at 44px',()=>{
 const sizes=[...css.matchAll(/--type-[\w-]+:(\d+)px/g)].map(m=>Number(m[1]));
 assert.equal(Math.min(...sizes),11);
 assert.match(css,/--target:44px/);
});

test('both themes keep body and secondary text at 4.5:1 on their page colour',()=>{
 const light=css.match(/--bg:(#\w{6}); --panel:#\w{6}; --panel2:(#\w{6}); --text:(#\w{6});\s*--muted:(#\w{6})/);
 const lum=hex=>{const [r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b};
 const ratio=(a,b)=>{const [x,y]=[lum(a),lum(b)].sort((m,n)=>n-m);return (x+.05)/(y+.05)};
 for(const text of [light[3],light[4]])for(const ground of [light[1],light[2]])assert.ok(ratio(text,ground)>=4.5,`${text} on ${ground}`);
});

test('sideways rows keep the touch overhang inside, so they never scroll up and down',()=>{
 assert.match(css,/:is\(\.wnKinds,\.formatTry\):not\(#_\)\{[^}]*padding-block:8px;overflow-y:hidden/);
});

test('service names and links on narrow streaming cards wrap instead of being cut',()=>{
 assert.match(css,/#watchNow \.wnServices:not\(#_\)\{display:flex;flex-wrap:wrap/);
});

test('the English cinema page says it covers Japan only, and the Japanese page is unchanged',()=>{
 const read=f=>require('node:fs').readFileSync(require('node:path').join(__dirname,'..',f),'utf8');
 assert.match(read('scripts/build-en-pages.cjs'),/cinemas in Japan only/);
 assert.ok(read('theaters.html').includes('<h1>映画館を探す</h1>'));
});

test('the English calendar and movie finder say which country their dates are for, and let the reader choose',()=>{
 const build=fs.readFileSync('scripts/build-en-pages.cjs','utf8');
 assert.match(build,/streaming dates for <span data-region-choice>/);assert.match(build,/streaming for <span data-region-choice>/);assert.match(build,/TV listings are for Japan/);
 assert.match(css,/html\[lang="en"\][^{]*discountTable[^{]*\{content:"Member "/);
});

test('the language icon swaps with the page language and never paints its letter in a page colour',()=>{
 const read=f=>require('node:fs').readFileSync(require('node:path').join(__dirname,'..',f),'utf8'),icons=[...read('js/theme.js').matchAll(/<svg viewBox="0 0 28 24"[\s\S]*?<\/svg>/g)].map(m=>m[0]);
 assert.equal(icons.length,2);assert.notEqual(icons[0],icons[1]);
 for(const icon of icons){assert.doesNotMatch(icon,/var\(--/);assert.match(icon,/fill-rule="evenodd"/)}
 assert.ok(read('my-best10.html').includes(icons[0]));
 assert.ok(read('i18n/en-my-best10.cjs').includes("['"+icons[0]+"', '"+icons[1]+"']"));
});

test('shared links to the English quizzes carry their own card, and Best 10 stacks below 900px',()=>{
 const fs=require('node:fs'),at=f=>require('node:path').join(__dirname,'..',f),build=fs.readFileSync(at('scripts/build-en-pages.cjs'),'utf8');
 for(const f of ['og-poster-quiz-en.png','og-chain-quiz-en.png','og-house-quiz-en.png']){
  assert.ok(build.includes(f));
  const png=fs.readFileSync(at('assets/'+f));assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1200,630]);
 }
 assert.match(fs.readFileSync(at('my-best10.html'),'utf8'),/max-width:899px\)\{html body \.editor/);
});

test('every page gets its width rules before the first paint, so wide screens do not jump',()=>{
 const fs=require('node:fs'),path=require('node:path'),root=path.join(__dirname,'..');
 for(const f of fs.readdirSync(root).filter(f=>f.endsWith('.html'))){
  const html=fs.readFileSync(path.join(root,f),'utf8'),main=html.indexOf('<main');if(main<0)continue;
  for(const css of ['desktop-common.css','desktop-layout.css','global-search.css'])assert.ok(html.lastIndexOf('assets/'+css)<main,`${f}: ${css}`);
 }
});
