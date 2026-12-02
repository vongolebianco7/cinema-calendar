'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
test('update-movies verifies the exact-source receipt before any external collection',()=>{
 const text=fs.readFileSync('.github/workflows/update-movies.yml','utf8');
 const guard=text.indexOf('verify-production-release.cjs --require');
 assert.ok(guard>0,'receipt guard step is present');
 assert.ok(guard<text.indexOf('python scripts/update_movies.py'),'guard runs before the TMDB collection step');
});
