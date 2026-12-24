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
    /* 横5列×縦3段。音響の図はその下 */
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 900 }); await page.waitForTimeout(200);
      const box = await page.evaluate(() => { const b = [...document.querySelectorAll('.f3dTop button')], y = b.map(x => Math.round(x.getBoundingClientRect().top)), k = document.querySelector('.spkWin').getBoundingClientRect(); return { rows: [...new Set(y)].map(t => y.filter(v => v === t).length), order: b.map(x => x.dataset.c || x.dataset.v).join(), below: k.top >= Math.max(...b.map(x => x.getBoundingClientRect().bottom)), groups: document.querySelectorAll('.comboGroup').length, cut: b.filter(x => x.scrollWidth > x.clientWidth + 1).map(x => x.textContent), small: b.filter(x => x.getBoundingClientRect().height < 44).length, wide: document.documentElement.scrollWidth - innerWidth }; });
      assert.deepEqual(box, { rows: [5, 5, 5], order: '0,1,2,3,4,5,6,7,sxatmos,ultra4dx,bakuon,ultira,premium,cheer,live', below: true, groups: 3, cut: [], small: 0, wide: 0 }, `picker at ${width}px`);
    }
    await page.setViewportSize({ width: 390, height: 900 });
    await page.click('.ratioCombos button[data-c="ultra4dx"]');
    assert.equal(await page.innerText('#ratioSliderName'), 'ULTRA 4DX');
    assert.equal(await page.getAttribute('.ratioStage', 'data-v'), '8', 'ULTRA 4DX has its own scene: ScreenX side walls + 4DX seats');
    assert.ok(await page.$eval('.ratioStage', e => e.classList.contains('is4dx')), '4DX effects stay on');
    assert.deepEqual((await visibleLinks()).sort(), ['4DX', 'SCREENX']);
    assert.match(await page.innerText('#fmtSeatPrice'), /1,500円/);
    assert.equal(await page.isHidden('#fmtComboNote'), false);
    await page.click('.ratioCombos button[data-c="sxatmos"]');
    assert.equal(await page.getAttribute('.ratioStage', 'data-v'), '15');
    assert.equal(await page.innerText('#ratioSliderName'), 'ScreenX with Dolby Atmos');
    assert.deepEqual(await visibleLinks(), ['SCREENX']);
    assert.equal(await page.getAttribute('.ratioCombos button[data-c="ultra4dx"]', 'aria-pressed'), 'false');
    await page.click('.ratioPresets button[data-v="5"]');
    assert.equal(await page.innerText('#ratioSliderName'), '4DX');
    assert.equal(await page.isHidden('#fmtComboNote'), true);
    assert.equal(await page.$$eval('.ratioCombos button[aria-pressed="true"]', b => b.length), 0);
    /* 旧「特殊な上映方式」の7枚は、組み合わせのエリアに統合された: 場面番号9〜14で、ULTRA 4DXは上の1つにまとまる */
    assert.equal(await page.locator('.spFmt').count(), 0, 'the old lower special-format block is gone');
    const scenes = { bakuon: ['轟音・爆音上映', '9'], ultira: ['ULTIRA', '10'], premium: ['プレミアシート', '11'], cheer: ['応援上映・絶叫上映', '13'], live: ['ライブビューイング', '14'] };
    for (const [c, [name, v]] of Object.entries(scenes)) {
      await page.click(`.ratioCombos button[data-c="${c}"]`); await page.waitForTimeout(250);
      assert.equal(await page.innerText('#ratioSliderName'), name);
      assert.equal(await page.getAttribute('.ratioStage', 'data-v'), v, `scene for ${c}`);
      assert.equal(await page.isHidden('#fmtComboNote'), false);
      assert.deepEqual(await visibleLinks(), [], `${c} has no theater link`);
    }
    assert.deepEqual(errors, []);
    console.log('experience combos: ULTRA 4DX and ScreenX with Dolby Atmos switch label, links, price and clear on a base preset');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
