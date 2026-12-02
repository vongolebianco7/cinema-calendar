'use strict';
const test=require('node:test');const assert=require('node:assert');const fs=require('node:fs');
const js=fs.readFileSync('js/best10-style-dock.js','utf8');
test('template thumbnails are reused across repaints instead of recreated blank',()=>{
 assert.match(js,/const thumbCache=new Map\(\)/);
 assert.match(js,/thumbCache\.get\(btn\.dataset\.theme\)/);
 assert.match(js,/if\(!thumb\)\{thumb=document\.createElement\('canvas'\)/,'thumbnail canvas must only be created on a cache miss');
});
test('thumbnails redraw only when the ranking or non-template settings change',()=>{
 assert.match(js,/function thumbSignature\(\)/);
 assert.match(js,/if\(sig===thumbSig&&!missing\)return/);
 assert.match(js,/thumbSig=sig/);
});
