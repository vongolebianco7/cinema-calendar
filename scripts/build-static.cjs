const fs = require('node:fs');
const path = require('node:path');
const cinelvaDemo = require('./cinelva-demo-build.cjs');
if (process.env.CINELVA_DEPLOY_ENV === 'production') require('./production-checks.cjs').checkProduction();

const root = process.cwd();
const output = process.env.CINELVA_STATIC_OUTPUT
  ? path.resolve(root, process.env.CINELVA_STATIC_OUTPUT)
  : path.join(root, 'public');
// Require a clean output directory so an earlier build cannot retain old assets.
fs.mkdirSync(output);
for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
  if (entry.isFile() && /\.(html|png|svg|webmanifest)$/.test(entry.name)) {
    fs.copyFileSync(path.join(root, entry.name), path.join(output, entry.name));
  }
}
for (const file of ['_headers', '_redirects', '_routes.json']) {
  fs.copyFileSync(path.join(root, file), path.join(output, file));
}
for (const directory of ['assets', 'js', 'data', 'preview', 'my-cinelva']) {
  if (directory === 'preview' && !fs.existsSync(path.join(root, directory))) continue;
  fs.cpSync(path.join(root, directory), path.join(output, directory), {
    recursive: true,
    // Retired Ocean is never published; its old URLs are redirected in _redirects.
    filter: source => !/^(preview\/ocean(\/|$)|data\/en-catalog\.json$|data\/en-crew\.json$|data\/ja-titles\.json$|data\/best10-en\.json$|data\/us(\/|$)|data\/movie-map-(extra|en|ja|mentions)\.json$)/.test(path.relative(root, source).split(path.sep).join('/')),
  });
}
if (cinelvaDemo.shouldIncludeDemo(process.env)) {
  const result = cinelvaDemo.buildDemoPageFromRoot(root, output);
  console.log(`Built isolated My Cinelva demo with ${result.records} local sample records for this preview only.`);
}
// The English pages are extras: a problem in them is reported but never stops the Japanese site.
const extra = build => { try { return build(); } catch (error) { if (process.env.CINELVA_STRICT_ENGLISH) throw error; console.error('English pages skipped:', error); return null; } };
const english = extra(() => require('./build-en-best10.cjs').writeEnglishBest10(root, output));
if (english) console.log(`Built /en/my-best10: ${english.coverage.english} of ${english.coverage.films} films have an English title.`);
if (english && (english.untranslated.length || english.unused.length)) console.warn('English My Best 10 needs attention:', JSON.stringify({ untranslated: english.untranslated, unused: english.unused }));
// Partial checkouts (test fixtures) have no wording files and build the Japanese site only.
const englishPages = fs.existsSync(path.join(root, 'i18n/en-pages.json')) ? extra(() => require('./build-en-pages.cjs').writeEnglishPages(root, output)) : null;
if (englishPages) console.log(`Built ${englishPages.pages} English pages with ${englishPages.names} names; ${englishPages.missing.length} texts still Japanese.`);
require('./build-lite-data.cjs').writeLiteData(root, output);
const usData = englishPages ? extra(() => require('./build-us-data.cjs').writeUsData(root, output, englishPages)) : null;
if (usData) console.log(`Built US lists: ${usData.films} films, ${usData.playing} in cinemas, services for ${usData.watch}.`);
if (fs.existsSync(path.join(__dirname, 'weekend-notes.cjs'))) require('./weekend-notes.cjs').writeWeekendNotes(root, output);
const moviePages = require('./build-movie-pages.cjs').writeMoviePages(root, output, englishPages);
console.log(`Put Japanese titles on ${require('./ja-titles.cjs').writeJapaneseTitles(root, output)} rows.`);
if (fs.existsSync(path.join(__dirname, 'theme-streaming.cjs'))) console.log(`Left ${require('./theme-streaming.cjs').writeThemeStreaming(root, output)} films nobody streams out of the themes.`);
if (fs.existsSync(path.join(__dirname, 'unify-scores.cjs'))) console.log(`Brought ${require('./unify-scores.cjs').writeScores(root, output)} scores up to date.`);
console.log(`Built ${moviePages.pages} work pages, sitemap.xml and robots.txt (${moviePages.skipped} works skipped for lack of facts).`);
fs.writeFileSync(path.join(output, 'data/source-status.json'), JSON.stringify(require('./source-status.cjs').fromRoot(root), null, 2) + '\n');
// Without a 404 page Cloudflare Pages answers every unknown URL with the top page and HTTP 200.
fs.writeFileSync(path.join(output, '404.html'), `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>ページが見つかりません | Cinelva</title><link rel="icon" href="/favicon.svg" type="image/svg+xml"><style>:root{color-scheme:light dark}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#fff;color:#1b1d21;font:16px/1.7 -apple-system,BlinkMacSystemFont,"Hiragino Sans","Noto Sans JP",sans-serif}main{max-width:420px;padding:24px}h1{font-size:24px;margin:0 0 8px}p{margin:0 0 20px}a{display:block;padding:13px 0;border-top:1px solid #d5d8dd;color:inherit;font-weight:700}@media(prefers-color-scheme:dark){body{background:#0a0c0f;color:#f2f2f2}a{border-color:#333840}}</style></head><body><main><h1>ページが見つかりません</h1><p>URLが変わったか、作品の掲載が終わった可能性があります。</p><a href="/">映画カレンダー</a><a href="/search">作品・監督・俳優を検索</a><a href="/discover">映画作品を探す</a></main></body></html>\n`);
// Browsers download the tab icon on every page: point it at the 128px copy (18KB) instead of the 512px original (114KB).
const smallTabIcon = directory => { for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
  const file = path.join(directory, entry.name);
  if (entry.isDirectory()) { if (!['data', 'assets', 'js'].includes(entry.name)) smallTabIcon(file); continue; }
  if (!entry.name.endsWith('.html')) continue;
  const html = fs.readFileSync(file, 'utf8'), next = html.replace(/(<link rel="icon" href="[^"]*assets\/cinelva-icon)\.png/, '$1-128.png');
  if (next !== html) fs.writeFileSync(file, next);
} };
if (fs.existsSync(path.join(output, 'assets/cinelva-icon-128.png'))) smallTabIcon(output);
console.log('Static site built.');
