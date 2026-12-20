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
    await page.waitForSelector('#ratioSlider');
    const visibleLinks = () => page.$$eval('#fmtLinks a', a => a.filter(x => !x.hidden).map(x => x.dataset.fmt));
    await page.click('.ratioCombos button[data-c="ultra4dx"]');
    assert.equal(await page.innerText('#ratioSliderName'), 'ULTRA 4DX');
    assert.deepEqual((await visibleLinks()).sort(), ['4DX', 'SCREENX']);
    assert.match(await page.innerText('#fmtSeatPrice'), /1,500円/);
    assert.equal(await page.isHidden('#fmtComboNote'), false);
    await page.click('.ratioCombos button[data-c="sxatmos"]');
    assert.equal(await page.innerText('#ratioSliderName'), 'ScreenX with Dolby Atmos');
    assert.deepEqual(await visibleLinks(), ['SCREENX']);
    assert.equal(await page.getAttribute('.ratioCombos button[data-c="ultra4dx"]', 'aria-pressed'), 'false');
    await page.click('.ratioPresets button[data-v="5"]');
    assert.equal(await page.innerText('#ratioSliderName'), '4DX');
    assert.equal(await page.isHidden('#fmtComboNote'), true);
    assert.equal(await page.$$eval('.ratioCombos button[aria-pressed="true"]', b => b.length), 0);
    assert.deepEqual(errors, []);
    console.log('experience combos: ULTRA 4DX and ScreenX with Dolby Atmos switch label, links, price and clear on a base preset');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
