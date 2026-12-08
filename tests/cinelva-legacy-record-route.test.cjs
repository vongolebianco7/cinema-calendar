const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

// Cloudflare Pages keeps the query string on these redirects and the browser keeps the #fragment.
// A redirect runs no script, so saved records cannot be touched.
test('retired Ocean URLs are redirected to the record dashboard', () => {
  const rules = fs.readFileSync('_redirects', 'utf8').split('\n');
  for (const source of ['/preview/ocean', '/preview/ocean/*']) {
    assert.ok(rules.includes(`${source} /my-cinelva/ 301`), source);
  }
  assert.equal(fs.existsSync('preview/ocean'), false);
});
