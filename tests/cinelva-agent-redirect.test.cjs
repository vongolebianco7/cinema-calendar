const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
test('legacy concierge redirects stay within their document roots despite base href', () => {
  for (const file of ['agent.html']) {
    const html = fs.readFileSync(path.join(root, file), 'utf8');
    const target = 'location.replace(new URL("./discover.html?mode=concierge",location.href).href)';
    assert.ok(html.includes(target), file + ' must resolve relative to the document URL');
    assert.doesNotMatch(html, /cinelva-movie-identity\.js/, file + ' redirects before optional movie identity code can start data requests');
    const expected = '/discover.html';
    assert.equal(new URL('./discover.html?mode=concierge', 'https://cinelva.example/' + file).pathname, expected);
  }
});
