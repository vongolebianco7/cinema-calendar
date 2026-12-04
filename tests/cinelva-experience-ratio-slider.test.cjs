'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const html = fs.readFileSync(path.join(__dirname, '..', 'experience.html'), 'utf8');

test('比較タブのバーで8つの上映方式を切り替えられる', () => {
  assert.match(html, /id="ratioSliderInput"[^>]*min="0"[^>]*max="7"/);
  for (const v of ['0', '1', '2', '3', '4', '5', '6', '7']) assert.match(html, new RegExp(`data-v="${v}"`));
  for (const name of ['通常上映', 'Dolby Cinema', 'IMAXデジタル', 'IMAXレーザー', 'IMAXレーザー/GT', '4DX', 'MX4D', 'ScreenX']) assert.ok(html.includes(`['${name}',`));
});

test('バー表示と並べて見る表示を切り替えられ、どちらも比較タブ内にある', () => {
  const start = html.indexOf('id="aspect"');
  const slider = html.indexOf('id="ratioSlider"');
  const cards = html.indexOf('class="fmtList" id="fmtList" hidden');
  assert.ok(start > 0 && slider > start && cards > slider);
  assert.match(html, /data-mode="bar"/);
  assert.match(html, /data-mode="list"/);
});

test('隠れる高さは1.43を基準に計算し、追加の外部通信を持たない', () => {
  assert.ok(html.includes('(1-1.43/r)/2*100'));
  const block = html.slice(html.indexOf('id="ratioSlider"'), html.indexOf('class="fgHowTo"'));
  assert.ok(!/https?:\/\//.test(block));
});
