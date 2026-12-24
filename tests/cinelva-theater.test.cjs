'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), test = require('node:test');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const source = read('js/cinelva-theater.js'), html = read('experience.html');

test('劇場の素材とライブラリはすべて自サイトにあり、外部通信をしない', () => {
  assert.doesNotMatch(source, /https?:\/\//);
  for (const f of [...source.match(/'[\w-]+\.(?:webp|jpg)'/g).map(x => x.slice(1, -1)), 'whale0.mp3', 'whale1.mp3', 'whale2.mp3', 'whale3.mp3', 'bubble0.mp3', 'bubble1.mp3']) assert.ok(fs.existsSync(path.join(root, 'assets/theater', f)), f);
  assert.ok(fs.existsSync(path.join(root, source.match(/'\/(js\/vendor\/[^']+)'/)[1])));
  assert.match(read('js/vendor/three-r159.min.js'), /SPDX-License-Identifier: MIT/);
});

test('使えない端末・重い端末・読み込み失敗では、これまでの図に戻る', () => {
  assert.ok(html.indexOf('js/cinelva-format-3d.js') < html.indexOf('js/cinelva-theater.js'), 'the earlier drawing is set up first');
  assert.match(source, /failIfMajorPerformanceCaveat: !forced/);
  assert.match(source, /webglcontextlost[^\n]*giveUp\(\)/);
  assert.match(source, /\.then\(start\)\.catch\(\(\) => giveUp\(\)\)/);
  assert.match(source, /slow \/ n > 48\) \{ giveUp\(true\)/);
  assert.match(source, /function giveUp[\s\S]{0,120}classList\.remove\('theaterOn'\)/);
});

test('ページのすべての方式に劇場の設定があり、音は押したときだけ鳴る', () => {
  const table = source.slice(source.indexOf('const F = ['), source.indexOf('];', source.indexOf('const F = [')));
  const highest = Math.max(...[...html.matchAll(/\bsv:(\d+)/g)].map(m => Number(m[1])));
  assert.equal(table.split('\n').filter(l => /^\s*\{/.test(l)).length, highest + 1);
  assert.equal((source.match(/\baudio\(\)/g) || []).length, 2, 'defined once and called from the sound button only');
  assert.match(source, /snd\.onclick = \(\) => \{ if \(!A\) \{ audio\(\)/);
  const css = read('assets/theater-view.css'); assert.equal(css.split('{').length, css.split('}').length);
});

test('宇宙の場面は選ばれたときだけ読み込み、素材がそろっている', () => {
  const space = read('js/cinelva-theater-space.js');
  assert.doesNotMatch(space, /https?:\/\//);
  assert.doesNotMatch(html, /cinelva-theater-space/, 'never part of the first load');
  assert.match(source, /function toSpace\(\)[\s\S]{0,120}cinelva-theater-space\.js/);
  for (const f of [...space.match(/'space-[\w-]+\.webp'/g).map(x => x.slice(1, -1)), ...[0, 1, 2, 3].flatMap(k => ['pad' + k + '.mp3', 'bell' + k + '.mp3'])]) assert.ok(fs.existsSync(path.join(root, 'assets/theater', f)), f);
});
