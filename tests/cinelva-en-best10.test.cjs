'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs');
const root = path.join(__dirname, '..');
const { buildSource, buildData, leftovers, JA } = require('../scripts/build-en-best10.cjs');
globalThis.fetch ||= () => Promise.reject(Error('offline'));
require('../js/best10-en.js');
const En = globalThis.CinelvaBest10En;

test('every visible text of My Best 10 has English; update i18n/en-my-best10.cjs when this fails', () => {
  const { untranslated, unused } = buildSource(root);
  assert.deepEqual(untranslated, [], 'Japanese text without a translation');
  assert.deepEqual(unused, [], 'translations whose Japanese source text no longer exists');
});
test('the English page uses root-relative addresses, its own settings and safe list storage', () => {
  const { files } = buildSource(root), page = files['my-best10.html'], all = Object.values(files).join('\n');
  assert.match(page, /<link rel="canonical" href="https:\/\/cinelva\.app\/en\/my-best10">/);
  assert.match(page, /<a class="gLang" href="\/my-best10" hreflang="ja"/);
  assert.doesNotMatch(page, /(?:src|href)="(?:js|assets|data)\//);
  assert.doesNotMatch(all, /['"`(]assets\//);
  assert.doesNotMatch(all, /cinemap-my-list['"],JSON\.stringify\(picks\)\)/);
  assert.doesNotMatch(all, /['"]cinemap-my-saved-list/);
  for (const [, src] of page.matchAll(/<script src="\/en\/([^"?]+)/g)) assert.ok(files[src], src);
  for (const [, src] of page.matchAll(/<(?:script src|link rel="[^"]+" href)="\/((?:js|assets)\/[^"?]+)/g)) assert.ok(fs.existsSync(path.join(root, src)), src);
});
test('scripts used untranslated on the English page hold no Japanese labels', () => {
  const { files } = buildSource(root), { keep } = require('../i18n/en-my-best10.cjs');
  /* Stored record values ("映画館") with errors the page replaces by its own message, and title matching patterns. */
  const data = ['js/cinelva-library-records.js', 'js/cinelva-search-rank.js'];
  for (const [, src] of files['my-best10.html'].matchAll(/<script src="\/(js\/[^"?]+)/g)) if (!data.includes(src)) assert.deepEqual(leftovers(fs.readFileSync(path.join(root, src), 'utf8'), keep), [], src);
});
test('both pages link to each other', () => {
  const ja = fs.readFileSync(path.join(root, 'my-best10.html'), 'utf8');
  assert.match(ja, /<a class="gLang" href="\/en\/my-best10" hreflang="en"/);
  assert.match(ja, /<link rel="alternate" hreflang="en" href="https:\/\/cinelva\.app\/en\/my-best10">/);
});
test('a pick keeps its Japanese record after a visit to the English page', () => {
  const pick = { id: '1233413', tmdbId: '1233413', title: '罪人たち', original_title: 'Sinners', year: '2026', poster: 'https://image.tmdb.org/t/p/w342/a.jpg', director: 'ライアン・クーグラー', posterLang: 'en' };
  const shown = En.toEn(pick);
  assert.equal(shown.title, 'Sinners'); assert.deepEqual(En.toEn(shown), shown); assert.deepEqual(En.toStore(shown), pick);
});
test('a film added in English is stored with its Japanese title', () => {
  const film = [...buildData(root).years.values()].flat().find(f => f.id === '1233413'), stored = En.toStore(film);
  assert.equal(film.title, 'Sinners'); assert.equal(film.year, '2025'); assert.match(stored.title, JA); assert.ok(!('ja' in stored) && !('title_en' in stored));
});
test('films with an English title come first in every year', () => {
  for (const [year, films] of buildData(root).years) { const last = films.findLastIndex(f => f.title_en), first = films.findIndex(f => !f.title_en); assert.ok(first < 0 || last < first, year); }
});
