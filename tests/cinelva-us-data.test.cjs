'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { rowsOf, availability } = require('../scripts/build-us-data.cjs');
const listings = { movies: [{ id: 1, title: 'New', poster: '/n.jpg', cinema: '2027-01-08', votes: 1 }, { id: 2, title: 'Old', poster: '/o.jpg', cinema: '2026-12-04', digital: '2026-12-20', service: 'HBO Max' }, { id: 3, title: 'Online', poster: '/d.jpg', digital: '2026-12-10' }] };

test('US rows have the shape of the Japanese calendar; an old film back in cinemas is a revival', () => {
  const rows = rowsOf(listings, m => m.title, m => (m.id === 2 ? 2006 : 2026));
  assert.deepEqual(rows.map(r => [r.id, r.event, r.service, r.date]), [[2, 'theatrical', 'リバイバル上映', '2026-12-04'], [3, 'streaming', 'Digital release', '2026-12-10'], [2, 'streaming', 'HBO Max', '2026-12-20'], [1, 'theatrical', '劇場公開', '2027-01-08']]);
  for (const r of rows) assert.match(r.tmdb, /^https:\/\/www\.themoviedb\.org\/movie\/\d+$/);
});
test('services are read back from the short rows, without a Japanese date', () => {
  const watch = { generated_at: 'x', source: 's', kinds: ['flatrate', 'free', 'ads', 'rent', 'buy'], names: ['Hulu', 'Amazon Video'], movies: { 9: ['2027-01-01T05', [0], 0, 0, [1]], 10: ['2027-01-01T05'] } };
  const { movies } = availability(watch, { 9: { title: '映画', votes: 5, jp_release_date: '2020-01-01' } }, listings, m => m.title);
  assert.deepEqual(movies[9].flatrate, ['Hulu']); assert.deepEqual(movies[9].rent, ['Amazon Video']); assert.equal(movies[9].jp_release_date, undefined); assert.equal(movies[10], undefined);
});
test('a hit brought back months after it opened is a revival; a film going wide after a limited start is not', () => {
  const at = first => rowsOf({ movies: [{ id: 4, title: 'Hit', poster: '/h.jpg', cinema: '2026-12-04', first }] }, m => m.title, () => 2026)[0].service;
  assert.equal(at('2026-07-31'), 'リバイバル上映'); assert.equal(at('2026-11-20'), '劇場公開'); assert.equal(at('2026-12-04'), '劇場公開');
});
test('the English titles of films on the US calendar load first', () => {
  const fs = require('node:fs'), path = require('node:path'), dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'cinelva-us-'));
  const put = (f, names) => fs.writeFileSync(path.join(dir, f), JSON.stringify({ names })), get = f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).names;
  put('names.json', { 'あ': 'A' }); put('names-more.json', { 'ホリデイ': 'The Holiday', 'い': 'B' });
  require('../scripts/build-us-data.cjs').titlesFirst(dir, ['ホリデイ', 'The Parade']);
  assert.deepEqual([get('names.json'), get('names-more.json')], [{ 'あ': 'A', 'ホリデイ': 'The Holiday' }, { 'い': 'B' }]);
  fs.rmSync(dir, { recursive: true });
});
