'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs');
const root = path.join(__dirname, '..'), { create } = require('../js/cinelva-en.js');
const { stalePatches, dictionary, pageFiles, renderPage } = require('../scripts/build-en-pages.cjs');
const dict = dictionary(root), en = create(dict);

test('every phrase written in a page has English; add missing ones to i18n/en-pages.json', () => {
  const missing = [];
  for (const file of pageFiles(root)) {
    const html = renderPage(file, fs.readFileSync(path.join(root, file), 'utf8'), en.translate, new Set()).replace(/<(script|style)\b[\s\S]*?<\/\1>|<!--[\s\S]*?-->/g, '').replace(/\s(?:value|data-[\w-]+)="[^"]*"/g, '');
    for (const m of html.matchAll(/[^<>"]*[ぁ-んァ-ヶ一-龥][^<>"]*/g)) missing.push(`${file}: ${m[0].trim()}`);
  }
  assert.deepEqual(missing, []);
});
test('the small code changes for English still fit the scripts; update PATCHES in scripts/build-en-pages.cjs', () => {
  assert.deepEqual(stalePatches(root), []);
});
test('no phrase is listed twice and every value is used', () => {
  const seen = new Set();
  for (const [ja, text] of dict) {
    const n = (ja.match(/¤/g) || []).length; if (seen.has(ja)) continue; seen.add(ja);
    for (const [, i] of text.matchAll(/\$(\d)/g)) if (n) assert.ok(Number(i) <= n, ja);
    assert.ok(!/[ぁ-んァ-ヶ]/.test(text), ja);
  }
});
test('values, dates and lists read naturally', () => {
  for (const [ja, want] of [['3本', '3 movies'], ['1本', '1 movie'], ['2026年12月', 'December 2026'], ['2026年12月24日', 'Dec 24, 2026'], ['ドラマ・スリラー', 'Drama, Thriller'], ['上映時間：120分', 'Runtime: 120 min'], ['「知らない題名」を検索中…', 'Searching for “知らない題名”…']]) assert.equal(en.translate(ja), want, ja);
});
test('unknown Japanese stays as it is, and names match across widths', () => {
  const e = create(dict); assert.equal(e.translate('存在しない映画の題名'), '存在しない映画の題名'); assert.equal(e.translate('日本語'), '日本語');
  e.learn('ナンバー２ ザ・ムービー', 'Number Two'); assert.equal(e.translate('ナンバー2 ザ･ムービー'), 'Number Two');
});

test('English wording never shows the value marker', () => {
  assert.deepEqual(JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '../i18n/en-pages.json'), 'utf8')).filter(x => x[1].includes('¤')), []);
});
