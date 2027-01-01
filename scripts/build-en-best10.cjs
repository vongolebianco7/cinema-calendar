'use strict';
// Builds the English My Best 10 (/en/my-best10) from the Japanese page, so both stay in step.
// i18n/en-my-best10.cjs lists exact [Japanese, English] pairs per source file. Nothing Japanese is edited in place:
// output goes only to <output>/en. Untranslated text is reported by tests/cinelva-en-best10.test.cjs.
const fs = require('node:fs');
const path = require('node:path');

const PAGE = 'my-best10.html';
const TRANSLATIONS = 'i18n/en-my-best10.cjs';
/* The recording box writes viewing records and links to Japanese pages; the phrase breaker is for Japanese text only. */
const DROPPED = ['js/best10-record-picks.js', 'js/cinelva-phrase-break.js'];
const JA = /[ぁ-んァ-ヶ一-龥]/;
/* Latin letters with marks, digits and common punctuation: a title an English reader can read. */
const NOT_LATIN = /[^\x00-\u024f\u1e00-\u1eff\u2010-\u2030\u2150-\u218f]/;
const latin = v => (typeof v === 'string' && v.trim() && !NOT_LATIN.test(v) ? v.trim() : '');
const idOf = m => { const v = Number(m && (m.tmdb_id || m.tmdbId || m.id)); return Number.isSafeInteger(v) && v > 0 ? String(v) : ''; };
const readJson = (root, name, fallback) => { try { return JSON.parse(fs.readFileSync(path.join(root, name), 'utf8')); } catch { return fallback; } };

function applyPairs(text, pairs, file) {
  const unused = [];
  // Longest first, so a short word never breaks a longer sentence that contains it.
  for (const [ja, en] of [...pairs].sort((a, b) => b[0].length - a[0].length)) {
    if (!text.includes(ja)) { unused.push(ja); continue; }
    text = text.split(ja).join(en);
  }
  return { text, unused: unused.map(ja => `${file}: ${ja}`) };
}

