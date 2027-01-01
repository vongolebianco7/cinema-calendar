'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs');
const root = path.join(__dirname, '..'), { create } = require('../js/cinelva-en.js');
const { stalePatches, writeMapTitles, dictionary, pageFiles, renderPage } = require('../scripts/build-en-pages.cjs');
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

test('the settings map gives each film its own English title and poster, whatever else shares its Japanese title', () => {
  const read = f => JSON.parse(fs.readFileSync(path.join(root, 'data', f), 'utf8')), out = {}, map = read('movie-map.json'), ids = read('movie-map-ids.json');
  const catalog = { 75780: { title: 'Jack Reacher', poster: '/english.jpg' }, 1904: { title: 'Memoirs of a Geisha' } };
  writeMapTitles(root, (file, text) => { out[file] = JSON.parse(text); }, { catalog, best10: {} });
  for (const [id, f] of Object.entries(catalog)) {
    const n = ids.indexOf(Number(id)), town = read(`movie-map-films/${Math.floor(n / map.part)}.json`).films[n % map.part][5][0], row = f.poster ? [f.title, f.poster] : [f.title];
    assert.deepEqual(out[`data/movie-map-en/part-${Math.floor(n / map.part)}.json`][n], row);
    assert.deepEqual(out[`data/movie-map-en/place-${town % 256}.json`][n], row);
    assert.equal(out[`data/movie-map-en/titles-${Math.floor(n / map.titles)}.json`][n % map.titles], f.title);
  }
  assert.equal(Object.keys(out).filter(f => f.includes('titles-')).reduce((sum, f) => sum + out[f].length, 0), map.count);
});

test('our own English names are complete, in English, and give way to official ones', () => {
  const own = JSON.parse(fs.readFileSync(path.join(root, 'i18n/en-names.json'), 'utf8'));
  for (const rows of Object.values(own)) {
    assert.equal(new Set(rows.map(r => r[0])).size, rows.length);
    for (const [ja, text] of rows) { assert.ok(/[ぁ-んァ-ヶ一-龥Ａ-Ｚ]/.test(ja), ja); assert.ok(text && !/[ぁ-んァ-ヶ一-龥]/.test(text), ja); }
  }
});
test('a cinema row shows the prefecture and the city, not a Japanese street address', () => {
  const html = renderPage('theaters.html', fs.readFileSync(path.join(root, 'theaters.html'), 'utf8'), en.translate, new Set());
  const city = new Function('t', html.match(/const city=[\s\S]*?\.join\(' '\)/)[0].replace('const place=(', 'return (') + ')');
  for (const [t, want] of [[{ prefecture: '兵庫県', municipality: '兵庫県伊丹市藤ノ木1-1-1 イオンモール伊丹4F' }, '兵庫県 伊丹市'], [{ municipality: '601-8424 京都市南区西九条川原城町110' }, '京都市'], [{ prefecture: '埼玉県', address: '〒366-0825埼玉県深谷市深谷町9-12' }, '埼玉県 深谷市'],
    [{ prefecture: '東京都', municipality: '新宿区', address: '東京都新宿区新宿3丁目15-15' }, '東京都 新宿区'], [{ prefecture: '新潟県', municipality: '十日町市' }, '新潟県 十日町市'], [{ prefecture: '岩手県', municipality: '一戸町' }, '岩手県 一戸町'], [{ prefecture: '東京都' }, '東京都']]) assert.equal(city(t), want);
});
test('every source named in the format guide is in English', () => {
  const db = JSON.parse(fs.readFileSync(path.join(root, 'data/screening_format_evidence.json'), 'utf8')), model = require('../js/screening-model-v7.js'), left = new Set();
  for (const id of Object.keys(db.films)) for (const t of model.detailSection({ id: Number(id), tmdbId: Number(id), title: 'x', genres: [] }, db).match(/>[^<]+</g) || []) { const s = t.slice(1, -1).replace(/&amp;/g, '&').trim(); if (/[ぁ-んァ-ヶ]/.test(en.translate(s))) left.add(s); }
  assert.deepEqual([...left], []);
});
