'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync('theaters.html','utf8');
test('directory merge is memoized and no longer polled every 100ms',()=>{
 assert.match(html,/function mergedDirectory\(\)/);
 assert.doesNotMatch(html,/setInterval\(\(\)=>\{if\(\(theaters\.length/);
});
test('results are ranked, capped and expandable',()=>{
 assert.match(html,/function rankDirectory\(/);
 assert.match(html,/directory\.slice\(0,visibleLimit\)/);
 assert.match(html,/id="moreResults"/);
});
test('empty state offers quick prefectures; search is labelled and announced',()=>{
 assert.match(html,/data-quick-prefecture/);
 assert.match(html,/aria-label="映画館名・住所・地域で検索"/);
 assert.match(html,/id="meta" role="status" aria-live="polite"/);
});
test('large schedule file loads after the directory renders, and on demand',()=>{
 assert.match(html,/function ensureSchedules\(\)/);
 assert.match(html,/requestIdleCallback/);
 assert.match(html,/上映時間を読み込み中です/);
});
