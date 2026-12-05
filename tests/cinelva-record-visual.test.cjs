const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('js/cinelva-records-page.js', 'utf8');
const helpers = source.slice(source.indexOf('  const isCinemaView ='), source.indexOf('  function renderList()'));
const api = vm.runInNewContext(helpers + '\n({ highlightData, timelineHTML });', {
  dateOf: item => item.watchedAt || '',
  ratingValues: items => items.map(item => item.rating).filter(value => typeof value === 'number'),
  card: item => `<article class="cinelva-unified-record-card">${item.title}</article>`,
});
const films = [
  { title: 'A', watchedAt: '2026-12-02', rating: 4.5, viewingMethod: '映画館' },
  { title: 'B', watchedAt: '2026-12-01', rating: 3.5, viewingMethod: '配信' },
  { title: 'C', watchedAt: '2025-03-01', rating: 5 },
  { title: 'D' },
];

test('summary card counts the current year, cinema visits, average and best film', () => {
  const data = api.highlightData(films, 'all', '2026');
  assert.equal(data.year, '2026');
  assert.equal(data.count, 2);
  assert.equal(data.cinema, 1);
  assert.equal(data.average, '4.0');
  assert.equal(data.best.title, 'A');
  assert.equal(data.months[11], 2);
});

test('summary card follows the chosen year and falls back to the latest recorded year', () => {
  assert.equal(api.highlightData(films, '2025', '2026').best.title, 'C');
  assert.equal(api.highlightData(films, 'all', '2027').year, '2026');
  assert.equal(api.highlightData([{ title: 'D' }], 'all', '2026'), null);
});

test('timeline groups by month, marks one monthly best and keeps undated records', () => {
  const html = api.timelineHTML(films);
  assert.match(html, /2026年12月<\/span><small>2本 ・ 平均★4\.0/);
  assert.match(html, /is-month-best">A</);
  assert.equal((html.match(/is-month-best/g) || []).length, 1);
  assert.match(html, /鑑賞日未登録<\/span><small>1本<\/small><\/h3><article class="cinelva-unified-record-card">D/);
});
