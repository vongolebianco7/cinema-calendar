'use strict';
// Review → save → image → design, at iPhone width, with posters served locally.
const assert = require('node:assert'), http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..'), shots = process.env.SHOTS;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml' };
const poster = '<svg xmlns="http://www.w3.org/2000/svg" width="780" height="1170"><rect width="780" height="1170" fill="#c9622f"/><circle cx="480" cy="380" r="150" fill="#fbe3bd"/><rect y="760" width="780" height="410" fill="#6d2a22"/></svg>';
(async () => {
  const server = http.createServer((req, res) => {
    let file = path.join(root, decodeURIComponent(req.url.split('?')[0])); if (file.endsWith('/')) file += 'index.html';
    fs.readFile(file, (error, body) => { if (error) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' }); res.end(body); });
  }).listen(0);
  const base = `http://localhost:${server.address().port}`;
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {});
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } }), errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.route(/^https?:\/\/(?!localhost)/, route => /image\.tmdb\.org/.test(route.request().url()) ? route.fulfill({ contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' }, body: poster }) : route.abort());
    const shot = async name => { if (shots) { await page.waitForTimeout(300); await page.screenshot({ path: path.join(shots, name + '.png') }); } };
    const inCard = code => page.evaluate(`(()=>{const ui=document.getElementById('cinelva-review-card').shadowRoot,$=i=>ui.getElementById(i);return ${code}})()`);
    const ready = () => page.waitForFunction(() => { const ui = document.getElementById('cinelva-review-card')?.shadowRoot; return ui && !ui.getElementById('share').disabled && ui.querySelector('#s1 img')?.naturalWidth === 1080; }, null, { timeout: 20000 });
    const openFirst = async () => { await page.locator('.cinelva-rate-button').first().click(); await page.waitForSelector('.cinelva-rate-dialog[open]'); };
    const score = value => page.$eval('#cinelvaRateScore', (e, v) => { e.value = v; e.dispatchEvent(new Event('input')); }, value);
    await page.goto(base + '/rankings.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.cinelva-rate-button', { timeout: 30000 });
    assert.equal(await page.evaluate(() => !!window.CinelvaReviewCard), false, 'the image part must not load with the page');

    await openFirst(); await score('4.6'); await page.selectOption('#cinelvaRatePlace', '映画館'); await page.selectOption('#cinelvaRateVenue', 'IMAX');
    await page.fill('#cinelvaRateComment', '上映が終わっても、しばらく席を立てなかった。音の圧がすごい。低音が来るたびに座席ごと持っていかれるようで、これは家では絶対に味わえないと思う。');
    await page.locator('#cinelvaRateHelp summary').first().click(); await page.click('#cinelvaRateMoods button:nth-child(8)'); await shot('1-review');
    await page.click('#cinelvaRateSave'); await ready();
    assert.equal(await inCard(`$('h').textContent`), '記録しました'); await shot('2-image');
    const stored = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('cinelva-library-records-v2')))[0]);
    assert.deepEqual([stored.rating, stored.viewingVenue, stored.moods], [4.6, 'IMAX', ['音がすごい']]);

    await inCard(`$('edit').click()`); await shot('3-design');
    for (const v of ['words', 'spine', 'short', 'ticket']) { await inCard(`ui.querySelector('[data-g=design] [data-v=${v}]').click()`); await ready(); await shot('4-' + v); }
    await inCard(`ui.querySelector('[data-g=font] [data-v=reggae]').click()`); await ready(); await shot('5-reggae');
    await inCard(`ui.querySelector('[data-g=font] [data-v=gothic]').click()`); await inCard(`ui.querySelector('[data-g=design] [data-v=auto]').click()`); await ready();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await inCard(`$('done').click()`); await inCard(`$('close').click()`);

    // A spoiler review is drawn as a mosaic and still fits one image.
    await openFirst(); assert.equal(await page.isVisible('#cinelvaRateImage'), true); await page.click('#cinelvaRateSpoiler'); await page.click('#cinelvaRateSave'); await ready(); await shot('6-spoiler');
    await inCard(`$('close').click()`);

    // A score alone only offers the image.
    await openFirst(); await page.fill('#cinelvaRateComment', ''); await page.locator('#cinelvaRateHelp summary').first().click(); await page.click('#cinelvaRateMoods button:nth-child(8)'); await page.click('#cinelvaRateSave');
    await page.waitForFunction(() => !document.getElementById('cinelva-review-card').shadowRoot.getElementById('snack').hidden);
    assert.equal(await inCard(`ui.querySelector('dialog').open`), false); await shot('7-snack');
    await inCard(`$('make').click()`); await ready(); await shot('8-short'); await inCard(`$('close').click()`);
    assert.deepEqual(errors, []);
    console.log('review card journey passed');
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exit(1); });
