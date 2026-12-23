const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const source = fs.readFileSync('js/my-cinemap-art.js', 'utf8');
const helper = source.match(/function countUse\(name\)\{[\s\S]*?\n\}\nfunction countExport\(kind\)\{[\s\S]*?\n\}\n/)[0];

function run({ host = 'cinelva.app', dnt = null, gpc = false, kind = 'download', call = 'countExport' } = {}) {
  const calls = [];
  const context = { navigator: { doNotTrack: dnt, globalPrivacyControl: gpc }, location: { hostname: host }, fetch: (url, options) => { calls.push({ url, options }); return Promise.resolve(); } };
  vm.runInNewContext(`${helper}\n${call}(${JSON.stringify(kind)})`, context);
  return calls;
}

test('a successful export sends one credential-less HEAD to a path that serves nothing', () => {
  const [call, ...rest] = run();
  assert.equal(rest.length, 0);
  assert.equal(call.url, '/_m/best10-export-download');
  assert.equal(call.options.method, 'HEAD');
  assert.equal(call.options.credentials, 'omit');
  assert.equal(call.options.body, undefined);
});

test('nothing is sent on previews or with Do Not Track', () => {
  assert.equal(run({ host: 'cinema-calendar.pages.dev' }).length, 0);
  assert.equal(run({ dnt: '1' }).length, 0);
  assert.equal(run({ gpc: true }).length, 0);
});

test('the kind cannot inject anything into the path', () => {
  assert.equal(run({ kind: '../x?y=1' })[0].url, '/_m/best10-export-xy');
});

test('every successful export route is counted', () => {
  for (const call of ["countExport('download')", "countExport(isX?'share-x':isOther?'share-other':'share-ig')", "countExport('share-sheet')"]) {
    assert.ok(source.includes(call), call);
  }
});

test('recording the picks sends only the fact that the button worked, and the privacy page says so', () => {
  const [call] = run({ call: 'countUse', kind: 'record' });
  assert.equal(call.url, '/_m/best10-record');
  assert.equal(call.options.body, undefined);
  const picks = fs.readFileSync('js/best10-record-picks.js', 'utf8');
  assert.match(picks, /if\(saved\)root\.countUse\?\.\('record'\);/);
  assert.match(fs.readFileSync('privacy.html', 'utf8'), /「記録する」ボタンが使われた回数だけを、この同意の設定にかかわらず数えます/);
});
