'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const mood=require('../js/cinelva-theme-mood.js');
const html=fs.readFileSync(path.join(__dirname,'..','discover.html'),'utf8');
const keys=[...html.matchAll(/class="preset(?: active)?" data-p="([A-Za-z0-9_-]+)"/g)].map(m=>m[1]);
assert.ok(keys.length>=24,'theme buttons found');
for(const k of keys){const m=mood.MOODS[k];assert.ok(m&&/^#[0-9a-f]{6}$/i.test(m[0])&&/^#[0-9a-f]{6}$/i.test(m[1]),'every theme has its own mood: '+k)}
assert.equal(new Set(keys.map(k=>mood.MOODS[k][0])).size,keys.length,'no two themes share the same main colour');
assert.ok(html.includes('js/cinelva-theme-mood.js'),'discover loads the mood script');
assert.ok(!/(width|height|padding|margin|top|left|font-size)\s*:/.test(mood.CSS),'mood only changes colours, so the page cannot shift when the theme changes');
console.log('theme mood: ok ('+keys.length+' themes)');
