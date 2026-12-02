const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { isRestricted } = require('../js/cinelva-link-policy.js');

test('links to sites that forbid unauthorized linking are recognized', () => {
  assert.equal(isRestricted('https://www.aeoncinema.com/cinema/'), true);
  assert.equal(isRestricted('https://aeoncinema.com/'), true);
  assert.equal(isRestricted('https://notaeoncinema.com/'), false);
  assert.equal(isRestricted('https://www.tohotheater.jp/'), false);
  assert.equal(isRestricted(''), false);
});

test('every page that shows exhibitor links loads the link policy', () => {
  for (const file of ['index.html', 'theaters.html', 'cinelva/index.html', 'cinelva/theaters.html']) {
    assert.match(fs.readFileSync(file, 'utf8'), /js\/cinelva-link-policy\.js/, file);
  }
  assert.equal(fs.readFileSync('cinelva/js/cinelva-link-policy.js', 'utf8'), fs.readFileSync('js/cinelva-link-policy.js', 'utf8'));
});

test('theater pages credit OpenStreetMap', () => {
  for (const file of ['theaters.html', 'cinelva/theaters.html']) {
    assert.match(fs.readFileSync(file, 'utf8'), /OpenStreetMap contributors/, file);
  }
});

test('every registered source records whether it may be used commercially', () => {
  const registry = JSON.parse(fs.readFileSync('data/source_registry.json', 'utf8'));
  const allowed = Object.keys(registry.commercial_use_values);
  for (const source of registry.sources) {
    assert.ok(allowed.includes(source.commercial_use), source.id);
  }
});
