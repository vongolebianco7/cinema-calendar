'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');

const experience = fs.readFileSync('experience.html', 'utf8');
const tabs = new Set([...experience.matchAll(/data-exp-tab="([a-z]+)"/g)].map(match => match[1]));

for (const dir of ['']) {
  for (const page of ['index.html', 'search.html']) {
    test(`${dir}${page}: 詳細画面の上映方式から比較ページの該当タブへ飛べる`, () => {
      const html = fs.readFileSync(dir + page, 'utf8');
      const map = html.match(/const EXP_TAB=\{([^}]+)\}/);
      assert.ok(map, 'EXP_TAB mapping exists');
      const pairs = [...map[1].matchAll(/(\w+):'([a-z]+)'/g)];
      assert.deepEqual(pairs.map(pair => pair[1]).sort(), ['dolby_cinema', 'imax', 'motion', 'screenx']);
      for (const [, , tab] of pairs) assert.ok(tabs.has(tab) || ['aspect', 'visual', 'special', 'screenx'].includes(tab), `experience.html handles tab ${tab}`);
      assert.match(html, /experience\.html\?tab='\+EXP_TAB\[k\]/);
      assert.match(html, /の違いを見る →/);
      assert.doesNotMatch(map[1], /standard/, 'standard has no dedicated guide tab');
    });
  }
}

test('全ページのナビで上映方式ページは「上映方式ガイド」と表記する', () => {
  const dirs = ['', 'my-cinelva/'];
  let checked = 0;
  for (const dir of dirs) {
    for (const name of fs.readdirSync(dir || '.').filter(file => file.endsWith('.html'))) {
      const html = fs.readFileSync(dir + name, 'utf8');
      for (const link of html.matchAll(/<a [^>]*href="(?:\.\.\/|cinelva\/)?experience\.html"[^>]*>([^<]*)<\/a>/g)) {
        if (link[1] !== '上映方式' && link[1] !== '上映方式ガイド') continue;
        assert.equal(link[1], '上映方式ガイド', `${dir}${name}: nav label`);
        checked++;
      }
    }
  }
  assert.ok(checked >= 18, `checked ${checked} nav links`);
});
