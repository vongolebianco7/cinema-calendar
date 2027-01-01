'use strict';
/* Every English page on the built site at 390px: no errors, no missing files, no sideways scroll, English wording,
   working search and quiz input, and records stored exactly as the Japanese pages store them.
   Usage: CINELVA_BUILT=<build output> node tests/cinelva-en-pages-browser.cjs  (TMDB images and the API are stubbed) */
const assert = require('node:assert/strict'), http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const playwright = require('playwright'), engine = process.env.CINELVA_BROWSER === 'webkit' ? playwright.webkit : playwright.chromium;
const root = path.resolve(process.env.CINELVA_BUILT || 'public');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const name = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = [name, name + '.html', path.join(name, 'index.html')].map(f => path.join(root, f)).find(f => f.startsWith(root) && fs.existsSync(f) && fs.statSync(f).isFile());
  if (!file) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }); fs.createReadStream(file).pipe(res);
});
const PAGES = ['', 'discover', 'theaters', 'experience', 'rankings', 'my-cinelva/', 'specials', 'poster-quiz', 'chain-quiz', 'house-diagnosis', 'events', 'revivals', 'search', 'streaming', 'my-cinemap', 'credits', 'privacy', 'terms', 'feedback', 'data-backup', 'agent'];
const JA = '[ぁ-んァ-ヶ一-龥]';
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const origin = 'http://127.0.0.1:' + server.address().port, browser = await engine.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await context.route(/image\.tmdb\.org/, r => r.fulfill({ contentType: 'image/svg+xml', headers: { 'Access-Control-Allow-Origin': '*' }, body: '<svg xmlns="http://www.w3.org/2000/svg" width="342" height="513"><rect width="342" height="513" fill="#567"/></svg>' }));
    const detail = { id: 496243, tmdbId: 496243, title: 'パラサイト 半地下の家族', original_title: '기생충', overview: '全員失業中の一家が、裕福な家庭に入り込んでいく。', director: 'ポン・ジュノ', cast: ['ソン・ガンホ'], genres: ['コメディ', 'スリラー', 'ドラマ'], year: '2019', runtime: 133 };
    await context.route(/workers\.dev/, r => { const u = new URL(r.request().url()); return u.pathname === '/api/movie-detail' ? r.fulfill({ json: { movie: detail }, headers: { 'Access-Control-Allow-Origin': '*' } }) : r.fulfill({ status: 503, json: {}, headers: { 'Access-Control-Allow-Origin': '*' } }); });
    const page = await context.newPage(), errors = [], missing = [];
    // WebKit reports requests cancelled by leaving a page as errors; they are not faults of the page.
    page.on('pageerror', e => { if (!/access control checks|cancelled|Load failed/i.test(e.message)) errors.push(page.url() + ': ' + e.message); });
    page.on('response', r => { if (r.url().startsWith(origin) && r.status() === 404 && !/\/_m\/|\/api\//.test(r.url())) missing.push(r.url()); });
    const open = async p => { await page.goto(origin + '/en/' + p, { waitUntil: 'load' }); await page.evaluate(() => window.CinelvaEn.ready); await page.waitForTimeout(900); };
    for (const p of PAGES) {
      await open(p);
      assert.equal(await page.evaluate(() => document.documentElement.lang), 'en', p);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1, 'sideways scroll on ' + p);
      // Titles, headings and controls. New film and event names may wait for their English, so lists are not checked here.
      const left = await page.evaluate(ja => [document.title, ...[...document.querySelectorAll('h1,main>p,label,.gDrawer a,.gDrawerGroup,[role=tab],nav button')].map(e => e.textContent.trim())].filter(t => new RegExp(ja).test(t)), JA);
      assert.deepEqual(left, [], 'Japanese controls on ' + p);
    }
    // The menu button keeps its place at the right edge on every page, in both languages, with or without a search box.
    for (const width of [320, 390, 1200]) {
      await page.setViewportSize({ width, height: 844 }); const gaps = {};
      for (const p of ['/', '/rankings', '/my-best10', '/en/', '/en/rankings', '/en/my-best10']) {
        await page.goto(origin + p, { waitUntil: 'load' }); await page.locator('.gLang').waitFor();
        gaps[p] = await page.evaluate(() => Math.round(document.documentElement.clientWidth - document.querySelector('.gMenuLines').getBoundingClientRect().right));
      }
      assert.equal(new Set(Object.values(gaps)).size, 1, `menu position at ${width}px: ` + JSON.stringify(gaps));
    }
    // The search box shows its whole hint, with the button in line, on usual iPhone widths.
    for (const width of [375, 390]) for (const p of ['/', '/my-best10', '/feedback', '/en/', '/en/feedback']) {
      await page.setViewportSize({ width, height: 844 }); await page.goto(origin + p, { waitUntil: 'load' }); await page.locator('.gLang').waitFor();
      const box = await page.evaluate(() => {
        const input = document.querySelector('.gSearch'), form = document.querySelector('.gSearchForm').getBoundingClientRect(), button = document.querySelector('.gSearchBtn').getBoundingClientRect(), style = getComputedStyle(input), ink = document.createElement('canvas').getContext('2d');
        ink.font = `${style.fontWeight} ${getComputedStyle(input, '::placeholder').fontSize} ${style.fontFamily}`;
        return { spare: input.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - ink.measureText(input.placeholder).width, height: Math.round(form.height), tilt: Math.abs((button.top + button.bottom - form.top - form.bottom) / 2) };
      });
      assert.ok(box.spare >= 0 && box.height === 44 && box.tilt < 1, `search box on ${p} at ${width}px: ` + JSON.stringify(box));
    }
    await page.setViewportSize({ width: 390, height: 844 });

    // The settings map: English titles from the first moment, each film its own, and no streaming services of Japan.
    await page.goto(origin + '/en/movie-map?place=Kyoto', { waitUntil: 'load' }); await page.locator('.mapFilm h3').first().waitFor({ timeout: 60000 });
    const films = await page.locator('.mapFilm h3').allInnerTexts(); assert.ok(films.includes('Memoirs of a Geisha') && films.includes('Bullet Train'), films.join(', '));
    await page.locator('.mapFilm .cinelva-rate-button').first().waitFor(); assert.equal(await page.locator('.mapFilm .svcTag').count(), 0);

    await open('rankings?sort=x#top');
    const toggle = page.locator('.gLang'); if (await toggle.count()) { assert.equal(await toggle.getAttribute('aria-label'), 'Japanese version'); await toggle.click(); await page.waitForURL(u => u.pathname.startsWith('/rankings')); assert.equal(new URL(page.url()).search, '?sort=x'); assert.equal(await page.locator('.gLang').getAttribute('aria-label'), 'English version'); await page.locator('.gLang').click(); await page.waitForURL(u => u.pathname.startsWith('/en/rankings')); }

    // A rating given on an English page is stored with the Japanese title and genre the other pages expect.
    await open('rankings'); await page.locator('.cinelva-rate-button').first().click(); await page.locator('#cinelvaRateTitle').waitFor();
    assert.doesNotMatch(await page.locator('#cinelvaRateTitle').innerText(), new RegExp(JA));
    const saved = await page.evaluate(() => { const m = { id: '496243', tmdbId: '496243', title: 'パラサイト 半地下の家族', year: '2019', genres: ['スリラー'], viewingMethod: '映画館' }; window.CinelvaLibraryRecords.save(m, 4.5, '2026-05-10'); return JSON.parse(localStorage.getItem('cinelva-library-records-v2'))['496243']; });
    assert.equal(saved.title, 'パラサイト 半地下の家族'); assert.equal(saved.viewingMethod, '映画館');
    await open('my-cinelva/#records'); await page.evaluate(() => { const b = [...document.querySelectorAll('[role=tab],button')].find(x => /Movies watched/.test(x.textContent)); b && b.click(); });
    await page.locator('#recordSearch').fill('parasite'); await page.waitForTimeout(400);
    assert.match(await page.locator('#recordList').innerText(), /Parasite/, 'records are found by their English title');

    await open('poster-quiz'); const box = page.locator('input[type=text],input[type=search]:not(.gSearch)').locator('visible=true').last(); await box.fill('spirited'); await page.waitForTimeout(500);
    assert.match(await page.locator('main').innerText(), /Spirited Away/, 'quiz suggestions accept English');

    await open('search?id=496243'); await page.waitForTimeout(1500); const text = await page.locator('body').innerText();
    assert.match(text, /Parasite/); assert.doesNotMatch(text, /全員失業中|半地下の家族/);
    assert.deepEqual(errors, []); assert.deepEqual([...new Set(missing)], []);

    // Names that fail to download are tried again, and names that never arrive do not hold the page back.
    for (const [kind, end] of [['failed', r => r.fulfill({ status: 503, body: '' })], ['stalled', () => {}]]) {
      const other = await context.newPage(); let calls = 0;
      await other.route(/\/en\/data\/names\.json/, r => (++calls === 1 ? end(r) : r.continue()));
      await other.goto(origin + '/en/rankings', { waitUntil: 'domcontentloaded' });
      await other.locator('.cinelva-rate-button').first().waitFor({ timeout: 15000 });
      if (kind === 'failed') { await other.waitForFunction(() => /The Godfather/.test(document.querySelector('main').innerText) && !/ゴッドファーザー/.test(document.querySelector('main').innerText), null, { timeout: 10000 }); assert.ok(calls > 1, 'names are requested again'); }
      await other.close();
    }
    console.log(`PASS ${PAGES.length} English pages at 390px`);
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; server.close(); });
