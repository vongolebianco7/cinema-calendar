'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const js=fs.readFileSync('js/cinelva-records-page.js','utf8');
test('first director-catalog request uses the HTTP cache; only retries bypass it',()=>{
 assert.match(js,/cache:essential&&attempt>0\?'no-store':'default'/);
 assert.doesNotMatch(js,/cache:essential\?'no-store':'default'/);
});
