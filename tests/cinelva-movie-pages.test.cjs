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

require('node:test')('foreign posters and names become readable, and a doubtful credit keeps its original spelling', () => {
  const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pages-')), write = (name, data) => fs.writeFileSync(path.join(root, 'data', name), JSON.stringify(data));
  fs.mkdirSync(path.join(root, 'data'));
  const image = file => `https://image.tmdb.org/t/p/w500${file}`, ko = '/koreanposterabcdefghijk.jpg', ja = '/japaneseposterabcdefghi.jpg';
  write('movies.json', { movies: [
    { id: 1, title: '作品', poster: image(ko), director: '김태용', cast: ['チェ・ウシク', '김소혜'] },
    { id: 2, title: '別の作品', director: 'Martin, Gudjencio', cast: ['성훈', '선우'] },
  ] });
  write('director_name_readings.json', { directors: { 9: { original_name: '김태용', nameJa: 'キム・テヨン' } } });
  write('en-catalog.json', { films: { 1: { cast: [[1, 'Choi Woo-shik'], [2, 'Kim So-hye']] }, 2: { cast: [[3, 'Yang Jung-won'], [4, 'Jake Sim']] } } });
  write('poster-swaps.json', { films: { 1: { [ko]: ja } } });
  const { works } = require('../scripts/build-movie-pages.cjs').collectWorks(root);
  assert.deepEqual([works[0].poster, works[0].director, works[0].cast], [ja, 'キム・テヨン', ['チェ・ウシク', 'Kim So-hye']]);
  assert.deepEqual([works[1].director, works[1].cast], ['Martin, Gudjencio', ['성훈', '선우']]);
  fs.rmSync(root, { recursive: true });
});

test('works in cinemas state the release date, the verdict and where the format is installed', () => {
  const { works } = pages.collectWorks(path.join(__dirname, '..'));
  const judged = works.filter(w => w.formats?.length);
  assert.ok(judged.length > 0 && judged.every(w => w.nowPlaying));
  for (const w of judged) {
    const html = pages.renderPage(w);
    assert.equal((html.match(/>おすすめ</g) || []).length, 1, w.title);
    assert.ok(!/href="experience\.html/.test(html), 'links must work below /movie/<id>/');
    assert.match(html, /公式サイトで確認してください/);
  }
});

test('cinema links are never AEON addresses and only a cinema with its own page promises showtimes', () => {
  const all = Object.values(pages.theatersByFormat(path.join(__dirname, '..'))).flat();
  assert.ok(all.length > 50);
  assert.ok(all.every(t => !/aeoncinema\.com/.test(t.url)) && all.every(t => t.prefecture));
  const html = pages.renderPage({ ...work, current: true, nowPlaying: true, pick: 'IMAX', formats: [{ key: 'imax', label: 'IMAX', theaters: [{ name: 'A', prefecture: '東京都', url: 'https://a.example/', exact: false }] }] });
  assert.doesNotMatch(html, /上映時間を公式で見る/); assert.match(html, /系列の公式サイトへ/);
});

test('works arriving this month name the service and date, and related links point at real pages', () => {
  const { works } = pages.collectWorks(path.join(__dirname, '..')), ids = new Set(works.filter(pages.hasSubstance).map(w => w.id));
  const current = works.filter(w => w.current);
  for (const w of current) for (const [, list] of w.related) for (const other of list) assert.ok(other.id !== w.id);
  for (const w of current.filter(pages.hasSubstance)) for (const [, list] of w.related) for (const other of list) assert.ok(ids.has(other.id), `${w.title} -> ${other.title}`);
  const html = pages.renderPage({ ...work, current: true, arrivals: [{ service: 'Netflix', date: '2027-01-05', source: 'https://example.com/' }] });
  assert.match(html, /<title>[^<]*どこで見れる？Netflix・U-NEXTで配信/); assert.match(html, /2027年1月5日から/);
});

test('the year is when the film came out, not when it reached a streaming service', () => {
  const { works } = pages.collectWorks(path.join(__dirname, '..')), yearOf = id => works.find(w => w.id === id)?.year;
  assert.equal(yearOf('155') ?? '2008', '2008'); assert.equal(yearOf('49026') ?? '2012', '2012');
  assert.ok(works.filter(w => w.arrivals?.length && Number(w.year) >= 2026).length < 20);
});

test('films in cinemas link to showtimes elsewhere and the link table holds numbers only', () => {
  const root = path.join(__dirname, '..'), table = JSON.parse(fs.readFileSync(path.join(root, 'data/showtime-links.json'), 'utf8'));
  assert.ok(Object.entries(table.films).every(([id, n]) => /^\d+$/.test(id) && Number.isSafeInteger(n)));
  assert.equal(new Set(Object.values(table.films)).size, Object.keys(table.films).length, 'one film per number');
  const { works } = pages.collectWorks(root), playing = works.filter(w => w.nowPlaying);
  assert.ok(playing.length && playing.every(w => /^https:\/\/(eigaland\.com\/movie\/\d+\/booking|filmarks\.com\/search\/movies\?q=.+)$/.test(w.showtimes.url)));
  assert.match(pages.renderPage(playing[0]), /target="_blank" rel="noopener noreferrer"><svg[^>]*aria-hidden="true".*?<span>[^<]+（(映画ランド|Filmarks)）</);
  assert.doesNotMatch(pages.renderPage(work), /映画ランド|Filmarks/);
});
