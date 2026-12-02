'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const html = fs.readFileSync(path.join(__dirname, '..', 'experience.html'), 'utf8');

test('画角タブに画面比スライダーがあり、1.43〜2.39の範囲と3つのプリセットを持つ', () => {
  assert.match(html, /id="ratioSliderInput"[^>]*min="143"[^>]*max="239"/);
  for (const ratio of ['143', '190', '239']) assert.match(html, new RegExp(`data-r="${ratio}"`));
  assert.match(html, /aria-label="画面の縦横比"/);
});

test('スライダーは画角タブ(#aspect)の内側にあり、既存の3比較カードより前にある', () => {
  const start = html.indexOf('id="aspect"');
  const slider = html.indexOf('id="ratioSlider"');
  const cards = html.indexOf('class="ratioCompareExact"');
  assert.ok(start > 0 && slider > start && cards > slider);
});

test('隠れる高さは1.43を基準に(1-1.43/比率)/2で計算され、1.43では0%・2.39では約20%', () => {
  const bar = ratio => (1 - 1.43 / ratio) / 2 * 100;
  assert.equal(bar(1.43), 0);
  assert.ok(Math.abs(bar(2.39) - 20.08) < 0.1);
  assert.ok(html.includes('(1-1.43/r)/2*100'));
});

test('追加の外部通信を持たず、既存の画像変数(--aspect-base)だけを使う', () => {
  const block = html.slice(html.indexOf('id="ratioSlider"'), html.indexOf('class="ratioCompareExact"'));
  assert.ok(!/https?:\/\//.test(block));
  assert.ok(html.includes('background-image:var(--aspect-base,none)'));
});
