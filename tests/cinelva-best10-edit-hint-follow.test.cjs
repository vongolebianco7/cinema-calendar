'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const js=fs.readFileSync(path.join(__dirname,'..','js','best10-edit-hint.js'),'utf8');
assert.ok(/requestAnimationFrame\(tick\)/.test(js)&&/'change'/.test(js),'frames re-check every frame after a control is used, not only on the 400 ms poll');
assert.ok(js.includes('cvHeadFrame')&&js.includes('artworkHeaderBottom'),'the editable heading area gets a dashed frame too');
assert.ok(/cvEditBlink 4\.8s ease-in-out infinite/.test(js),'the blink is slow and fades in and out');
console.log('best10 edit hint follow: ok');
