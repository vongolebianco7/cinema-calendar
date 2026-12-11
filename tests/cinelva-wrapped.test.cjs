const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const W = require('../js/cinelva-wrapped.js');

const row = (title, extra = {}) => ({ title, watched: true, watchedAt: '2026-03-01', rating: 3, runtime: 100, director: '', genres: [], countries: [], ...extra });

test('counts only the chosen year and ignores unwatched or undated records', () => {
  const s = W.build([row('a'), row('b', { watchedAt: '2025-12-31' }), row('c', { watchedAt: null }), row('d', { watched: false })], 2026);
  assert.equal(s.total, 1);
  assert.deepEqual(W.years([row('a'), row('b', { watchedAt: '2025-01-01' }), row('c', { watchedAt: null })]), ['2026', '2025']);
});

test('total time sums known runtimes and reports how many were unknown', () => {
  const s = W.build([row('a', { runtime: 120 }), row('b', { runtime: 0 }), row('c', { runtime: 90 })], 2026);
  assert.equal(s.minutes, 210);
  assert.equal(s.unknownRuntime, 1);
  assert.equal(W.duration(210), '約4時間');
  assert.match(W.duration(60 * 30), /約30時間（1\.3日分）/);
  assert.equal(W.duration(0), '');
});

test('a director, genre or country needs at least two films to be called the most watched', () => {
  const one = W.build([row('a', { director: 'X' }), row('b', { director: 'Y' })], 2026);
  assert.equal(one.director, null);
  const two = W.build([row('a', { director: 'X' }), row('b', { director: 'X' }), row('c', { director: 'Y' })], 2026);
  assert.deepEqual(two.director, { name: 'X', count: 2 });
});

test('ties go to the better rated, then to the name, so the result is stable', () => {
  const rows = [row('a', { director: 'B', rating: 5 }), row('b', { director: 'B', rating: 5 }), row('c', { director: 'A', rating: 2 }), row('d', { director: 'A', rating: 2 })];
  assert.equal(W.build(rows, 2026).director.name, 'B');
  assert.equal(W.build([...rows].reverse(), 2026).director.name, 'B');
});

test('genre lookup can be supplied by the page', () => {
  const rows = [row('a', { genres: [28] }), row('b', { genres: [28] })];
  const s = W.build(rows, 2026, { genresOf: r => r.genres.map(id => (id === 28 ? 'アクション' : '')) });
  assert.deepEqual(s.genre, { name: 'アクション', count: 2 });
});

test('best and worst need enough rated films and must differ', () => {
  const few = W.build([row('a', { rating: 5 }), row('b', { rating: 1 })], 2026);
  assert.equal(few.best.title, 'a');
  assert.equal(few.worst, null, 'two ratings are too few to name a worst film');
  const enough = W.build([row('a', { rating: 5 }), row('b', { rating: 1 }), row('c', { rating: 3 })], 2026);
  assert.deepEqual([enough.best.title, enough.worst.title], ['a', 'b']);
  const same = W.build([row('a'), row('b'), row('c')], 2026);
  assert.equal(same.worst, null, 'identical ratings have no worst film');
});

test('unrated films are left out of ratings but still counted', () => {
  const s = W.build([row('a', { rating: null }), row('b', { rating: 0 }), row('c', { rating: 4 })], 2026);
  assert.equal(s.total, 3);
  assert.equal(s.average, 4);
  assert.equal(s.best.title, 'c');
});

test('lines omit what cannot be known instead of showing blanks', () => {
  const labels = W.lines(W.build([row('a', { runtime: 0, rating: null })], 2026)).map(l => l.label);
  assert.deepEqual(labels, ['観た映画']);
});

test('the page wires the tab, the view and the scripts together', () => {
  const html = fs.readFileSync('my-cinelva/index.html', 'utf8');
  assert.match(html, /data-tab="wrapped"/);
  assert.match(html, /id="wrappedView"/);
  assert.ok(html.indexOf('cinelva-wrapped.js') < html.indexOf('cinelva-records-page.js'), 'wrapped must load first');
  assert.match(fs.readFileSync('js/cinelva-records-page.js', 'utf8'), /tab === 'wrapped'/);
});
