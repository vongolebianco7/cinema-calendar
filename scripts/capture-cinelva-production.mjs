import { webkit } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';

const base = (process.env.CINELVA_BASE_URL || 'https://cinelva.app').replace(/\/$/, '');
const out = 'artifacts/marketing-screenshots';
const surfaces = [
  ['01-calendar', '/index.html'],
  ['02-discover', '/discover.html'],
  ['03-streaming', '/streaming.html'],
  ['04-rankings', '/rankings.html'],
  ['05-theaters', '/theaters.html'],
  ['06-screening-formats', '/experience.html'],
  ['07-events', '/events.html'],
  ['08-specials', '/specials.html'],
  ['09-poster-quiz', '/poster-quiz.html'],
  ['10-my-cinelva', '/my-cinelva/'],
  ['11-my-best10', '/my-best10.html']
];

await fs.mkdir(out, { recursive: true });
const browser = await webkit.launch();
const report = {
  capturedAt: new Date().toISOString(),
  base,
  browser: 'WebKit',
  viewport: { width: 390, height: 844, deviceScaleFactor: 3, mobile: true },
  screenshots: []
};
let failed = false;

try {
  for (const [name, route] of surfaces) {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
      colorScheme: 'dark'
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const response = await page.goto(base + route, { waitUntil: 'domcontentloaded', timeout: 45000 });
    try { await page.waitForLoadState('networkidle', { timeout: 20000 }); } catch {}
    await page.evaluate(() => document.fonts?.ready);
    await page.waitForTimeout(1200);
    const visibleImageState = await page.evaluate(() => [...document.images]
      .filter(image => {
        const rect = image.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < innerHeight;
      })
      .map(image => ({ src: image.currentSrc, loaded: image.complete && image.naturalWidth > 0 })));
    const filename = path.join(out, name + '.png');
    await page.screenshot({ path: filename, type: 'png', fullPage: false, animations: 'disabled' });
    const item = {
      name, route, status: response?.status() ?? null, filename,
      dimensions: await page.evaluate(() => ({ width: innerWidth * devicePixelRatio, height: innerHeight * devicePixelRatio })),
      visibleImages: visibleImageState.length,
      visibleImagesLoaded: visibleImageState.filter(image => image.loaded).length,
      pageErrors: errors
    };
    report.screenshots.push(item);
    if (!response || response.status() >= 400 || errors.length || visibleImageState.some(image => !image.loaded)) failed = true;
    await context.close();
  }

  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    colorScheme: 'dark'
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const response = await page.goto(base + '/vivant-diagnosis.html', { waitUntil: 'domcontentloaded', timeout: 45000 });
  try { await page.waitForLoadState('networkidle', { timeout: 20000 }); } catch {}
  await page.evaluate(() => document.fonts?.ready);
  for (let step = 0; step < 8; step++) {
    await page.locator('#questionContent .choices:not(.favoriteChoices) .choice').first().waitFor({ state: 'visible', timeout: 15000 });
    await page.locator('#questionContent .choices:not(.favoriteChoices) .choice').first().click();
    await page.locator('#nextButton').click();
  }
  for (let step = 0; step < 2; step++) {
    const choice = page.locator('#questionContent .favoriteChoice:not([disabled])').first();
    await choice.waitFor({ state: 'visible', timeout: 15000 });
    await choice.click();
    await page.locator('#nextButton').click();
  }
  await page.getByRole('heading', { name: '診断結果' }).waitFor({ state: 'visible', timeout: 20000 });
  await page.waitForFunction(() => {
    const posters = [...document.querySelectorAll('#result .moviePoster img')];
    return posters.length === 3 && posters.every(image => image.complete && image.naturalWidth > 0);
  }, undefined, { timeout: 45000 });
  await page.evaluate(() => document.fonts?.ready);
  const resultImages = await page.locator('#result .moviePoster img').evaluateAll(images =>
    images.map(image => ({ alt: image.alt, naturalWidth: image.naturalWidth, naturalHeight: image.naturalHeight })));
  const resultPath = path.join(out, '12-vivant-diagnosis-result.png');
  await page.locator('#result').screenshot({ path: resultPath, type: 'png', animations: 'disabled', timeout: 30000 });
  const resultItem = {
    name: '12-vivant-diagnosis-result',
    route: '/vivant-diagnosis.html',
    status: response?.status() ?? null,
    filename: resultPath,
    dimensions: await page.locator('#result').evaluate(element => ({
      width: Math.round(element.getBoundingClientRect().width * devicePixelRatio),
      height: Math.round(element.getBoundingClientRect().height * devicePixelRatio)
    })),
    recommendationPosters: resultImages,
    pageErrors: errors
  };
  report.screenshots.push(resultItem);
  if (!response || response.status() >= 400 || errors.length || resultImages.length !== 3 || resultImages.some(image => image.naturalWidth < 1)) failed = true;
  await context.close();
} finally {
  await browser.close();
  await fs.writeFile(path.join(out, 'capture-report.json'), JSON.stringify(report, null, 2));
}

if (failed) process.exitCode = 1;
console.log(JSON.stringify(report, null, 2));
