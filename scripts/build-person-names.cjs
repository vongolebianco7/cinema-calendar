'use strict';
// Writes data/person-names.json: every director or cast name our data holds only in another script (김태용) with the
// name to show for it. Japanese names come from the reviewed readings and TMDB; otherwise the English credit of the
// same film is used, and only when it can sound like the original (see nameReader).
const fs = require('node:fs'), path = require('node:path');
const { nameReader, OTHER_SCRIPT } = require('./build-movie-pages.cjs');

function collect(root) {
  const readable = nameReader(root), names = new Map(), dir = path.join(root, 'data');
  const take = (id, originals, role) => {
    if (!originals.some(name => OTHER_SCRIPT.test(name))) return;
    readable(id, originals, role).forEach((name, i) => { if (OTHER_SCRIPT.test(originals[i]) && !OTHER_SCRIPT.test(name) && !names.has(originals[i])) names.set(originals[i], name); });
  };
  const walk = (node, key) => {
    if (Array.isArray(node)) return node.forEach(value => walk(value, key));
    if (!node || typeof node !== 'object') return;
    const id = String(node.tmdbId || node.tmdb_id || node.id || key);
    if (typeof node.director === 'string') take(id, node.director.split(/[,、]\s*/).filter(Boolean), 'directors');
    if (Array.isArray(node.cast)) take(id, node.cast.filter(name => typeof name === 'string'), 'cast');
    for (const [name, value] of Object.entries(node)) if (value && typeof value === 'object') walk(value, name);
  };
  for (const name of fs.readdirSync(dir, { recursive: true }).map(String).sort()) {
    if (name.endsWith('.json') && !/en-catalog|en-crew|best10-en|person-names|ja-titles|poster-swaps/.test(name)) walk(JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8')), '');
  }
  return Object.fromEntries([...names].sort(([a], [b]) => (a < b ? -1 : 1)));
}

if (require.main === module) {
  const root = path.resolve(__dirname, '..'), names = collect(root);
  fs.writeFileSync(path.join(root, 'data/person-names.json'), JSON.stringify({ source: 'TMDB, data/director_name_readings.json', names }, null, 1) + '\n');
  console.log(`${Object.keys(names).length} names`);
}
module.exports = { collect };
