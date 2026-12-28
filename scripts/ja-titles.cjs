'use strict';
// Puts Japanese titles on films our data lists only in another script (얼굴 -> 顔 -かお-), at publish time.
// Hand-checked titles win over data/ja-titles.json; a title that already has Japanese in it is never touched.
const fs = require('node:fs'), path = require('node:path');
const JAPANESE = /[\u3040-\u30ff\u4e00-\u9fff]/, OTHER_SCRIPT = /[\u0370-\u1dff\ua000-\ud7ff]/;
// Characters written only in simplified Chinese; same list as in scripts/build_ja_titles.py.
const CHINESE = /[们说话这对开关门见车马鸟鱼东乐师华从习书买仅众优伤传乡妈让谁谈赵钱铁长阳阴飞风龙齐决寻诀给济广庆运镖赛爱时间亲战场电贝剑军红绿蓝纪报约级维结绝续终练绍经织问题头颜颗额顾顿预领验骄骗银错锋锁镇镜闪闯闻阅队际陆陈险隐难]/, KANA = /[\u3040-\u30ff]/;
const needsTitle = title => typeof title === 'string' && !KANA.test(title) && (CHINESE.test(title) || OTHER_SCRIPT.test(title) && !JAPANESE.test(title));

function titleMap(root) {
  const read = name => { try { return JSON.parse(fs.readFileSync(path.join(root, 'data', name), 'utf8')); } catch { return {}; } };
  const map = new Map();
  // Literal translations come last: only for films without any Japanese or English title.
  for (const [id, row] of Object.entries(read('title-literal.json').films || {})) map.set(id, row.title);
  for (const [id, row] of Object.entries(read('ja-titles.json').films || {})) if (row.title || row.en) map.set(id, row.title || row.en); // English until a Japanese title exists.
  for (const row of read('manual-theatrical.json').movies || []) if (row.title_hint) map.set(String(row.id), row.title_hint);
  for (const row of read('best10-manual-additions.json').films || []) map.set(String(row.tmdbId), row.title);
  return map;
}

// Chinese titles in plain kanji (無間道) are recognised by the exact title they were collected for.
const collectedFrom = root => { try { return new Map(Object.entries(JSON.parse(fs.readFileSync(path.join(root, 'data/ja-titles.json'), 'utf8')).films).filter(([, row]) => row.from).map(([id, row]) => [id, row.from])); } catch { return new Map(); } };

/* Changes the rows in place and returns how many titles were replaced. The old title stays searchable as original_title. */
const FOREIGN = /[\u0370-\u1dff\ua000-\ud7ff]/;
/* 김태용 -> キム・テヨン in the director and cast of a row. */
function localizeNames(node, names) {
  if (typeof node.director === 'string' && FOREIGN.test(node.director)) node.director = node.director.split(/([,、]\s*)/).map(name => names.get(name) || name).join('');
  for (const role of ['cast', 'directors']) if (Array.isArray(node[role]) && node[role].some(name => typeof name === 'string' && FOREIGN.test(name))) node[role] = node[role].map(name => names.get(name) || name);
}

function localize(node, map, found, key = '', from = new Map(), names = null) {
  let count = 0;
  if (Array.isArray(node)) { for (const value of node) count += localize(value, map, found, key, from, names); return count; }
  if (!node || typeof node !== 'object') return 0;
  if (names) localizeNames(node, names);
  const id = String(node.tmdbId || node.tmdb_id || node.id || key);
  const title = node.title && (needsTitle(node.title) || from.get(id) === node.title) && map.get(id);
  if (title) { if (!node.original_title) node.original_title = node.title; node.title = title; count++; found?.push({ id: key, ...node }); }
  for (const [name, value] of Object.entries(node)) if (value && typeof value === 'object') count += localize(value, map, found, name, from, names);
  return count;
}

// Posters in another script -> the readable stand-in shown until a Japanese one is registered.
function posterMap(root) {
  const read = name => { try { return JSON.parse(fs.readFileSync(path.join(root, 'data', name), 'utf8')); } catch { return {}; } };
  return new Map([...Object.values(read('poster-swaps.json').films || {}).flatMap(Object.entries), ...Object.entries(read('poster-ja.json').interim || {})]);
}

function writeJapaneseTitles(root, output) {
  const posters = posterMap(root), from = collectedFrom(root);
  let names = new Map(); try { names = new Map(Object.entries(JSON.parse(fs.readFileSync(path.join(root, 'data/person-names.json'), 'utf8')).names)); } catch {}
  const map = titleMap(root), dir = path.join(output, 'data'), found = []; let count = 0;
  if (!map.size) return 0;
  for (const name of fs.readdirSync(dir, { recursive: true }).map(String)) {
    if (!name.endsWith('.json') || /^(ja-titles|manual-theatrical|poster-ja|poster-swaps|person-names|person-names-manual|title-literal|director_name_readings)\.json$/.test(name)) continue;
    const file = path.join(dir, name), source = fs.readFileSync(file, 'utf8');
    // The poster quiz keeps the famous poster chosen for each film.
    const text = /quiz/.test(name) ? source : source.replace(/\/[\w-]{20,}\.(?:jpg|png|webp)/g, poster => posters.get(poster) || poster);
    if (text !== source) fs.writeFileSync(file, text);
    const data = JSON.parse(text), before = JSON.stringify(data), changed = localize(data, map, found, '', from, names);
    if (changed || JSON.stringify(data) !== before) { fs.writeFileSync(file, JSON.stringify(data)); count += changed; }
  }
  // The header search answers from this list, because TMDB's own search does not know most of these titles.
  const films = new Map();
  for (const row of found) {
    const id = Number(row.tmdbId || row.tmdb_id || row.id), film = films.get(id) || { id };
    for (const key of ['title', 'original_title', 'year', 'poster', 'director', 'votes']) if (!film[key] && row[key]) film[key] = row[key];
    films.set(id, film);
  }
  fs.writeFileSync(path.join(dir, 'search-ja-titles.json'), JSON.stringify({ films: [...films.values()].filter(film => film.poster) }));
  return count;
}
module.exports = { posterMap, needsTitle, titleMap, localize, writeJapaneseTitles };
