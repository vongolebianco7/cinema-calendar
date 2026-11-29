const { waitForLocalServer } = require('./helpers/local-server.cjs');
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const net = require('node:net');
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');

async function freePort() {
  const server = net.createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}

(async () => {
  const port = await freePort();
  const root = path.resolve(__dirname, '..');
  const catalog = JSON.parse(fs.readFileSync(path.join(root, 'data/movies.json'), 'utf8'));
  const date = new Date();
  date.setDate(date.getDate() + 2);
  const iso = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
  const movie = {
    id: 5850001, tmdbId: 5850001, title: 'Cinelva CI Calendar Film',
    date: iso, event: 'streaming', service: 'Netflix', score: 7.5, votes: 100
  };
  const server = spawn('python', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
  let browser;
  try {
    const base = `http://127.0.0.1:${port}`;
    await waitForLocalServer(port);
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.addInitScript(() => {
      localStorage.setItem('cinemaNow.mode', 'streaming');
      localStorage.setItem('cinemaNow.active', 'すべて');
    });
    await page.route('https://cinelva-api.vongole-bianco-7.workers.dev/**', route => route.abort());
    await page.route('**/data/movies.json*', route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ...catalog, movies: [movie] })
    }));
    await page.goto(`${base}/index.html?date=${iso}&mode=streaming`, { waitUntil: 'domcontentloaded' });
    const event = page.locator('.streamMovie[data-mi="0"]');
    await event.waitFor({ state: 'visible', timeout: 15000 });
    assert.ok((await event.innerText()).includes(movie.title), 'calendar event is the deterministic CI fixture');
    await event.click();
    await page.locator('#modal.show').waitFor({ state: 'visible', timeout: 5000 });
    const detailLink = page.locator('#detail .links a[href*="search.html?id="]').first();
    await detailLink.waitFor({ state: 'visible', timeout: 5000 }).catch(async error => {
      console.error('Calendar detail-link diagnostics:', JSON.stringify(await page.evaluate(() => ({
        pageUrl: location.href,
        modalText: document.querySelector('#detail')?.innerText?.slice(0, 1200),
        links: [...document.querySelectorAll('#detail .links a')].map(a => a.getAttribute('href'))
      }))));
      throw error;
    });
    const detailHref = await detailLink.getAttribute('href');
    assert.ok(detailHref.includes(encodeURIComponent(String(movie.id))));
    assert.ok(detailHref.includes('date='));
    assert.ok(detailHref.includes('event=streaming'));
    await detailLink.click();
    const calendarReview = page.locator('#detail [data-detail-review]');
    await calendarReview.waitFor({ state: 'visible', timeout: 15000 });
    await calendarReview.click();
    await page.locator('.cinelva-rate-dialog').waitFor({ state: 'visible', timeout: 10000 });
    assert.equal(await page.locator('#cinelvaRateTitle').innerText(), movie.title);
    await page.locator('#cinelvaRateClose').click();
    await page.waitForFunction(() => !document.querySelector('.cinelva-rate-dialog')?.open);
    await page.route('**/api/movies*', route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ movies: [movie], external: [] })
    }));
    await page.goto(`${base}/search.html?search=${encodeURIComponent(movie.title)}`, { waitUntil: 'domcontentloaded' });
    const result = page.locator('#grid .card').first();
    await result.waitFor({ state: 'visible', timeout: 10000 });
    await result.click();
    const searchDetailReview = page.locator('#detail [data-detail-review]');
    await searchDetailReview.waitFor({ state: 'visible', timeout: 15000 });
    await searchDetailReview.click();
    await page.locator('.cinelva-rate-dialog').waitFor({ state: 'visible', timeout: 10000 });
    assert.equal(await page.locator('#cinelvaRateTitle').innerText(), movie.title);
    await page.locator('#cinelvaRateClose').click();
    await page.waitForFunction(() => !document.querySelector('.cinelva-rate-dialog')?.open);
    await page.addInitScript(row => localStorage.setItem('cinelva-library-records-v2', JSON.stringify({
      [row.id]: {
        id: String(row.id), title: row.title, poster: row.poster || '',
        year: Number(String(row.date || '').slice(0, 4)) || null,
        director: row.director || '', genres: row.genres || [],
        countries: row.countries || [], rating: 4, watchedAt: '2026-10-17', watched: true
      }
    })), movie);
    await page.goto(`${base}/my-cinelva/`, { waitUntil: 'domcontentloaded' });
    await page.locator('[data-tab="records"]').click();
    const savedRecord = page.locator(`[data-record-card="${movie.id}"]`);
    await savedRecord.waitFor({ state: 'visible', timeout: 10000 });
    assert.ok((await savedRecord.innerText()).includes(movie.title), 'saved viewing record remains visible in the current records list');
    console.log('Calendar event and search-page result → detail → shared review dialog, plus saved-record visibility, passed at 390px with backend offline.');
  } finally {
    if (browser) await browser.close();
    server.kill('SIGTERM');
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
