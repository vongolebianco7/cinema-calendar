'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const net = require('node:net');
const { waitForLocalServer } = require('./helpers/local-server.cjs');
const { chromium, webkit } = require('playwright');

const homeHtml = fs.readFileSync('index.html', 'utf8');
const specialHtml = fs.readFileSync('specials.html', 'utf8');
const diagnosisHtml = fs.readFileSync('house-diagnosis.html', 'utf8');
assert.doesNotMatch(homeHtml, /href="house-diagnosis\.html" class="heroAction/);
assert.match(homeHtml, /href="specials\.html">クイズ・診断<\/a>/);
assert.match(specialHtml, /href="house-diagnosis\.html" class="specialAction"/);
assert.match(specialHtml, /artFan/);
assert.match(diagnosisHtml, /好きな映画を選んでください/);
assert.doesNotMatch(diagnosisHtml, /鑑賞済みなら入れ替え/);
assert.match(diagnosisHtml, /href="specials\.html"[^>]*>クイズ・診断<\/a>/);
assert.match(diagnosisHtml, /<div class="wrap gNav">/);
assert.match(diagnosisHtml, /class="gBrandWord">Cinelva<\/span>/);
assert.match(diagnosisHtml, /class="gSearchForm"/);

(async () => {
  const socket = net.createServer();
  await new Promise(resolve => socket.listen(0, '127.0.0.1', resolve));
  const port = socket.address().port;
  await new Promise(resolve => socket.close(resolve));
  const server = spawn('python', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { stdio: 'ignore' });
  let browser;
  try {
    await waitForLocalServer(port);
    const browserType = process.env.CINELVA_BROWSER === 'webkit' ? webkit : chromium;
    browser = await browserType.launch({ headless: true, ...(process.env.CINELVA_CHROMIUM_PATH && process.env.CINELVA_BROWSER !== 'webkit' ? { executablePath: process.env.CINELVA_CHROMIUM_PATH } : {}) });
    const context = await browser.newContext({ viewport: { width: 320, height: 844 } });
    const preserved = {
      'cinelva-library-records-v2': JSON.stringify({ '101': { id: '101', title: 'Existing viewing record', score: 4.2 } }),
      'cinemap-viewing-records-v1': JSON.stringify({ '202': { id: '202', title: 'Legacy viewing record' } }),
      'cinelva-want-to-watch-v1': JSON.stringify({ '303': true })
    };
    await context.addInitScript(values => { for (const [key, value] of Object.entries(values)) localStorage.setItem(key, value); }, preserved);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('https://cinelva-api.vongole-bianco-7.workers.dev/api/movies**', async route => {
      const title = new URL(route.request().url()).searchParams.get('q') || '';
      await route.fulfill({ json: { movies: [], external: [{ id: 987654, title, poster: 'https://image.tmdb.org/t/p/w342/cinelva-test.jpg' }] } });
    });
    await page.route('https://image.tmdb.org/t/p/*/*', route => route.fulfill({ status: 200, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aQXcAAAAASUVORK5CYII=', 'base64') }));
    await page.goto(`http://127.0.0.1:${port}/specials.html`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'クイズ・診断' }).waitFor();
    await page.getByRole('link', { name: '診断する' }).click();
    await page.getByRole('heading', { name: '組分け帽子診断' }).waitFor();
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
    assert.equal(await page.evaluate(() => { const d = window.HouseDiagnosis; return d.recommendMovies(d.QUESTIONS.map(q => q.choices[0].id), [], d.FAVORITE_CHOICES.slice(0, 2).map(m => m.title)).length; }), 3, 'two favorite movies still produce three recommendations');
    assert.match(await page.locator('.fanNote').innerText(), /非公式ファン企画/);
    for (let question = 0; question < 12; question++) {
      assert.equal(await page.locator('.choice').count(), 4);
      await page.locator('.choice').nth(question % 4).click();
      assert.equal(await page.locator('.choice[aria-pressed="true"] .choiceCheck').innerText(), '✓', 'selected quiz answer displays a concrete check mark');
      await page.locator('#nextButton').click();
    }
    assert.equal(await page.locator('.favoriteChoices .choice').count(), 9);
    const firstRoundTitles = await page.locator('.favoriteChoices .favoriteTitle').allInnerTexts();
    const firstFavorite = firstRoundTitles[0];
    await page.locator('.favoriteChoices .choice').first().click();
    assert.equal(await page.locator('.favoriteChoices .choice[aria-pressed="true"]').count(), 1, 'the selected favorite is visibly marked');
    assert.equal(await page.locator('.favoriteChoices .choice[aria-pressed="true"] .favoriteChoiceCheck').innerText(), '✓ 選択中', 'selected poster has a concrete selected badge');
    await page.locator('#nextButton').click();
    const secondRoundTitles = await page.locator('.favoriteChoices .favoriteTitle').allInnerTexts();
    assert.equal(secondRoundTitles.length, 9);
    assert.ok(secondRoundTitles.every(title => !firstRoundTitles.includes(title)), 'the second favorite question uses a disjoint set of nine films');
    const secondFavorite = secondRoundTitles[0];
    await page.locator('.favoriteChoices .choice').first().click();
    await page.locator('#nextButton').click();
    await page.getByRole('heading', { name: '診断結果' }).waitFor();
    assert.equal(await page.locator('.favoriteResult').count(), 0, 'selected favorite titles are not printed on the result screen');
    assert.deepEqual(errors, [], 'result rendering has no uncaught browser errors');
    if (process.env.HOUSE_PAGE_SHOT) { await page.setViewportSize({ width: 390, height: 844 }); await page.locator('.resultActions').scrollIntoViewIfNeeded(); await page.screenshot({ path: process.env.HOUSE_PAGE_SHOT }); }
    assert.equal(await page.locator('.movie').count(), 3);
    assert.equal(await page.locator('.shareActions .shareButton').count(), 1, 'one general SNS share button opens the native share sheet');
    assert.equal(await page.locator('.identityBlock').count(), 2);
    const resultArt = await page.locator('.identityVisual').evaluate(el => ({ backgroundImage: getComputedStyle(el).backgroundImage, label: el.getAttribute('aria-label') }));
    assert.match(resultArt.backgroundImage, /house-art-(gryffindor|hufflepuff|ravenclaw|slytherin)\.svg/);
    assert.match(resultArt.label, /[ぁ-んァ-ヶ一-龠]/);
    assert.ok(firstFavorite && secondFavorite && firstFavorite !== secondFavorite, 'both questions retain different selected films');
    assert.ok(!((await page.locator('.movie h3').allInnerTexts()).some(title => [firstFavorite, secondFavorite].includes(title))));
    await page.locator('.moviePoster img').nth(2).waitFor({ state: 'visible' });
    assert.equal(await page.locator('.moviePoster img').count(), 3, 'all three curated recommendations have visible posters');
    const contrast = await page.locator('.identityBlock strong').first().evaluate(el => ({ color: getComputedStyle(el).color, background: getComputedStyle(el.closest('.identity')).backgroundColor }));
    assert.notEqual(contrast.color, contrast.background, 'result label must remain visible in light theme');
    await page.evaluate(() => { Object.defineProperty(navigator, 'share', { configurable: true, value: async payload => { window.__sharedPayload = payload; } }); });
    await page.getByRole('button', { name: 'SNSでシェア' }).click();
    await page.waitForFunction(() => Boolean(window.__sharedPayload));
    const shared = await page.evaluate(() => {
      const payload = window.__sharedPayload;
      return { title: payload.title, text: payload.text, url: payload.url, files: payload.files.map(file => ({name:file.name, type:file.type, size:file.size})) };
    });
    assert.match(shared.text, /組分け帽子診断/);
    assert.doesNotMatch(shared.text, /おすすめ映画/, 'the X post does not list the recommended films');
    assert.match(shared.text, /https:\/\/cinelva\.app\/house-diagnosis/);
    assert.equal(shared.url, undefined, 'file shares carry the link in the text only; url/title make iOS and in-app browsers reject the share');
    assert.equal(shared.files.length, 1);
    assert.equal(shared.files[0].name, 'house-diagnosis.png');
    assert.equal(shared.files[0].type, 'image/png');
    assert.ok(shared.files[0].size > 10000, 'share payload includes the generated result image');
    const imageDownload = page.waitForEvent('download');
    await page.locator('.saveCardButton').click();
    assert.equal((await imageDownload).suggestedFilename(), 'house-diagnosis.png');
    // With a share sheet, "写真に保存" opens it directly (no preview dialog).
    await page.evaluate(() => { window.__sharedPayload = null; Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true }); });
    await page.getByRole('button', { name: '写真に保存' }).click();
    await page.waitForFunction(() => Boolean(window.__sharedPayload));
    assert.equal(await page.locator('.photoSaveDialog[open]').count(), 0, 'the share sheet is used instead of a preview dialog');
    await page.evaluate(() => { window.__sharedPayload = null; });
    await page.getByRole('button', { name: 'Xに投稿' }).click();
    await page.waitForFunction(() => Boolean(window.__sharedPayload));
    assert.match(await page.evaluate(() => window.__sharedPayload.text), /組分け帽子診断/);
    assert.equal(await page.getByRole('button', { name: 'Instagramに投稿' }).count(), 1);
    // Without a share sheet, the image opens for a long-press save.
    await page.evaluate(() => { Object.defineProperty(navigator, 'share', { configurable: true, value: undefined }); Object.defineProperty(navigator, 'canShare', { configurable: true, value: undefined }); });
    await page.getByRole('button', { name: '写真に保存' }).click();
    await page.locator('.photoSaveDialog img').waitFor({ state: 'visible' });
    assert.match(await page.locator('.photoSaveDialog img').getAttribute('src'), /^blob:/, 'save-to-photos shows the image to long-press');
    if (process.env.HOUSE_SHOT) { const data = await page.locator('.photoSaveDialog img').evaluate(async img => { const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext('2d').drawImage(img, 0, 0); return c.toDataURL('image/png'); }); require('fs').writeFileSync(process.env.HOUSE_SHOT, Buffer.from(data.split(',')[1], 'base64')); }
    await page.locator('.photoSaveClose').click();
    assert.equal(await page.locator('.movie .replace').count(), 0, 'watched replacement copy and controls are removed');
    const saved = await page.evaluate(() => Object.fromEntries(['cinelva-library-records-v2','cinemap-viewing-records-v1','cinelva-want-to-watch-v1'].map(key => [key, localStorage.getItem(key)])));
    assert.deepEqual(saved, preserved, 'diagnosis leaves existing records, legacy records and bookmarks untouched');
    const nextTiles = page.locator('#result nav.posterQuizNext a.posterQuizTile');
    assert.equal(await nextTiles.count(), 4, 'result ends with the same four next-step tiles as the poster quiz');
    assert.deepEqual(await nextTiles.evaluateAll(links => links.map(a => a.getAttribute('href'))), ['my-best10.html', 'index.html', 'discover.html', 'rankings.html']);
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 });
      const layout = await page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth }));
      assert.ok(layout.scrollWidth <= layout.width, `no horizontal page overflow at ${width}px: ${JSON.stringify(layout)}`);
      const mobileGrid = await page.locator('.movies').evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length);
      assert.equal(mobileGrid, 3, `recommendations are three columns at ${width}px`);
      const recommendationsBottom = await page.locator('.movies').evaluate(el => el.getBoundingClientRect().bottom);
      assert.ok(recommendationsBottom <= 844, `diagnosis and recommendation cards fit in one 844px screen at ${width}px: bottom=${recommendationsBottom}`);
    }
    const home = await context.newPage();
    await home.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'domcontentloaded' });
    await home.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await home.setViewportSize({ width, height: 844 });
      const dimensions = async target => target.evaluate(() => ['.gNav','.gBrandImage','.gBrandWord','.gSearchForm','.gMenuBtn'].map(selector => { const el=document.querySelector(selector),r=el.getBoundingClientRect(),s=getComputedStyle(el); return [selector,Math.round(r.width),Math.round(r.height),s.fontFamily]; }));
      assert.deepEqual(await dimensions(page), await dimensions(home), `house header matches shared header at ${width}px`);
    }
    await home.close();
    assert.deepEqual(errors, [], 'no uncaught browser errors');
    console.log(`house diagnosis ${process.env.CINELVA_BROWSER || 'chromium'} 320px/390px journey passed; shared header matched, twelve answer checks and two disjoint nine-film poster rounds were visible; three recommendation columns and saved data were preserved.`);
    await context.close();
  } finally {
    if (browser) await browser.close();
    server.kill('SIGTERM');
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
