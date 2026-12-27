const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const pages = require('../scripts/build-movie-pages.cjs');

const work = { id: '1', title: '<b>作品</b>"&', originalTitle: 'Orig', year: '2026', director: '監督A', cast: ['俳優B'], runtime: 100, genres: [], flatrate: ['U-NEXT'], rent: [], checkedAt: '2026-12-01' };

test('work page escapes data, canonicalises and links to the interactive detail', () => {
  const html = pages.renderPage(work);
  assert.ok(!html.includes('<b>作品'), 'title must be escaped');
  assert.match(html, /<link rel="canonical" href="https:\/\/cinelva\.app\/movie\/1\/">/);
  assert.match(html, /href="\/search\.html\?id=1"/);
  assert.match(html, /見放題：U-NEXT/);
  assert.ok(!html.includes('<img'), 'no picture when the work has no poster');
});

test('work page shows the TMDB poster and nothing from other hosts', () => {
  const html = pages.renderPage({ ...work, poster: '/abc_1.jpg' });
  assert.match(html, /<img src="https:\/\/image\.tmdb\.org\/t\/p\/w342\/abc_1\.jpg" width="342" height="513" alt="&lt;b&gt;/);
  assert.match(html, /not endorsed or certified by TMDB/);
  const { works } = pages.collectWorks(path.join(__dirname, '..'));
  assert.ok(works.filter(w => w.poster).length > works.length * .9, 'nearly every work has its poster');
  assert.ok(works.every(w => !w.poster || /^\/[\w-]+\.\w+$/.test(w.poster)));
});

test('json-ld cannot break out of its script element', () => {
  const html = pages.renderPage({ ...work, title: '</script><script>alert(1)</script>' });
  assert.equal((html.match(/<script/g) || []).length, 1);
});

test('works with only a bare title are not indexed', () => {
  assert.equal(pages.hasSubstance({ cast: [] }), false);
  assert.equal(pages.hasSubstance({ cast: [], director: 'X' }), true);
});

test('sitemap lists static routes and works; robots points at it', () => {
  const xml = pages.renderSitemap([work], '2026-12-01');
  assert.match(xml, /<loc>https:\/\/cinelva\.app\/movie\/1\/<\/loc>/);
  assert.match(xml, /<loc>https:\/\/cinelva\.app\/experience<\/loc>/);
  assert.match(pages.ROBOTS, /Sitemap: https:\/\/cinelva\.app\/sitemap\.xml/);
  assert.ok(!/Disallow: \/data/.test(pages.ROBOTS), 'crawlers must still read the data the pages render from');
});

test('build writes pages for the real catalog without duplicates', () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'movie-pages-'));
  const result = pages.writeMoviePages(path.join(__dirname, '..'), out);
  assert.ok(result.pages > 500, `expected a substantial catalog, got ${result.pages}`);
  const dirs = fs.readdirSync(path.join(out, 'movie'));
  assert.equal(new Set(dirs).size, result.pages);
  assert.ok(fs.existsSync(path.join(out, 'sitemap.xml')) && fs.existsSync(path.join(out, 'robots.txt')));
});
