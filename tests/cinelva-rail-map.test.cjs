'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), rail = JSON.parse(fs.readFileSync(path.join(root, 'assets/map/rail.json'), 'utf8'));

test('the railways of Japan lie in Japan and keep their credit', () => {
  assert.match(rail.source, /国土数値情報.*国土交通省.*CC BY 4\.0/);
  for (const kind of ['fast', 'jr', 'other']) {
    assert.ok(rail.lines[kind].length > 10, kind);
    for (const row of rail.lines[kind]) {
      assert.equal(row.length % 2, 0);
      let [x, y] = row;
      for (let n = 0; n < row.length; n += 2) {
        if (n) { x += row[n]; y += row[n + 1]; }
        assert.ok(x > 1225000 && x < 1460000 && y > 240000 && y < 456000, `${kind} ${x} ${y}`);
      }
    }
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
  assert.match(js, /want = onCinemas\(\) && map\.getZoom\(\) > RAIL && inJapan/);
  for (const page of ['movie-map.html', 'credits.html']) assert.match(fs.readFileSync(path.join(root, page), 'utf8'), /国土数値情報/);
});
