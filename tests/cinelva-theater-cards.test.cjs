'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync('theaters.html','utf8');
test('phones get theater cards with labelled cells instead of a swipe table',()=>{
 assert.match(html,/data-label="IMAX"/);
 assert.match(html,/\.theaterTable tr\{display:block/);
 assert.match(html,/\.tableHint\{display:none!important\}/);
});
