// Works added by hand to the Best 10 candidate lists (e.g. Mad Fate) must be found by the title search,
// including by the spelling without the middle dot. Runs in Chromium and, with CINELVA_BROWSER=webkit, WebKit (iPhone Safari engine).
const assert = require("node:assert/strict");
const net = require("node:net");
const { spawn } = require("node:child_process");
const { chromium, webkit } = require("playwright");
const { waitForLocalServer } = require("./helpers/local-server.cjs");

(async () => {
  const engine = process.env.CINELVA_BROWSER === "webkit" ? webkit : chromium;
  const launchOptions = engine === chromium && process.env.CINELVA_CHROMIUM_EXECUTABLE
    ? { executablePath: process.env.CINELVA_CHROMIUM_EXECUTABLE, args: ["--no-sandbox"] } : {};
  const browser = await engine.launch(launchOptions);
  const listener = net.createServer();
  await new Promise((resolve) => listener.listen(0, "127.0.0.1", resolve));
  const port = listener.address().port;
  await new Promise((resolve) => listener.close(resolve));
  const origin = `http://127.0.0.1:${port}`;
  const server = spawn("python", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], { stdio: "ignore" });
  let context;
  try {
    await waitForLocalServer(port);
    context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.origin === origin) return route.continue();
      if (url.pathname === "/api/movies") return route.fulfill({ json: { movies: [] } });
      return route.abort();
    });
    const page = await context.newPage();
    await page.goto(`${origin}/my-best10.html`);
    await page.locator(".best10Find summary").first().click();
    for (const term of ["マッドフェイト", "マッド・フェイト", "Mad Fate", "命案"]) {
      await page.fill("#q", "");
      await page.fill("#q", term);
      await page.waitForSelector("#results .result", { timeout: 15000 });
      const text = await page.locator("#results .result").allTextContents();
      assert.ok(text.some((t) => t.includes("マッド・フェイト 狂運")), `${term}: ${JSON.stringify(text)}`);
    }
    for (const term of ["誘惑エンジェル危機一発", "誘惑エンジェル危機1発", "誘惑エンジェル"]) {
      await page.fill("#q", "");
      await page.fill("#q", term);
      await page.waitForFunction(() => [...document.querySelectorAll("#results .result")].some((n) => n.textContent.includes("誘惑エンジェル危機一発")), null, { timeout: 15000 });
    }
    console.log("added-work search ok");
  } finally {
    if (context) await context.close();
    await browser.close();
    server.kill();
  }
})().catch((error) => { console.error(error); process.exit(1); });
