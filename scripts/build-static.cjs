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
for (const file of ['_headers', '_redirects']) {
  fs.copyFileSync(path.join(root, file), path.join(output, file));
}
for (const directory of ['assets', 'js', 'data', 'preview', 'my-cinelva']) {
  if (directory === 'preview' && !fs.existsSync(path.join(root, directory))) continue;
  fs.cpSync(path.join(root, directory), path.join(output, directory), {
    recursive: true,
    // Retired Ocean is never published; its old URLs are redirected in _redirects.
    filter: source => !/^preview\/ocean(\/|$)/.test(path.relative(root, source).split(path.sep).join('/')),
  });
}
if (cinelvaDemo.shouldIncludeDemo(process.env)) {
  const result = cinelvaDemo.buildDemoPageFromRoot(root, output);
  console.log(`Built isolated My Cinelva demo with ${result.records} local sample records for this preview only.`);
}
const english = require('./build-en-best10.cjs').writeEnglishBest10(root, output);
if (english) console.log(`Built /en/my-best10: ${english.coverage.english} of ${english.coverage.films} films have an English title.`);
if (english && (english.untranslated.length || english.unused.length)) console.warn('English My Best 10 needs attention:', JSON.stringify({ untranslated: english.untranslated, unused: english.unused }));
require('./build-lite-data.cjs').writeLiteData(root, output);
const moviePages = require('./build-movie-pages.cjs').writeMoviePages(root, output);
console.log(`Built ${moviePages.pages} work pages, sitemap.xml and robots.txt (${moviePages.skipped} works skipped for lack of facts).`);
fs.writeFileSync(path.join(output, 'data/source-status.json'), JSON.stringify(require('./source-status.cjs').fromRoot(root), null, 2) + '\n');
console.log('Static site built.');
