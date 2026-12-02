'use strict';
// 上映方式ガイドの追加タブ（料金・座席）のロジック。
const assert = require('node:assert/strict');
const test = require('node:test');
const G = require('../js/cinelva-format-guide.js');

test('料金: 割引料金にも追加料金を足した幅を出す', () => {
  assert.deepEqual(G.priceRange('service', 'imax'), { min: 1800, max: 2200 });
  assert.deepEqual(G.priceRange('general', '4dx'), { min: 3000, max: 3400 });
  for (const s of G.SURCHARGES) assert.ok(s.min > 0 && s.max >= s.min, s.name);
});

test('座席: 5方式の座席ガイドがある', () => {
  assert.deepEqual(G.SEATS.map(s => s.key).sort(), ['dolby_cinema', 'imax', 'motion', 'screenx', 'standard']);
  for (const s of G.SEATS) assert.ok(s.rows[0] < s.rows[1] && s.cols[0] < s.cols[1]);
});
