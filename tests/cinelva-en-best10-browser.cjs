'use strict';
/* Browser check of /en/my-best10 on the built site at 390px: English only, pick, image, language switch and the shared list.
   Usage: CINELVA_BUILT=<build output> node tests/cinelva-en-best10-browser.cjs  (TMDB images and the API are stubbed) */
const assert = require('node:assert/strict'), http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(process.env.CINELVA_BUILT || 'public'), shots = process.env.CINELVA_SHOTS;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const JA = /[ぁ-んァ-ヶ一-龥]/;
const server = http.createServer((req, res) => {
  const name = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = [name, name + '.html', path.join(name, 'index.html')].map(f => path.join(root, f)).find(f => f.startsWith(root) && fs.existsSync(f) && fs.statSync(f).isFile());
  if (!file) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }); fs.createReadStream(file).pipe(res);
});
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const origin = 'http://127.0.0.1:' + server.address().port, browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
    const errors = [], missing = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => { if (r.url().startsWith(origin) && r.status() === 404) missing.push(r.url()); });
    await page.route(/image\.tmdb\.org/, r => { const h = [...r.request().url()].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7); r.fulfill({ contentType: 'image/svg+xml', headers: { 'Access-Control-Allow-Origin': '*' }, body: `<svg xmlns="http://www.w3.org/2000/svg" width="342" height="513"><rect width="342" height="513" fill="hsl(${h} 35% 38%)"/></svg>` }); });
    await page.route(/cinelva-api/, r => {
      const u = new URL(r.request().url());
      if (u.pathname === '/api/movies') return r.fulfill({ json: { movies: [{ id: 424, tmdbId: 424, title: 'シンドラーのリスト', original_title: "Schindler's List", year: '1993', poster: 'https://image.tmdb.org/t/p/w342/a.jpg' }] }, headers: { 'Access-Control-Allow-Origin': '*' } });
      return r.fulfill({ status: 404, json: {}, headers: { 'Access-Control-Allow-Origin': '*' } });
    });
    // This is about the languages, not the season: in January the new year's list is too short to fill ten places.
    await page.route(/\/data\/best10-candidates\.json/, async r => { const answer = await r.fetch(), index = await answer.json(); index.default_year = index.years.find(y => y.count >= 100).year; await r.fulfill({ response: answer, json: index }); });
    const open = async url => { await page.goto(origin + url); await page.waitForSelector('.qpGrid .qpItem'); await page.waitForTimeout(1200); };
    const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('cinemap-my-list') || '[]'));
    const shot = async (name, opt = {}) => { if (shots) await page.screenshot({ path: path.join(shots, name + '.png'), ...opt }); };
    /* Every visible word and control label, leaving out film titles, which may still lack an English name. */
    const japanese = () => page.evaluate(re => {
      const bad = [], ja = new RegExp(re), skip = '.qpGrid,.gLang,script,style,#list,#results,.qpSwapList';
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (w.nextNode()) { const n = w.currentNode; if (ja.test(n.data) && !n.parentElement.closest(skip)) bad.push(n.data.trim()); }
      document.querySelectorAll('[aria-label],[placeholder],[alt],[title]').forEach(e => { if (!e.closest(skip)) for (const a of ['aria-label', 'placeholder', 'alt', 'title']) if (ja.test(e.getAttribute(a) || '')) bad.push(a + ': ' + e.getAttribute(a)); });
      return bad;
    }, JA.source);
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

    await open('/my-best10');
    assert.equal(await page.locator('.gLang svg').count(), 1);assert.equal(await page.locator('.gLang').getAttribute('aria-label'), 'English version'); await shot('ja-header');
    assert.ok(await overflow() <= 0, 'Japanese page must not overflow');
    await page.locator('.qpGrid .qpItem').nth(1).tap(); const jaFirst = (await stored())[0]; assert.match(jaFirst.title, JA);

    await page.locator('.gLang').tap(); await page.waitForURL('**/en/my-best10'); await page.waitForSelector('.qpGrid .qpItem'); await page.waitForTimeout(1200);
    assert.equal(await page.evaluate(() => picks.length), 1, 'the picked list is shared');
    assert.ok(!JA.test(await page.evaluate(() => picks[0].title)), 'the shared pick is shown in English');
    await shot('en-top');
    for (let i = 1; i < 9; i++) await page.locator('.qpGrid .qpItem:not(.on)').nth(i).tap();
    await page.locator('.best10Find summary').tap(); await page.locator('#q').fill("schindler's"); await page.locator('#results .result').first().waitFor();
    assert.match(await page.locator('#results .result').first().innerText(), /Schindler's List/); await shot('en-search'); await page.locator('#results .result').first().tap();
    await page.waitForTimeout(1500);
    assert.equal(await page.evaluate(() => picks.length), 10);
    assert.equal(await page.evaluate(() => picks[9].title), "Schindler's List");
    const list = await stored(); assert.deepEqual(list[0], jaFirst, 'a pick made on the Japanese page is stored unchanged'); assert.equal(list[9].title, 'シンドラーのリスト'); assert.ok(list.every(m => !m.ja && !m.title_en));
    for (const tab of ['layout', 'template', 'display', 'font']) { await page.locator(`.sdTab[data-tab="${tab}"]`).tap(); await page.waitForTimeout(500); assert.deepEqual(await japanese(), [], tab); await page.locator('.styleDock').scrollIntoViewIfNeeded(); await shot('en-tab-' + tab); }
    await page.locator('.sdTab[data-tab="layout"]').tap();
    for (const layout of ['mosaic', 'single']) { await page.evaluate(v => { const s = document.getElementById('layout'); s.value = v; s.dispatchEvent(new Event('change')); render(); }, layout); await page.waitForTimeout(900); if (shots) fs.writeFileSync(path.join(shots, `en-image-${layout}.png`), Buffer.from((await page.evaluate(() => document.getElementById('artCanvas').toDataURL('image/png'))).split(',')[1], 'base64')); }
    assert.match(await page.evaluate(() => best10ShortShareText()), /^My Best 10 Movies of 20\d\d\n#MyBest10 #Cinelva$/); assert.ok(!JA.test(await page.locator('#artCanvas').getAttribute('aria-label')));
    await shot('en-full', { fullPage: true });
    await page.locator('.qpGrid .qpItem:not(.on)').first().tap(); await page.locator('#qpSwap').waitFor(); assert.deepEqual(await japanese(), [], 'swap'); await shot('en-swap'); await page.locator('.qpSwapCancel').tap();
    await page.locator('#gMenuBtn').tap(); await page.waitForTimeout(500); assert.deepEqual(await japanese(), [], 'menu'); await shot('en-menu'); await page.locator('#gDrawerClose').tap(); await page.waitForTimeout(400);
    assert.ok(await overflow() <= 0, 'English page must not overflow');

    await page.locator('.gLang').tap(); await page.waitForURL('**/my-best10'); await page.waitForSelector('.qpGrid .qpItem'); await page.waitForTimeout(800);
    assert.equal(await page.evaluate(() => picks.length), 10); assert.equal(await page.evaluate(() => picks[0].title), jaFirst.title); assert.equal(await page.evaluate(() => picks[9].title), 'シンドラーのリスト');
    assert.equal(await page.locator('#artworkPosterLang').inputValue(), 'japanese', 'English poster setting stays on the English page');
    await page.locator('#gMenuBtn').tap(); await page.waitForTimeout(400); await page.locator('#gDrawerClose').tap();
    assert.deepEqual(errors, []); assert.deepEqual(missing.filter(u => !/_m\//.test(u)), []);
    console.log('PASS /en/my-best10 at 390px');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; server.close(); });
