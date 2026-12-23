const { waitForLocalServer } = require("./helpers/local-server.cjs");
const fs = require('node:fs');
const {assertTextContrast}=require('./helpers/text-contrast.cjs');
const mockBackendApi=require('./helpers/mock-backend-api.cjs');
const { chromium, webkit } = require("playwright"),
  { spawn } = require("child_process"),
  net = require("net"),
  assert = require("assert/strict");
(async () => {
  const socket = net.createServer();
  await new Promise((r) => socket.listen(0, "127.0.0.1", r));
  const port = socket.address().port;
  await new Promise((r) => socket.close(r));
  const server = spawn(
    "python",
    ["-m", "http.server", String(port), "--bind", "127.0.0.1"],
    { stdio: "ignore" },
  );
  let browser;
  try {
    await waitForLocalServer(port);
    browser = await (
      process.env.CINELVA_BROWSER === "webkit" ? webkit : chromium
    ).launch();
    const page = await browser.newPage({
        viewport: { width: 390, height: 844 },
      }),
      errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await mockBackendApi(page);
    await page.route("**/api/movies?*", (r) =>
      r.fulfill({ json: { movies: [], external: [] } }),
    );
    await page.route("**/data/movies.json*", (r) =>
      r.fulfill({
        json: {
          movies: [
            {
              id: 111,
              tmdbId: 111,
              title: "スター・ウォーズ",
              year: 1977,
              score: 8,
              votes: 100,
            },
          ],
        },
      }),
    );
    const url = `http://127.0.0.1:${port}/search.html?search=スターウォーズ`;
    await page.goto(url);
    const eye = page.locator("#grid .cinelva-rate-button").first(),
      bookmark = page.locator("#grid .cinelva-bookmark-button").first();
    await eye.waitFor();
    assert.equal(await page.locator('#grid input[type="range"]').count(), 0);
    await bookmark.click();
    assert.equal(await bookmark.getAttribute("aria-pressed"), "true");
    assert.match(
      await page.locator("#cinelva-bookmark-toast").innerText(),
      /ブックマークしました/,
    );
    await eye.click();
    // Large score text and the slider hit target must occupy separate rows.
    // Fixed tracks previously let both controls overflow and obscure the score.
    for (const width of [320, 390, 1348]) {
      await page.setViewportSize({ width, height: 844 });
      const layout = await page.locator('.cinelva-review-score').evaluate(el => {
        const score = el.querySelector('output').getBoundingClientRect();
        const slider = el.querySelector('input[type=range]').getBoundingClientRect();
        const parent = el.getBoundingClientRect();
        return { scoreBottom: score.bottom, sliderTop: slider.top,
          sliderBottom: slider.bottom, parentBottom: parent.bottom };
      });
      assert.ok(layout.scoreBottom <= layout.sliderTop,
        `${width}px: score must not overlap the slider: ${JSON.stringify(layout)}`);
      assert.ok(layout.sliderBottom <= layout.parentBottom + 1,
        `${width}px: score group must contain the full slider hit target`);
      fs.mkdirSync('artifacts/route-audit/reviews', { recursive: true });
      await page.screenshot({ path: `artifacts/route-audit/reviews/${process.env.CINELVA_BROWSER || 'chromium'}-${width}.png` });
    }
    await page.setViewportSize({ width: 390, height: 844 });
    const today = await page.evaluate(() =>
      new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 10),
    );
    assert.equal(await page.locator("#cinelvaRateDate").inputValue(), today);
    await page.locator("#cinelvaRateScore").fill("4.1");
    await page.locator("#cinelvaRatePlace").selectOption("映画館");
    await page.locator("#cinelvaRateComment").fill("よかった");
    await page.locator("#cinelvaRateSave").click();
    assert.equal(
      await page.locator(".cinelva-rate-dialog").evaluate((x) => x.open),
      false,
    );
    await page.reload();
    await eye.waitFor();
    // The personal rating is mounted a moment after the card; wait for it instead of reading once.
    await page.waitForFunction(()=>/4\.1/.test(document.querySelector('#grid .cinelva-rating-personal')?.innerText||''));
    assert.equal(await bookmark.getAttribute("aria-pressed"), "true");
    // Results drawn before the rating script arrives must still get their controls.
    // This order used to abort the whole script and leave cards without any review UI.
    await page.route("**/js/cinelva-quick-rate.js*", async (r) => {
      await page.locator("#grid .card").first().waitFor();
      await r.continue();
    });
    await page.reload();
    await page.waitForFunction(()=>/4\.1/.test(document.querySelector('#grid .cinelva-rating-personal')?.innerText||''));
    assert.deepEqual(errors, []);
    await page.unroute("**/js/cinelva-quick-rate.js*");
    await page.evaluate(() => {
      const key = "cinelva-library-records-v2",
        data = JSON.parse(localStorage.getItem(key));
      data["900001"] = { ...data["111"], id: "900001", tmdbId: 111 };
      delete data["111"];
      localStorage.setItem(key, JSON.stringify(data));
    });
    await page.reload();
    await eye.click();
    assert.equal(
      await page.locator("#cinelvaRateComment").inputValue(),
      "よかった",
    );
    await page.locator("#cinelvaRateScore").fill("4.2");
    await page.locator("#cinelvaRateSave").click();
    let records = await page.evaluate(() => CinelvaLibraryRecords.all());
    assert.equal(records.length, 1);
    assert.equal(records[0].id, "900001");
    assert.equal(records[0].rating, 4.2);
    await eye.click();
    await page.locator("#cinelvaRateScore").fill("0");
    await page.locator("#cinelvaRateSave").click();
    assert.equal(
      (await page.evaluate(() => CinelvaLibraryRecords.all())).length,
      1,
    );
    await page.waitForFunction(()=>/0\.0/.test(document.querySelector('#grid .cinelva-rating-personal')?.innerText||''));
    assert.equal((await page.evaluate(() => CinelvaLibraryRecords.all()))[0].rating,0);
    assert.equal(await eye.evaluate(el=>el.classList.contains('is-watched')),true);
    await page.reload();
    await eye.waitFor();
    await page.waitForFunction(()=>/0\.0/.test(document.querySelector('#grid .cinelva-rating-personal')?.innerText||''));
    assert.equal(await eye.evaluate(el=>el.classList.contains('is-watched')),true);
    fs.mkdirSync('artifacts/route-audit/zero-rating',{recursive:true});
    for(const theme of ['light','dark']){
      await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
      await assertTextContrast(page,['#grid .cinelva-rating-personal .rating-value'],`zero rating ${theme}`);
      const colors=await eye.evaluate(el=>{
        el.style.transition='none';
        const watched=getComputedStyle(el).color;
        el.classList.remove('is-watched');
        const unwatched=getComputedStyle(el).color;
        el.classList.add('is-watched');
        return {watched,unwatched};
      });
      assert.notEqual(colors.watched,colors.unwatched,`${theme} eye visibly distinguishes watched state`);
      await page.screenshot({path:`artifacts/route-audit/zero-rating/${process.env.CINELVA_BROWSER||'chromium'}-${theme}-390.png`});
    }
    assert.equal(
      await bookmark.getAttribute("aria-pressed"),
      "true",
      "saving zero rating preserves independent bookmark",
    );
    await bookmark.click();
    assert.equal(await bookmark.getAttribute("aria-pressed"), "false");
    await page.evaluate(()=>{CinelvaLibraryRecords.save({id:550,title:'Unmapped imported film',year:2020},4,'2024');});
    await page.goto(`http://127.0.0.1:${port}/my-cinelva/index.html`,{waitUntil:'domcontentloaded'});
    await page.locator('[data-tab="records"]').click();
    const imported=page.locator('[data-record-card="550"]');
    // The oldest record sits below the summary card and month headings; review controls mount near the viewport.
    await imported.scrollIntoViewIfNeeded();
    await imported.locator('.cinelva-rate-button').waitFor();
    assert.equal(new URL(await imported.locator('a').first().getAttribute('href'),'http://local/').searchParams.get('id'),null);
    assert.equal(await imported.locator('.cinelva-bookmark-button').isDisabled(),true);
    await imported.locator('.cinelva-rate-button').click();
    assert.equal(await page.locator('#cinelvaRateTitle').innerText(),'Unmapped imported film');
    await page.locator('#cinelvaRateScore').fill('4.3');
    await page.locator('#cinelvaRateSave').click();
    const local=await page.evaluate(()=>CinelvaLibraryRecords.all().find(r=>r.id==='550'));
    assert.equal(local.rating,4.3);assert.equal(local.tmdbId,undefined);
    assert.deepEqual(errors, []);
    console.log(
      "Shared review, 0.1 score, today, save/close, zero/unwatched, bookmark/toast, reload and imported-ID edit passed",
    );
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