/* Japanese left outside comments. Lines that only parse Japanese input are listed under "keep". */
function leftovers(text, keep = []) {
  for (const k of keep) text = text.split(k).join('');
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').split('\n')
    .filter(line => !/^\s*\/\//.test(line)).flatMap(line => line.match(/.{0,30}[ぁ-んァ-ヶ一-龥].{0,50}/g) || []);
}

/* The page lives one folder down and CSP forbids <base>, so site-relative addresses become root-relative. */
function rootRelative(text, translated) {
  return text
    .replace(/((?:src|href|srcset)=")(js\/[^"?]+)/g, (_, a, file) => a + (translated.has(file) ? '/en/' : '/') + file)
    .replace(/((?:src|href|srcset|action)=")(assets\/|manifest\.webmanifest|apple-touch-icon\.png|[a-z0-9-]+\.html|my-cinelva\/)/g, '$1/$2')
    .replace(/url\(assets\//g, 'url(/assets/')
    .replace(/(['"`])assets\//g, '$1/assets/')
    .replace(/(['"`])data\/(best10-candidates|movies|best10-manual-additions)/g, '$1/en/data/$2')
    .replace(/(['"`])js\/([a-z0-9-]+\.js)/g, (_, q, file) => q + (translated.has('js/' + file) ? '/en/js/' : '/js/') + file);
}

function buildSource(root) {
  const table = require(path.join(root, TRANSLATIONS));
  const files = {}, unused = [], untranslated = [];
  const translated = new Set(Object.keys(table.files).filter(f => f.startsWith('js/')));
  for (const [file, pairs] of Object.entries(table.files)) {
    let text = fs.readFileSync(path.join(root, file), 'utf8');
    if (file === PAGE) for (const js of DROPPED) text = text.replace(new RegExp(`<script src="${js.replace(/[.]/g, '\\.')}[^>]*></script>`), '');
    const out = applyPairs(text, pairs, file);
    unused.push(...out.unused);
    text = rootRelative(out.text, translated);
    untranslated.push(...leftovers(text, table.keep).map(l => `${file}: ${l}`));
    files[file] = text;
  }
  return { files, unused, untranslated };
}

/* English title per TMDB id: the fetched list when it exists, then English award listings, then Latin original titles. */
function englishTitles(root) {
  const fetched = readJson(root, 'data/best10-en.json', {}).films || {};
  const awards = new Map(), original = new Map(), shown = new Map();
  const put = (map, id, v) => { const t = latin(v); if (id && t && !map.has(id)) map.set(id, t); };
  const walk = o => {
    if (Array.isArray(o)) { o.forEach(walk); return; }
    if (!o || typeof o !== 'object') return;
    const id = idOf(o);
    if (id && ('title' in o || 'film_title' in o)) { put(awards, id, o.film_title); put(original, id, o.original_title); put(shown, id, o.title); }
    for (const v of Object.values(o)) if (v && typeof v === 'object') walk(v);
  };
  for (const name of ['awards', 'movies', 'theatrical', 'now_playing', 'discover-catalog', 'directors', 'release_history', 'streaming']) walk(readJson(root, `data/${name}.json`, {}));
  const dir = path.join(root, 'data/best10-candidates');
  for (const f of fs.readdirSync(dir).sort()) walk(readJson(dir, f, {}));
  return { get: id => latin(fetched[id]?.title) || awards.get(id) || original.get(id) || shown.get(id) || '', poster: id => (/^\/[\w-]+\.(?:jpg|jpeg|png|webp)$/i.test(fetched[id]?.poster || '') ? fetched[id].poster : ''), year: id => (/^\d{4}$/.test(String(fetched[id]?.year || '')) ? String(fetched[id].year) : '') };
}

function englishDirectors(root) {
  const map = new Map();
  for (const d of Object.values(readJson(root, 'data/directors.json', {}).directors || {})) {
    const aka = Array.isArray(d.also_known_as) ? d.also_known_as : Object.values(d.also_known_as || {});
    const name = latin(d.original_name) || aka.map(latin).find(Boolean);
    if (name) for (const ja of [d.name, d.nameJa]) if (ja) map.set(ja, name);
  }
  return map;
}

function buildData(root) {
  const titles = englishTitles(root), directors = englishDirectors(root);
  const available = readJson(root, 'data/availability.json', {}).movies || {}, facts = readJson(root, 'data/en-catalog.json', {}).films || {};
  const firstDirector = id => latin((facts[id]?.directors || [])[0]?.[1]);
  const convert = m => {
    const id = idOf(m), en = titles.get(id), poster = titles.poster(id), a = available[id] || {};
    const out = { id, tmdbId: id, title: en || m.title, ja: { title: m.title } };
    if (en) out.title_en = en;
    if (m.original_title) out.original_title = m.original_title;
    // TMDB's own release year, not the Japanese release: "Sinners" is a 2025 film outside Japan.
    const year = titles.year(id) || String(a.year || m.year || m.date || '').slice(0, 4);
    if (year) out.year = year;
    if (m.year && String(m.year) !== year) out.ja.year = m.year;
    if (poster) { out.poster = 'https://image.tmdb.org/t/p/w342' + poster; if (m.poster) out.ja.poster = m.poster; } else if (m.poster) out.poster = m.poster;
    if (m.director) { out.director = directors.get(m.director) || firstDirector(id) || m.director; if (out.director !== m.director) out.ja.director = m.director; }
    if (m.runtime) out.runtime = m.runtime;
    if (Array.isArray(m.aliases)) out.aliases = m.aliases;
    const votes = Math.max(Number(a.votes) || 0, Number(m.votes) || 0); if (votes) out.votes = votes;
    return out;
  };
  const index = readJson(root, 'data/best10-candidates.json', { years: [] });
  const byId = new Map();
  for (const y of index.years) for (const m of readJson(root, `data/best10-candidates/${y.year}.json`, {}).films || []) { const id = idOf(m); if (id && !byId.has(id)) byId.set(id, convert(m)); }
  const years = new Map();
  for (const f of byId.values()) { if (!years.has(f.year)) years.set(f.year, []); years.get(f.year).push(f); }
  // Films with an English title first. Past years go by TMDB votes; the current year keeps the page's own popularity order,
  // because a film released this month has few votes yet.
  const current = String(index.default_year), rank = new Map((readJson(root, `data/best10-candidates/${current}.json`, {}).films || []).map((m, i) => [idOf(m), i]));
  const place = f => (rank.has(f.id) ? rank.get(f.id) : Infinity), byVotes = (a, b) => (b.votes || 0) - (a.votes || 0);
  for (const [year, list] of years) list.sort((a, b) => (b.title_en ? 1 : 0) - (a.title_en ? 1 : 0) || (year === current && place(a) !== place(b) ? place(a) - place(b) : byVotes(a, b)));
  const listed = index.years.map(y => String(y.year)).filter(y => years.has(y));
  const catalog = (readJson(root, 'data/movies.json', {}).movies || []).filter(m => idOf(m) && m.title).map(convert);
  const manual = (readJson(root, 'data/best10-manual-additions.json', {}).films || []).filter(m => idOf(m) && m.title).map(convert);
  const names = {};
  for (const f of [...byId.values(), ...catalog, ...manual]) if (f.title_en) names[f.id] = f.ja.poster ? [f.title_en, f.poster.replace(/^.*\//, '/')] : [f.title_en];
  const all = [...byId.values()];
  return { index: { default_year: index.default_year, years: listed.map(y => ({ year: Number(y), count: years.get(y).length })) }, years: new Map(listed.map(y => [y, years.get(y)])), catalog, manual, names, coverage: { films: all.length, english: all.filter(f => f.title_en).length } };
}

function writeEnglishBest10(root, output) {
  if (!fs.existsSync(path.join(root, TRANSLATIONS))) return null; // partial checkouts in tests
  const src = buildSource(root), data = buildData(root), base = path.join(output, 'en');
  const write = (file, text) => { const to = path.join(base, file); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, text); };
  for (const [file, text] of Object.entries(src.files)) write(file, text);
  write('data/best10-candidates.json', JSON.stringify(data.index));
  for (const [year, films] of data.years) write(`data/best10-candidates/${year}.json`, JSON.stringify({ year: Number(year), films }));
  write('data/movies.json', JSON.stringify({ movies: data.catalog }));
  write('data/best10-manual-additions.json', JSON.stringify({ films: data.manual }));
  write('data/best10-names.json', JSON.stringify(data.names));
  return { untranslated: src.untranslated, unused: src.unused, coverage: data.coverage };
}

module.exports = { applyPairs, leftovers, rootRelative, buildSource, buildData, writeEnglishBest10, latin, JA };
if (require.main === module) {
  const r = buildSource(process.cwd());
  console.log(r.untranslated.join('\n')); console.log('unused', r.unused);
}
