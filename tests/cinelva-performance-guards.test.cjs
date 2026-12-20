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

test('the format animation caps its pixel ratio and skips frames when drawing is slow',()=>{
 const source=read('js/cinelva-format-3d.js');
 assert.match(source,/dpr = Math\.min\(2, window\.devicePixelRatio \|\| 1\); \/\* 3倍/);
 assert.match(source,/skipNext = drawCost > 14/);
});

test('every page carries the no-double-tap-zoom style exactly once',()=>{
 const files=require('node:child_process').execSync("git ls-files '*.html' scripts/build-movie-pages.cjs",{cwd:path.join(__dirname,'..')}).toString().trim().split('\n').filter(f=>!/^(tests|node_modules)\//.test(f));
 for(const file of files)assert.equal((read(file).match(/id=\\?"cinelvaNoDoubleTapZoom\\?"/g)||[]).length,1,file);
});
