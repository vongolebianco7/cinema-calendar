'use strict';
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
(async () => {
  const server = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0].split('#')[0])); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream'); r.end(d); } }); });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 900 } });
    const errors = []; page.on('pageerror', e => errors.push(String(e)));
    await page.route('**/*', r => r.request().url().startsWith(`http://127.0.0.1:${port}`) ? r.continue() : r.abort());
    await page.goto(`http://127.0.0.1:${port}/experience.html#visual`);
    await page.waitForSelector('[data-speakers]', { state: 'attached' });
    assert.equal(await page.locator('.spkNote').count(), 0);
    const count = async v => { await page.click(`.ratioPresets button[data-v="${v}"]`); await page.waitForTimeout(400); return Number(await page.$eval("[data-speakers]", e => e.dataset.speakers)); };
    // 通常・4DX・MX4D・ScreenX = 7.1の略図(13点、サラウンドは壁のスピーカー列)、IMAXデジタル = 専用6ch(正面3+画面の上1+うしろの隅2=6点)、IMAXレーザー/GT = 12ch(6+横2+天井4=12点)、Dolby Cinema = Atmos(23点)
    const expected = { 0: 13, 1: 23, 2: 6, 3: 12, 4: 12, 5: 13, 6: 13, 7: 13 };
    for (const [v, n] of Object.entries(expected)) assert.equal(await count(v), n, `speakers for preset ${v}`);
    await page.click('#comboToggle'); await page.click('.ratioCombos button[data-c="ultra4dx"]'); await page.waitForTimeout(400);
    assert.equal(Number(await page.$eval('[data-speakers]', e => e.dataset.speakers)), 13, 'ULTRA 4DX uses the 7.1 sketch');
    for (const c of ['bakuon', 'ultira', 'premium', 'film', 'cheer', 'live']) { await page.click(`.ratioCombos button[data-c="${c}"]`); await page.waitForTimeout(250); assert.equal(Number(await page.$eval('[data-speakers]', e => e.dataset.speakers)), 13, `${c} uses the 7.1 sketch`); }
    assert.deepEqual(errors, []);
    console.log('speaker diagram: counts per format and no schematic note are as expected');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
