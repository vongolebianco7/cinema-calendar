'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');

test('review controls never read window.innerWidth per card (it forced a layout for each of ~150 cards)',()=>{
 const source=read('js/cinelva-quick-rate.js');
 const body=source.slice(source.indexOf('function attachInlineScore'),source.indexOf('function attachInlineScore')+30000);
 assert.doesNotMatch(body,/window\.innerWidth/);
 assert.match(source,/matchMedia\('\(max-width:639\.98px\)'\)/);
});

test('rail reset does not read clientWidth while binding a rail',()=>{
 const source=read('js/cinelva-rail-reset.js');
 const bind=source.slice(source.indexOf('function bind'),source.indexOf('function scan'));
 assert.doesNotMatch(bind,/clientWidth\)?;?\s*\n?\s*new MutationObserver|hidden=!rail\.clientWidth/);
 assert.match(bind,/hidden=false/);
});

test('discover reserves the weekend pick box before its script runs (no 600px layout shift)',()=>{
 const html=read('discover.html');
 assert.match(html,/#weekendPick\{[^}]*min-height:640px/);
 assert.match(html,/@media\(max-width:720px\)\{#weekendPick\{min-height:640px\}\}/);
});

test('discover review mounting looks films up in a Map, not by scanning arrays per card',()=>{
 const html=read('discover.html');
 const fn=html.slice(html.indexOf('function mountDiscoverReviews'),html.indexOf('const discoverReviewObserver'));
 assert.match(fn,/new Map\(\)/);
 assert.doesNotMatch(fn,/\]\.find\(/);
});

test('discover keeps cards when only the service tags change',()=>{
 const html=read('discover.html');
 assert.match(html,/renderSignature/);
 assert.match(html,/subscriptionChips\(movie\)/);
});

test('the format animation stays sharp: only 3x screens may drop, to 2x, and only when that helps',()=>{
 const source=read('js/cinelva-format-3d.js'),tick=source.split('function tick(now)')[1].split('const wakeDraw')[0],pace=source.split('function pace(gap)')[1].split('function tick(now)')[0];
 assert.match(source,/dpr = Math\.min\(dprCap, window\.devicePixelRatio \|\| 1\)/);
 assert.match(source,/let dprCap = 3/);
 assert.deepEqual([...source.matchAll(/dprCap = ([\d.]+)/g)].map(m=>Number(m[1])).sort(),[2,3,3],'never below 2x');
 assert.match(pace,/middle > before \* \.85\) dprCap = 3/,'detail comes back when lowering it did not help');
 assert.match(pace,/devicePixelRatio \|\| 1\) > 2/);
 assert.match(tick,/pace\(now - last\)/,'the time between frames is measured, not the time to issue commands');
 assert.doesNotMatch(source,/skipNext|drawCost/);
 assert.equal((source.match(/performance\.now\(\)/g)||[]).length,1,'one clock for the whole frame');
});
test('the film is composed once at the exact pixels it covers and fish are drawn from ready-made frames',()=>{
 const source=read('js/cinelva-format-3d.js'),schools=source.split('function schools(')[1].split('/* 水面の光')[0];
 assert.match(source,/filmScale = Math\.min\(1\.5, shownWidth \/ crop\[2\]\)/);
 assert.match(source,/sizeFilm\(fmt, Math\.round\(W \* wideFit\(fmt\)\.sw \* dpr\)\)/);
 assert.equal((schools.match(/drawImage/g)||[]).length,1);
 assert.doesNotMatch(schools,/for \(let at/);
});

test('discover builds the rest of a long shelf only as the visitor scrolls it',()=>{
 const html=read('discover.html');
 assert.match(html,/const FIRST=14,BATCH=14/);
 assert.match(html,/grid\.onscroll=/);
 assert.match(html,/grid\.__renderToken!==token/);
});

test('the streaming shelf loads its data when it is about to be seen',()=>{
 const source=read('js/cinelva-watch-now.js');
 assert.match(source,/rootMargin:"700px 0px"/);
});

test('experience reserves the room it fills later',()=>{
 const html=read('experience.html');
 assert.match(html,/#fmtSeatPrice\{min-height:172px\}/);
 assert.match(html,/html body \.modeTabs\{margin:6px 0 10px\}/);
});

test('every page carries the no-double-tap-zoom style exactly once',()=>{
 const files=require('node:child_process').execSync("git ls-files '*.html' scripts/build-movie-pages.cjs",{cwd:path.join(__dirname,'..')}).toString().trim().split('\n').filter(f=>!/^(tests|node_modules)\//.test(f));
 for(const file of files)assert.equal((read(file).match(/id=\\?"cinelvaNoDoubleTapZoom\\?"/g)||[]).length,1,file);
});

test('poster hydration serves card-sized w342 artwork and loads the detail thumbnail eagerly', () => {
  const src = read('js/cinelva-movie-identity.js');
  assert.match(src, /const sizedPoster = \(url, el\) =>[^\n]*\/t\/p\/w500\/[^\n]*\/t\/p\/w342\//);
  assert.match(src, /sizedPoster\(posterFor\(m\), image\)/);
  assert.match(src, /\.movieDetailPoster"\) \|\| container\.matches\?\.\("\.movieDetailPoster"\) \? "eager" : "lazy"/);
});

test('closing a deep-linked detail returns to the site root the user came from instead of the discover page', () => {
  const html = read('search.html');
  const body = html.slice(html.indexOf('function exitDetail'));
  assert.match(body, /ref\.pathname==='\/'/, 'a referrer of "/" (the production calendar) must count as returnable');
  assert.match(body, /history\.back\(\)/);
  assert.match(body, /location\.assign\("discover\.html"\)/, 'direct entries without a usable referrer still go to discover');
});
