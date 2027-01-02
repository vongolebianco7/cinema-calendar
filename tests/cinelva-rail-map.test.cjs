'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), read = name => JSON.parse(fs.readFileSync(path.join(root, `assets/map/${name}.json`), 'utf8'));
const lines = read('rail-lines'), rail = read('rail-stops'), api = require('../js/cinelva-movie-map.js');

test('the railways of Japan lie in Japan and keep their credit', () => {
  for (const d of [lines, rail]) assert.match(d.source, /国土数値情報.*国土交通省.*CC BY 4\.0/);
  for (const kind of ['fast', 'jr', 'other']) {
    const rows = lines.features.find(f => f.properties.kind === kind).geometry.coordinates;
    assert.ok(rows.length > 10, kind);
    for (const [x, y] of rows.flat()) assert.ok(x > 122.5 && x < 146 && y > 24 && y < 45.6, `${kind} ${x} ${y}`);
  }
  const dots = lines.features.filter(f => f.properties.rank).reduce((n, f) => n + f.geometry.coordinates.length, 0);
  assert.equal(dots, rail.stops.length);
});

test('only places that can be on the screen are worked out close up, and none of those is missed', () => {
  for (const zoom of [1.5, 3, 5, 7.6, 9, 12.3]) for (const lat of [0, 35.7, 60]) {
    const w = 390, h = 760, eye = api.camera(139.7, lat, zoom, h), g = api.globe(zoom, lat, h), seen = api.within(g, h, Math.hypot(w / 2, h / 2)), rim = Math.cos(g.reach * 0.985 * Math.PI / 180), wide = Math.min(60, 800 / 2 ** zoom);
    let inside = 0;
    for (let a = -40; a <= 40; a++) for (let b = -40; b <= 40; b++) {
      const v = api.arrow(Math.max(-89, Math.min(89, lat + a / 40 * wide)), 139.7 + b / 40 * wide), face = eye.facing(v), [x, y] = eye.project(v, face);
      if (face < rim || Math.abs(x) > w / 2 || Math.abs(y) > h / 2) continue;
      inside++; assert.ok(face >= seen, `zoom ${zoom} lat ${lat}`);
    }
    assert.ok(inside > 10);
  }
});

test('stations come most important first, with the large ones at the front', () => {
  const ranks = rail.stops.map(s => s[3]), at = name => rail.stops.find(s => s[0] === name);
  assert.ok(rail.stops.length > 8500);
  assert.deepEqual(ranks, [...ranks].sort((a, b) => b - a));
  for (const name of ['新宿', '渋谷', '池袋', '東京', '横浜', '大阪', '難波', '名古屋', '京都', '札幌', '博多']) assert.ok(at(name)[3] >= 6, name);
  assert.ok(Math.abs(at('渋谷')[1] - 35.659) < 0.003 && Math.abs(at('渋谷')[2] - 139.702) < 0.003);
});

test('stations belong to the theater layer, and both pages credit their source', () => {
  const js = fs.readFileSync(path.join(root, 'js/cinelva-movie-map.js'), 'utf8');
  assert.match(js, /want = onCinemas\(\) && map\.getZoom\(\) > RAIL [^;]*inJapan/);
  for (const page of ['movie-map.html', 'credits.html']) assert.match(fs.readFileSync(path.join(root, page), 'utf8'), /国土数値情報/);
});
