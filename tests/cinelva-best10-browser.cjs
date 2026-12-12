const assert = require("node:assert/strict");
const fs = require("node:fs");
const net = require("node:net");
const { spawn } = require("node:child_process");
const { chromium, webkit } = require("playwright");
const { waitForLocalServer } = require("./helpers/local-server.cjs");

(async () => {
  const engineName = process.env.CINELVA_BROWSER === "webkit" ? "webkit" : "chromium";
  const engine = engineName === "webkit" ? webkit : chromium;
  const launchOptions = engineName === "chromium" && process.env.CINELVA_CHROMIUM_EXECUTABLE
    ? { executablePath: process.env.CINELVA_CHROMIUM_EXECUTABLE, args: ["--no-sandbox"] }
    : {};
  const browser = await engine.launch(launchOptions);
  const listener = net.createServer();
  await new Promise((resolve) => listener.listen(0, "127.0.0.1", resolve));
  const port = listener.address().port;
  await new Promise((resolve) => listener.close(resolve));
  const origin = `http://127.0.0.1:${port}`;
  const server = spawn("python", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], { stdio: "ignore" });
  const recordsKey = "cinelva-library-records-v2";
  const records = {
    "807": { id: 807, tmdbId: 807, title: "既存の鑑賞記録", year: 2020, rating: 4.3, watched: true, watchedAt: "2025-01-02" },
    "808": { id: 808, tmdbId: 808, title: "別年の鑑賞記録", year: 2024, rating: 4.9, watched: true, watchedAt: "2025-01-03" },
  };
  const poster = "https://image.tmdb.org/t/p/w342/seven-fixture.png";
  const movies = [
    { id: 807, tmdbId: 807, title: "セブン", original_title: "Se7en", year: 1995, poster },
    { id: 900001, tmdbId: 900001, title: "テスト作品A", year: 2024, poster },
    { id: 900002, tmdbId: 900002, title: "テスト作品B", year: 2023, poster },
    { id: 900003, tmdbId: 900003, title: "テスト作品C", year: 2022, poster },
  ];
  const image = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jp1sAAAAASUVORK5CYII=", "base64");
  let context;
  try {
    await waitForLocalServer(port);
    context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
    await context.addInitScript(({ recordsKey, records }) => {
      localStorage.setItem("cinemap-my-list", JSON.stringify([
        { id: 807, tmdbId: 807, title: "セブン", year: 1995, poster: "" },
      ]));
      localStorage.setItem(recordsKey, JSON.stringify(records));
    }, { recordsKey, records });
    await context.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === "/api/movies") {
        return route.fulfill({ json: { movies: movies.slice(1) } });
      }
      if (url.origin === origin && url.pathname === "/data/movies.json") {
        return route.fulfill({ json: { movies } });
      }
      if (url.hostname === "image.tmdb.org") {
        return route.fulfill({
          status: 200,
          contentType: "image/png",
          headers: { "access-control-allow-origin": "*" },
          body: image,
        });
      }
      if (url.origin === origin) return route.continue();
      return route.abort();
    });
    const page = await context.newPage();
    const pageErrors = [];
    page.on("pageerror", (error) => { if (!/^[^\n]*127\.0\.0\.1:\d+\/data\/[^\s]+\.json due to access control checks\.?$/.test(error.message)) pageErrors.push(error.message); });
    await page.goto(`${origin}/my-best10.html`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => {
      const img = document.querySelector("#list img");
      return img && img.complete && img.naturalWidth > 0;
    });
    assert.equal(await page.locator('.hero p').count(), 0, 'the redundant Best 10 introduction is removed');
    assert.equal(await page.locator('.insertRow .legal').count(), 0, 'the insertion explanation is removed');
    assert.equal(await page.locator('#candidateShelf').isVisible(), false, 'the empty candidate box does not leave a blank panel');
    assert.equal(await page.getByText('迷っている作品をここへ置けます。', { exact: true }).count(), 0);
    assert.match(await page.locator("#list img").getAttribute("src"), /seven-fixture\.png$/, "the verified Seven poster is recovered from the local catalog");
    await page.evaluate(()=>{const d=document.querySelector(".best10Find");if(d)d.open=true;});
    await page.locator("#q").fill("テスト作品");
    await page.waitForFunction(() => document.querySelectorAll("#results .result").length === 3, null, { timeout: 5000 }).catch(() => {});
    const candidateCount = await page.locator("#results .result").count();
    assert.equal(candidateCount, 3, `expected 3 matching candidates for "${await page.locator("#q").inputValue()}"; got ${candidateCount}: ${await page.locator("#results").innerText()}`);
    for (const width of [320, 375, 390, 430]) {
      await page.setViewportSize({ width, height: 844 });
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2),
        `${engine.name} ${width}px must not overflow horizontally`,
      );
      assert.equal(await page.locator("#results .result").count(), 3, "multiple candidates stay available");
      assert.equal(await page.locator("#results .result").nth(2).isVisible(), true, "the third candidate is visible and selectable");
    }
    assert.equal(await page.locator("#go").count(), 0, 'there is no search button');
    assert.equal(await page.locator("#results button button").count() + await page.getByRole('button', { name: 'ランキングに追加', exact: true }).count(), 0, 'there is no separate add button');
    assert.equal(await page.locator('.best10LegacyEditor').isVisible(), false, 'the middle edit area is gone; ranking is edited on the preview image');
    await page.locator("#results .result").first().click({ timeout: 5000 });
    await page.waitForFunction(() => document.querySelector("#count")?.textContent === "2/10");
    assert.equal(await page.locator("#q").inputValue(), "", 'the input is cleared after adding');
    assert.equal(await page.locator("#results .result").count(), 0, 'suggestions close after adding');
    await page.locator("#q").fill("ダイハード");
    await page.waitForFunction(() => [...document.querySelectorAll("#results .result b")].some(e => e.firstChild?.textContent === "ダイ・ハード"), null, { timeout: 15000 });
    // One series stays together, newest numbering first.
    assert.deepEqual(await page.locator("#results .result b").evaluateAll(els => els.slice(0, 5).map(e => e.firstChild?.textContent)), ["ダイ・ハード/ラスト・デイ", "ダイハード4.0", "ダイハード3", "ダイハード2", "ダイ・ハード"]);
    await page.locator("#q").fill("");
    // The seasonal feature template comes first, then the three cinema templates; the rail opens at its left edge so they are visible.
    await page.locator('.styleDock .sdTab[data-tab="template"]').click();
    await page.waitForFunction(() => document.querySelectorAll('.styleDock .sdRail .sdChoice').length >= 5);
    assert.deepEqual(
      await page.locator('.styleDock .sdRail .sdChoice .sdLabel').allInnerTexts().then((names) => names.slice(0, 5)),
      ['Christmas Bordeaux', 'Cinema Projector', 'Theater Curtain', 'Film Archive', 'Minimal'],
      'the seasonal feature template and cinema templates are listed first',
    );
    assert.equal(
      await page.locator('.styleDock .sdRail').evaluate((rail) => {
        const first = rail.querySelector('.sdChoice').getBoundingClientRect(), box = rail.getBoundingClientRect();
        return first.left >= box.left && first.right <= box.right;
      }),
      true,
      'the template rail opens with the first cinema template fully visible',
    );
    for (let attempt = 0; attempt < 8 && (await page.locator('#theme').inputValue()) !== 'cinema-projector'; attempt += 1) {
      await page.locator('.styleDock .sdRail .sdChoice', { hasText: 'Cinema Projector' }).click();
      await page.waitForTimeout(250);
    }
    assert.equal(await page.locator('#theme').inputValue(), 'cinema-projector', 'picking a cinema template drives the theme control');
    // The dock rebuilds its rail while thumbnails render, which can swallow a click on a slow runner: retry until it takes.
    for (let attempt = 0; attempt < 8 && (await page.locator('#theme').inputValue()) !== 'minimal'; attempt += 1) {
      await page.locator('.styleDock .sdRail .sdChoice', { hasText: 'Minimal' }).click();
      await page.waitForTimeout(250);
    }
    assert.equal(await page.locator('#theme').inputValue(), 'minimal', 'the Minimal template is applied');
    await page.locator('.styleDock .sdTab[data-tab="layout"]').click();
    for (let attempt = 0; attempt < 8 && (await page.locator('#layout').inputValue()) !== 'double'; attempt += 1) {
      await page.locator(".styleDock .sdChoice", { hasText: "左右2列" }).click();
      await page.waitForTimeout(250);
    }
    assert.equal(await page.locator("#layout").inputValue(), "double", "the style dock drives the layout control");
    // The canvas is redrawn asynchronously after the layout/theme clicks, so poll instead of reading once.
    const readEmblemBackground = () => page.locator("#artCanvas").evaluate((canvas) => {
      const context = canvas.getContext("2d");
      return Array.from(context.getImageData(730, 1908, 1, 1).data);
    });
    let emblemBackground = await readEmblemBackground();
    for (let attempt = 0; attempt < 40 && !emblemBackground.slice(0, 3).every((channel) => channel > 220); attempt += 1) {
      await page.waitForTimeout(150);
      emblemBackground = await readEmblemBackground();
    }
    assert.ok(
      emblemBackground.slice(0, 3).every((channel) => channel > 220),
      `the dark logo tile must blend into the Minimal canvas, got ${emblemBackground.slice(0, 3).join(",")}`,
    );
    const ratingRegion = () => page.locator("#artCanvas").evaluate((canvas) => {
      const { data } = canvas.getContext("2d").getImageData(370, 380, 220, 260);
      let accentPixels = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] > 150 && data[i] < 215 && data[i + 1] > 130 && data[i + 1] < 190 && data[i + 2] > 100 && data[i + 2] < 175) accentPixels++;
      }
      return accentPixels;
    });
    const starsBeforeRating = await ratingRegion();
    await page.locator('.styleDock .sdTab[data-tab="display"]').click();
    await page.locator(".styleDock .sdGroup", { hasText: "MY Rating" }).locator(".sdChoice").first().click();
    assert.equal(await page.locator("#showMyRating").isChecked(), true, "the style dock toggles MY Rating");
    const starsAfterRating = await ratingRegion();
    assert.ok(starsAfterRating > starsBeforeRating + 250, `MY Rating should draw visible stars (${starsBeforeRating} -> ${starsAfterRating} accent pixels)`);
    const canvasData = await page.locator("#artCanvas").evaluate((canvas) => canvas.toDataURL());
    assert.match(canvasData, /^data:image\/png;base64,/);
    assert.ok(canvasData.length > 1000, "the populated ranking renders an exportable portrait image");
    await page.locator("#saveToPhotos").click();
    await page.locator("#saveImageDialog[open]").waitFor();
    assert.match(await page.locator("#saveImagePreview").getAttribute("src"), /^data:image\/png;base64,/);
    await page.locator("#closeSaveImage").click();
    await page.evaluate(() => {
      Object.defineProperty(navigator, "canShare", { configurable: true, value: () => true });
      Object.defineProperty(navigator, "share", { configurable: true, value: async payload => { window.__photoSharePayload = payload; } });
    });
    await page.locator("#saveToPhotos").click();
    await page.waitForFunction(() => Boolean(window.__photoSharePayload));
    assert.equal(await page.evaluate(() => window.__photoSharePayload.files[0].type), "image/png", "phone share sheet receives the generated PNG file");
    assert.match(await page.locator("#msg").innerText(), /共有メニューから「写真に保存」/);
    const titleBeforeImport = await page.locator("#title").inputValue();
    await page.locator("#applyTopRatings").click();
    await page.locator("#topRatingsConfirm[open]").waitFor();
    await page.locator("#topRatingsBasis").selectOption("release");
    await page.locator("#topRatingsYear").selectOption("2024");
    assert.equal(await page.locator("#title").inputValue(), "My Best 10 of 2024", "the artwork title follows the selected year");
    assert.match(await page.locator("#topRatingsCandidates").innerText(), /別年の鑑賞記録/);
    assert.doesNotMatch(await page.locator("#topRatingsCandidates").innerText(), /既存の鑑賞記録/);
    await page.locator("#topRatingsYear").selectOption("2020");
    assert.equal(await page.locator("#topRatingsCandidates li").count(), 1, "an exact calendar year excludes highly rated works from adjacent years");
    await page.locator("#cancelTopRatings").click();
    assert.equal(await page.locator("#count").textContent(), "2/10", "cancel leaves the current Best 10 list untouched");
    assert.equal(await page.locator("#title").inputValue(), titleBeforeImport, "cancel restores the original artwork title");
    assert.equal(await page.evaluate((key) => localStorage.getItem(key), recordsKey), JSON.stringify(records), "poster hydration and export do not alter canonical viewing records");
    assert.deepEqual(pageErrors, []);
    fs.mkdirSync("artifacts/my-best10", { recursive: true });
    await page.screenshot({ path: `artifacts/my-best10/${engineName}-390.png`, fullPage: true });
    console.log(`${engineName}: Seven poster recovery, multi-result editing, 320/375/390/430px layout and image-save preview passed without changing viewing records`);
  } finally {
    await context?.close();
    await browser.close();
    server.kill("SIGTERM");
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
