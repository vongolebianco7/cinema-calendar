const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const page = fs.readFileSync('js/cinelva-records-page.js', 'utf8');

test('record cards use one shared missing-poster slot', () => {
  assert.match(page, /<span data-poster-fallback /);
  assert.match(page, /posterHTML\(movie,'ポスター未確認'\)/);
});
