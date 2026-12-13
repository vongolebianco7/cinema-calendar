'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','search.html'),'utf8');
const m=html.match(/const slowTimer=setTimeout\(\(\)=>\{if\(!apiDone\)showLocal\(\)\},(\d+)\)/);
assert.ok(m,'work detail keeps a slow-API fallback timer');
assert.ok(Number(m[1])>=5000,'the older local copy must not replace the loading state before the API has had time to answer');
console.log('detail no-stale-flash: ok');
