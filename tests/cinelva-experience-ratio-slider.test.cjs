'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const html = fs.readFileSync(path.join(__dirname, '..', 'experience.html'), 'utf8');

test('8つの上映方式をボタンで切り替えられる', () => {
  for (const v of ['0', '1', '2', '3', '4', '5', '6', '7']) assert.match(html, new RegExp(`data-v="${v}"`));
  for (const name of ['通常上映', 'Dolby Cinema', 'IMAX(デジタル)', 'IMAXレーザー', 'IMAXレーザー/GT', '4DX', 'MX4D', 'ScreenX']) assert.ok(html.includes(`['${name}',`));
});

test('切り替えはボタンのみで、IMAXの3方式は横一列に並ぶ', () => {
  assert.ok(html.indexOf('id="ratioSlider"') > html.indexOf('id="aspect"'));
  assert.ok(!/type="range"|fmtModes|id="fmtList"|imaxWipe/.test(html));
  const css = fs.readFileSync(path.join(__dirname, '..', 'assets', 'format-guide.css'), 'utf8');
  assert.equal(css.split('{').length, css.split('}').length, 'CSS braces are balanced');
  assert.match(css, /\.ratioPresets\{display:grid;grid-template-columns:repeat\(2,/);
});

test('画角は3Dのスクリーンの形で表し、黒帯を使わず、追加の外部通信を持たない', () => {
  assert.ok(!/barTop|ratioFrame/.test(html));
  assert.ok(html.includes('js/cinelva-format-3d.js'));
  const block = html.slice(html.indexOf('id="ratioSlider"'), html.indexOf('class="fgHowTo"'));
  assert.ok(!/https?:\/\//.test(block));
});

test('ULTRA 4DXとScreenX with Dolby Atmosを「組み合わせ」として選べる', () => {
  assert.match(html, /class="ratioCombos"/);
  for (const c of ['ultra4dx', 'sxatmos']) assert.match(html, new RegExp(`data-c="${c}"`));
  assert.ok(html.includes("label:'ULTRA 4DX'") && html.includes("label:'ScreenX with Dolby Atmos'"));
  assert.ok(html.includes('id="fmtComboNote"'));
  assert.doesNotMatch(html, /comboToggle/, 'the special screenings are always in view beside the main formats');
  assert.doesNotMatch(html, /id="ratioCombos"[^>]*hidden/);
  assert.equal((html.match(/class="comboGroup"/g) || []).length, 3);
  assert.ok(!/https?:\/\//.test(html.slice(html.indexOf('class="ratioCombos"'), html.indexOf('class="fgHowTo"'))));
});
