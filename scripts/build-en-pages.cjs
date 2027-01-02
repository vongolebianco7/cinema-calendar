'use strict';
// Publishes the English site under <output>/en from the Japanese pages: same HTML and scripts, English text.
// Wording lives in i18n/en-pages.json (phrases, ¤ marks a value) and i18n/en-data.json (names in data files);
// js/cinelva-en.js swaps text the scripts draw later. My Best 10 has its own builder (build-en-best10.cjs).
const fs = require('node:fs'), path = require('node:path');
const { create, styleText, JA } = require('../js/cinelva-en.js');
const SHOWN = /[ぁ-んァ-ヶ一-龥々（）、。：｜「」『』・／]/;
const ORIGIN = 'https://cinelva.app';
/* The owner's screens stay Japanese. My Best 10 is built separately. */
const EXCLUDED = new Set(['admin-feedback.html', 'my-best10.html']);
/* The few places where a script reads back the text it has shown. */
const PATCHES = {
  'cinelva-movie-identity.js': [['/\\d+\\s*分/', '/\\d+\\s*(?:分|min)/']],
  'cinelva-format-guide.js': [["/^Dolby/.test(label) ? ' ' : '対応の劇場 '", "' '"], ["n + '館 →'", "n + ' cinemas →'"]],
  /* Visitors type English: match and sort by the title they see. */
  'cinelva-records-page.js': [['[item.title, item.original_title, item.originalTitle, item.director].some(', '[item.title, item.original_title, item.originalTitle, item.director, EN(item.title), EN(item.director)].some(']],
  'cinelva-search-rank.js': [['const titles=m=>[m.title,', 'const titles=m=>[EN(m.title||m.name),m.title,']],
  'movie-grid-sort.js': [['return {title,year', 'return {title:EN(title),year']],
  /* The listings are for Japan; readers abroad need to know before they plan around them. */
  'index.html': [['<h1>映画カレンダー</h1>', '<style>/* English labels are longer: two lines instead of a cut word. */html body .heroAction{white-space:normal!important}</style><h1>映画カレンダー</h1><div class="jpOnly enFor">Cinema and streaming dates for <span data-region-choice></span><span>TV listings are for Japan.</span></div>']],
  'discover.html': [['<h1>映画作品を探す</h1>', '<h1>映画作品を探す</h1><div class="jpOnly enFor">Cinemas and streaming for <span data-region-choice></span></div>']],
  /* The original title beside the English one only when they differ. */
  'experience.html': [['normalizeSearchText(original)!==normalizeSearchText(title)', 'normalizeSearchText(EN(original))!==normalizeSearchText(EN(title))']],
  'events.html': [['<h1>上映イベント</h1>', '<h1>上映イベント（日本）</h1>']],
  'theaters.html': [['[t.name,t.prefecture,t.municipality,t.address]', '[t.name,t.prefecture,t.municipality,t.address,EN(t.name),EN(t.prefecture)]'],
    /* Street addresses are only in Japanese: show the prefecture and the city. */
    ["const place=([t.prefecture,t.municipality,t.address].filter(Boolean).join(' ')", `const city=[t.municipality,t.address].map(x=>String(x||'').replace(/^(?:〒?[\\d-]+\\s*)?(?:北海道|東京都|京都府|大阪府|[^\\s\\d]{2,3}県)?\\s*/,'').match(/^(?:[^\\d\\s]{1,5}?市|[^\\d\\s]{1,4}?区|[^\\d\\s]{1,7}?[町村])/)).find(Boolean);const place=([t.prefecture,city?city[0]:t.municipality&&!/\\d/.test(t.municipality)?t.municipality:''].filter(Boolean).join(' ')`],
    ['<h1>映画館を探す</h1>', '<h1>映画館を探す</h1><p class="jpOnly">This page covers cinemas in Japan only. Prices are in Japanese yen.</p>']],
};
/* Services of the United States, where the pages list those of Japan. CinelvaRegion is set by js/cinelva-en.js. */
const US_SERVICES = ['Netflix', 'Prime Video', 'Disney+', 'HBO Max', 'Hulu', 'Apple TV+', 'Peacock', 'Paramount+'];
const US_MORE = '"HBO Max":["HBO Max","hbo"],"Peacock":["Peacock","peacock"],"Paramount+":["Paramount+","paramount"],"Apple TV+":["Apple TV+","appletv"]';
const IN_US = 'window.CinelvaRegion==="US"';
const US_PATCHES = {
  'rankings.html': [["((m.date||m.year)?'日本公開 '", "(m.us?'Released '+m.year:(m.date||m.year)?'日本公開 '"]],
  'index.html': [["const serviceTags=[...cardGroup.services,...svcExtra]", "const serviceTags=[...cardGroup.services,...svcExtra].filter((n,i,all)=>n!=='Digital release'||all.length===1)"],
    ['const STREAMING_SERVICES=[', `const STREAMING_SERVICES=${IN_US}?${JSON.stringify(US_SERVICES)}:[`],
    ['"Netflix":"#b51f1f","Prime Video":"#2385c7",', '"HBO Max":"#5a3fc0","Peacock":"#b98a1d","Paramount+":"#1f62d0","Digital release":"#7d8796","Netflix":"#b51f1f","Prime Video":"#2385c7",']],
  'discover.html': [['const SHELF_SERVICES=[', `const SHELF_SERVICES=${IN_US}?[["Netflix","netflix",/^Netflix/],["Prime","prime",/^Prime Video$/],["HBO Max","hbo",/^HBO Max$/],["Hulu","hulu",/^Hulu$/],["Disney+","disney",/^Disney\\+$/]]:[`],
    ["dateLabel=date?(", "dateLabel=date&&m.us_release?'US release '+date.replaceAll('-','/'):date?("]],
  'cinelva-watch-now.js': [['const TARGETS=[', `const TARGETS=${IN_US}?${JSON.stringify([...US_SERVICES, 'Starz', 'MUBI', 'Criterion Channel', 'Tubi', 'Pluto TV', 'The Roku Channel'])}:[`],
    ['aliases[target](name)', `(${IN_US}?name===target:aliases[target](name))`], ['const MAIN_CHIPS={', `const MAIN_CHIPS={${US_MORE},`]],
  'cinelva-service-tags.js': [['const MAIN={', `const MAIN={${US_MORE},`], ['.svcTag.netflix{', '.svcTag.hbo{background:#5a3fc0}.svcTag.peacock{background:#8a6410}.svcTag.paramount{background:#1f62d0}.svcTag.appletv{background:#3a3a3c}.svcTag.netflix{']],
  'cinelva-now-playing.js': [["data.region!=='JP'", "!['JP','US'].includes(data.region)"]],
  'cinelva-quick-rate.js': [["const streamingOptions=['Netflix',", "const streamingOptions=['HBO Max','Peacock','Paramount+','Netflix',"]],
  'search.html': [['<h3>視聴可能なサービス</h3>', `<h3>'+(${IN_US}?"Where to watch in the United States":"Where to watch in Japan")+'</h3>`], ['function movieDateLabel(m){', 'function movieDateLabel(m){if(m.us_release)return m.us_release===1?"US release date":m.us_release;'],
    [",query=encodeURIComponent(title);", ",query=encodeURIComponent(EN(title));"], ["const providers={", `const providers=${IN_US}?{'Netflix':['https://www.netflix.com/search?q=',true],'Prime Video':['https://www.amazon.com/s?i=instant-video&k=',true],'Amazon Video':['https://www.amazon.com/s?i=instant-video&k=',true],'Disney+':['https://www.disneyplus.com/',false],'HBO Max':['https://www.hbomax.com/',false],'Hulu':['https://www.hulu.com/search?q=',true],'Apple TV+':['https://tv.apple.com/us/search?term=',true],'Apple TV Store':['https://tv.apple.com/us/search?term=',true],'Peacock':['https://www.peacocktv.com/',false],'Paramount+':['https://www.paramountplus.com/',false],'YouTube':['https://www.youtube.com/results?search_query=',true],'Tubi':['https://tubitv.com/search/',true]}:{`]],
};
const HELPER = 'window.CinelvaEn.translate';
/* EN(…) in a patch stands for the English wording; title order follows the English titles too. */
/* A patch that no longer fits is skipped, so a change to a Japanese page can never stop its release; the test reports it. */
const staleParts = new Set();
const patch = (file, text) => {
  for (const [from, to] of [...(PATCHES[file] || []), ...(US_PATCHES[file] || [])]) { if (!text.includes(from)) { staleParts.add(`${file}: ${from}`); continue; } text = text.split(from).join(to); }
  return text.replace(/\ba\.title\.localeCompare\(b\.title(?:,\s*["']ja["'])?\)/g, `EN(a.title).localeCompare(EN(b.title),"en")`).replace(/\bEN\((?=[^)])/g, `${HELPER}(`);
};
const readJson = (root, name, fallback) => { try { return JSON.parse(fs.readFileSync(path.join(root, name), 'utf8')); } catch { return fallback; } };
const latin = v => (typeof v === 'string' && v.trim() && !/[^\x00-\u024f\u1e00-\u1eff\u2010-\u2030\u2150-\u218f]/.test(v) ? v.trim() : '');
const idOf = m => { const v = Number(m && (m.tmdb_id || m.tmdbId || m.id)); return Number.isSafeInteger(v) && v > 0 ? String(v) : ''; };
const decode = s => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, '\u00a0').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const encode = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\u00a0/g, '&nbsp;');

const pageFiles = root => [...fs.readdirSync(root).filter(f => f.endsWith('.html') && !EXCLUDED.has(f)), ...['index.html', 'watchlist.html'].map(f => 'my-cinelva/' + f).filter(f => fs.existsSync(path.join(root, f)))];
const cleanName = file => file.replace(/\.html$/, '').replace(/(^|\/)index$/, '') ;
const dictionary = root => [...readJson(root, 'i18n/en-pages.json', []), ...readJson(root, 'i18n/en-data.json', [])];

/* Pages and scripts sit one folder deeper: shared files keep their root address. */
const sharedPaths = text => text.replace(/(["'`(=])(?:\.\.\/|\.\/)?(data|assets|js)\/(?=[\w$-])/g, '$1/$2/')
  .replace(/(["'`])(?:\.\.\/)?(manifest\.webmanifest|apple-touch-icon\.png|favicon\.svg|icon-\d+\.png)/g, '$1/$2');

function translateHtml(html, t, changedScripts) {
  // Scripts keep their Japanese (it is compared with data); only their file addresses change.
  return html.split(/(<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<!--[\s\S]*?-->)/g).map(part => {
    if (/^<!--/.test(part)) return part;
    if (/^<style/.test(part)) return sharedPaths(styleText(part, t));
    if (/^<script/.test(part)) {
      if (/cinelva-phrase-break\.js/.test(part)) return '';
      if (/application\/ld\+json/.test(part)) return part.replace(/"((?:[^"\\]|\\.)*)"/g, (all, v) => (JA.test(v) ? JSON.stringify(t(JSON.parse('"' + v + '"'))) : all));
      return sharedPaths(part).replace(/src="\/js\/([\w-]+\.js)/g, (all, f) => (changedScripts.has(f) ? `src="/en/js/${f}` : all));
    }
    return part.replace(/<\/[^>]+>|<([a-z][\w-]*)((?:\s+[^\s=>"']+(?:=(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|([^<]+)/gi, (all, tag, attributes, close, words) => {
      if (all.startsWith('</')) return all;
      if (words !== undefined) return SHOWN.test(words) ? encode(t(decode(words))) : words;
      const isMeta = /^meta$/i.test(tag);
      let out = attributes.replace(/([\w:-]+)=("[^"]*"|'[^']*')/g, (a, key, value) => {
        const v = decode(value.slice(1, -1));
        if (/^(aria-label|placeholder|title|alt|label|data-label|data-badge)$/.test(key) || (isMeta && key === 'content')) return SHOWN.test(v) ? `${key}="${encode(t(v)).replace(/"/g, '&quot;')}"` : a;
        return a;
      });
      return sharedPaths('<' + tag + out + (close ? ' /' : '') + '>');
    });
  }).join('')
    /* An option without a value uses its text as the value; keep the Japanese one the scripts compare with. */
    ;
}

function keepOptionValues(html) {
  return html.replace(/<option((?:\s+[^>]*)?)>([^<]*[ぁ-んァ-ヶ一-龥][^<]*)<\/option>/g, (all, attributes, label) => (/\svalue=/.test(attributes) ? all : `<option${attributes} value="${label.trim().replace(/"/g, '&quot;')}">${label}</option>`));
}

/* A shared quiz link shows what the quiz is, not only the logo. */
const SHARE_CARDS = { 'poster-quiz': 'og-poster-quiz-en.png', 'chain-quiz': 'og-chain-quiz-en.png', 'house-diagnosis': 'og-house-quiz-en.png' };
function shareCard(name, html, en) {
  const card = SHARE_CARDS[name];
  if (!card) return html;
  const image = `${ORIGIN}/assets/${card}`, title = (html.match(/<title>([^<]*)/) || [])[1] || 'Cinelva', text = (html.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '';
  html = html.replace(/<meta (?:property|name)="(?:og:(?:title|description|url|image|image:\w+)|twitter:(?:title|description|image))"[^>]*>/g, '');
  const tags = `<meta property="og:title" content="${title}"><meta property="og:description" content="${text}"><meta property="og:url" content="${ORIGIN}${en}"><meta property="og:image" content="${image}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:image" content="${image}">`;
  return html.replace(/<\/title>/, `</title>${tags}`);
}

function renderPage(file, html, t, changedScripts) {
  const name = cleanName(file), url = `/${name}`, en = `/en/${name}`;
  html = translateHtml(keepOptionValues(patch(file, html)), t, changedScripts);
  html = html.replace(/chain-quiz-card\.webp/g, 'chain-quiz-card-en.webp');
  html = html.replace(/<html([^>]*?)\slang="ja"/, '<html$1 lang="en"').replace(/<html([^>]*?)lang="ja"/, '<html$1lang="en"');
  html = html.replace(/<link rel="(?:canonical|alternate)"[^>]*>/g, '');
  html = html.replace(/(<meta property="og:url" content=")[^"]*"/, `$1${ORIGIN}${en}"`);
  html = shareCard(name, html, en);
  const head = `<link rel="canonical" href="${ORIGIN}${en}"><link rel="alternate" hreflang="ja" href="${ORIGIN}${url}"><link rel="alternate" hreflang="en" href="${ORIGIN}${en}">`
    + '<script src="/en/js/cinelva-en-dict.js"></script><script src="/js/cinelva-en.js?v=20270102-reviews"></script>';
  // Before every other script, so nothing is drawn untranslated.
  const at = html.search(/<script\b(?![^>]*ld\+json)/);
  const headEnd = html.search(/<\/head>/i), spot = at >= 0 && (headEnd < 0 || at < headEnd) ? at : headEnd;
  html = html.slice(0, spot) + head + html.slice(spot);
  return html.replace("card.querySelector('h3')?.textContent === movie.title", "card.querySelector('h3')?.textContent === window.CinelvaEn.translate(movie.title)");
}

/* Japanese → English names of films and people, from the data the pages already use. */
function collectNames(root) {
  const catalog = readJson(root, 'data/en-catalog.json', {}).films || {}, best10 = readJson(root, 'data/best10-en.json', {}).films || {};
  const titles = new Map(), people = new Map(), posters = new Map(), mainPosters = new Set(), core = new Set(), openings = {};
  const film = id => catalog[id] || best10[id] || {};
  const person = new Map(Object.entries(readJson(root, 'data/chain-quiz-cast.json', {}).people || {}));
  const directors = readJson(root, 'data/directors.json', {}).directors || {};
  for (const d of Object.values(directors)) if (d && d.id && !person.has(String(d.id))) person.set(String(d.id), d.nameJa || d.name);
  const vote = (map, ja, en, weight) => { ja = String(ja || '').replace(/\s+/g, ' ').trim(); en = latin(en); if (!ja || !en || !JA.test(ja)) return; const all = map.get(ja) || new Map(); all.set(en, (all.get(en) || 0) + weight); map.set(ja, all); };
  for (const d of Object.values(directors)) if (d) { const other = Array.isArray(d.also_known_as) ? d.also_known_as : []; for (const ja of [d.name, d.nameJa]) vote(people, ja, latin(d.original_name) || other.map(latin).find(Boolean), 100); }
  for (const f of Object.values(catalog)) for (const [id, en] of [...(f.directors || []), ...(f.cast || [])]) vote(people, person.get(String(id)), en, 50);
  const walk = (node, main) => {
    if (Array.isArray(node)) { for (const x of node) walk(x, main); return; }
    if (!node || typeof node !== 'object') return;
    /* What the calendar lists goes into the names that load first, with or without a film number, so no Japanese title shows before the English one. */
    if (main) for (const ja of [node.title, node.display_title, node.film_title, node.program, node.director]) if (typeof ja === 'string' && JA.test(ja)) core.add(ja.replace(/\s+/g, ' ').trim());
    const id = idOf(node), f = id && film(id);
    if (f) {
      const en = f.title || latin(node.film_title) || latin(node.original_title), weight = 1 + Math.log10(1 + (Number(node.votes) || 0));
      for (const ja of [node.title, node.display_title, node.film_title]) { vote(titles, ja, en, weight); if (main && ja) core.add(String(ja).replace(/\s+/g, ' ').trim()); }
      if (typeof node.overview === 'string' && JA.test(node.overview)) openings[node.overview.replace(/\s+/g, ' ').trim().slice(0, 24)] = Number(id);
      // Cast lists keep billing order, so names pair up when both lists agree on length or on a known person.
      const cast = f.cast || [];
      if (Array.isArray(node.cast) && node.cast.length && cast.length >= Math.min(node.cast.length, 10)) node.cast.slice(0, 10).forEach((ja, i) => { if (typeof ja === 'string') { vote(people, ja, cast[i][1], 1); if (main) core.add(ja.trim()); } });
      if (typeof node.director === 'string' && (f.directors || []).length === 1) { vote(people, node.director, f.directors[0][1], 5); if (main) core.add(node.director.trim()); }
      const poster = String(node.poster || '').replace(/^.*\//, '/'); if (f.poster && /^\/[\w-]+\.\w+$/.test(poster) && poster !== f.poster) { posters.set(poster, f.poster); if (main) mainPosters.add(poster); }
    }
    for (const v of Object.values(node)) if (v && typeof v === 'object') walk(v, main);
  };
  const MAIN = ['movies', 'theatrical', 'now_playing', 'streaming', 'streaming-official-current', 'tv', 'special_screenings', 'revival_screenings', 'outdoor-events', 'events', 'discover-catalog', 'boxoffice-current'];
  const dir = path.join(root, 'data');
  const files = fs.readdirSync(dir, { recursive: true }).map(String).filter(f => f.endsWith('.json') && !/^(best10-en|en-catalog|en-crew)\.json$/.test(f)).sort();
  for (const f of files) { const data = readJson(dir, f, null); walk(data, MAIN.includes(f.replace(/\.json$/, ''))); }
  /* Well-known films open the rankings and the lists of films to watch: their titles load first too. */
  const famous = node => { if (Array.isArray(node)) node.forEach(famous); else if (node && typeof node === 'object') { if (typeof node.title === 'string' && JA.test(node.title) && Number(node.votes) >= 8000) core.add(node.title.replace(/\s+/g, ' ').trim()); else Object.values(node).forEach(famous); } };
  for (const f of ['rankings', 'availability', 'discover-catalog']) famous(readJson(root, `data/${f}.json`, {}));
  for (const row of readJson(root, 'data/poster-quiz-titles.json', {}).titles || []) vote(titles, row[1], film(String(row[0])).title, 1);
  for (const [id, a] of Object.entries(readJson(root, 'data/availability.json', {}).movies || {})) vote(titles, a.title, film(id).title, 1);
  const best = map => new Map([...map].map(([ja, all]) => [ja, [...all].sort((a, b) => b[1] - a[1])[0][0]]));
  /* Names without an official English form in the data: our own wording, used only until TMDB has one. Where the reading of a
     person's or a cinema's name could not be confirmed it stays in Japanese rather than being guessed. */
  const own = readJson(root, 'i18n/en-names.json', {}), fill = (map, rows) => { for (const [ja, en] of rows || []) { const k = ja.replace(/\s+/g, ' ').trim(); if (!map.has(k)) map.set(k, en); } return map; };
  return { titles: fill(best(titles), own.titles), people: fill(fill(fill(best(people), own.people), own.places), own.cinemas), posters, mainPosters, core, openings, catalog, best10 };
}

/* The settings map names its films by their place in the list, so each carries its own English title and poster (two films may
   share a Japanese title). One file for every 250 films, one for every 256th town, and the titles alone for the search. */
function writeMapTitles(root, write, names) {
  const map = readJson(root, 'data/movie-map.json', null), more = readJson(root, 'data/movie-map-en.json', {}).films || {};
  if (!map) return;
  const english = ([id, title, , poster]) => {
    const f = names.catalog[id]?.title ? names.catalog[id] : names.best10[id]?.title ? names.best10[id] : { title: more[id]?.[0], poster: more[id]?.[1] };
    const own = f.title || '', art = f.poster && f.poster !== poster ? f.poster : '';
    return art ? [own, art] : own && own !== title ? [own] : null;
  };
  const titles = [], covers = {};
  for (let k = 0; k * map.part < map.count; k++) {
    const part = {};
    readJson(root, `data/movie-map-films/${k}.json`, { films: [] }).films.forEach((film, i) => { const n = k * map.part + i, row = english(film); titles[n] = row?.[0] || ''; if (row) { part[n] = row; if (row[1]) covers[n] = row[1]; } });
    write(`data/movie-map-en/part-${k}.json`, JSON.stringify(part));
  }
  const towns = Array.from({ length: 256 }, () => ({}));
  map.places.forEach((_, index) => { for (const [n, ...film] of readJson(root, `data/movie-map-places/${index}.json`, { films: [] }).films) { const row = english(film); if (row) towns[index % 256][n] = row; } });
  towns.forEach((rows, k) => write(`data/movie-map-en/place-${k}.json`, JSON.stringify(rows)));
  for (let k = 0; k * map.titles < map.count; k++) write(`data/movie-map-en/titles-${k}.json`, JSON.stringify(Array.from({ length: Math.min(map.titles, map.count - k * map.titles) }, (_, i) => titles[k * map.titles + i] || '')));
  // The posters on the globe itself: the few of the first view, then those of every town and decade.
  const only = all => Object.fromEntries(Object.keys(all).filter(n => covers[n]).map(n => [n, covers[n]]));
  write('data/movie-map-en/covers-first.json', JSON.stringify(only(map.covers)));
  const eras = path.join(root, 'data/movie-map-eras'), ofEras = (fs.existsSync(eras) ? fs.readdirSync(eras) : []).map(f => readJson(eras, f, {}).covers);
  write('data/movie-map-en/covers-all.json', JSON.stringify(only(Object.assign({}, readJson(root, 'data/movie-map-covers.json', {}), ...ofEras))));
}

function writeEnglishPages(root, output) {
  if (!fs.existsSync(path.join(root, 'i18n/en-pages.json'))) return null; // partial checkouts in tests
  const dict = dictionary(root), engine = create(dict), names = collectNames(root), base = path.join(output, 'en');
  for (const map of [names.titles, names.people]) for (const [ja, en] of map) engine.learn(ja, en);
  const write = (file, text) => { const to = path.join(base, file); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, text); };
  const changed = new Set();
  for (const f of fs.readdirSync(path.join(root, 'js')).filter(f => f.endsWith('.js') && f !== 'cinelva-en.js')) {
    if (fs.existsSync(path.join(base, 'js', f))) { changed.add(f); continue; } // already English, from the My Best 10 builder
    const src = fs.readFileSync(path.join(root, 'js', f), 'utf8');
    // Addresses relative to the page become root addresses.
    let text = src.replace(/(["'`])(data|assets|js)\/(?=[\w$-])/g, '$1/$2/');
    text = patch(f, text);
write('js/' + f, text.replace(/(["'`])\.\.\/(data|assets|js)\//g, '$1/$2/')); changed.add(f);
  }
  const pages = pageFiles(root), missing = [];
  for (const file of pages) {
    const html = renderPage(file, fs.readFileSync(path.join(root, file), 'utf8'), engine.translate, changed);
    write(file, html);
    const visible = html.replace(/<(script|style)\b[\s\S]*?<\/\1>|<!--[\s\S]*?-->/g, '');
    for (const m of visible.matchAll(/[^<>"]*[ぁ-んァ-ヶ一-龥][^<>"]*/g)) missing.push(`${file}: ${m[0].trim()}`);
  }
  const list = [...pages.map(cleanName).map(n => n || 'index'), 'my-best10', 'my-cinelva'];
  write('js/cinelva-en-dict.js', `window.CINELVA_EN_PAGES=${JSON.stringify([...new Set(list)])};window.CINELVA_EN_DICT=${JSON.stringify(dict)};\n`);
  const all = new Map([...names.people, ...names.titles]), first = {}, rest = {};
  /* One title can be typed in two widths (Ｘ, X): either spelling puts it in the first file. */
  const loose = ja => ja.normalize('NFKC').replace(/\s+/g, '').toLowerCase(), wanted = new Set([...names.core].map(loose));
  for (const [ja, en] of all) (wanted.has(loose(ja)) ? first : rest)[ja] = en;
  write('data/names.json', JSON.stringify({ names: first })); write('data/openings.json', JSON.stringify(names.openings)); write('data/names-more.json', JSON.stringify({ names: rest }));
  /* The quiz compares typed answers with titles, so its two files carry the English ones. */
  const titled = id => (names.catalog[id] || names.best10[id] || {}).title;
  const quizTitles = readJson(root, 'data/poster-quiz-titles.json', null), quizFilms = readJson(root, 'data/poster-quiz-catalog.json', null);
  if (quizTitles) write('data/poster-quiz-titles.json', JSON.stringify({ ...quizTitles, titles: quizTitles.titles.map(r => [r[0], titled(r[0]) || r[1], ...r.slice(2)]) }));
  if (quizFilms) write('data/poster-quiz-catalog.json', JSON.stringify(quizFilms, (k, v) => (v && v.tmdbId && v.title ? { ...v, title: titled(v.tmdbId) || v.title } : v)));
  const quiz = new Set(); for (const f of ['poster-quiz-catalog', 'chain-quiz-game', 'diagnosis-film-pool']) for (const m of JSON.stringify(readJson(root, `data/${f}.json`, {})).matchAll(/\/([\w-]+\.(?:jpg|png|webp))/g)) quiz.add('/' + m[1]);
  /* English posters, by the first 8 characters of the file a Japanese page shows: one file for the lists people open first,
     one each for the quizzes and rankings, and 64 small parts for everything else (js/cinelva-en.js reads them). */
  const pairs = keep => ({ posters: Object.fromEntries([...names.posters].filter(([p]) => keep(p)).map(([ja, en]) => [ja.slice(1, 9), en.slice(1)])) });
  const ranked = new Set(); for (const f of ['rankings', 'rankings_year', 'boxoffice', 'boxoffice-current', 'awards']) for (const m of JSON.stringify(readJson(root, `data/${f}.json`, {})).matchAll(/\/([\w-]+\.(?:jpg|png|webp))/g)) ranked.add('/' + m[1]);
  write('data/posters.json', JSON.stringify(pairs(p => names.mainPosters.has(p))));
  write('data/quiz-posters.json', JSON.stringify(pairs(p => quiz.has(p) && !names.mainPosters.has(p))));
  write('data/ranking-posters.json', JSON.stringify(pairs(p => ranked.has(p) && !names.mainPosters.has(p))));
  const parts = Array.from({ length: 64 }, () => ({})); for (const [ja, en] of names.posters) parts[ja.charCodeAt(1) * 31 + ja.charCodeAt(2) & 63][ja.slice(1, 9)] = en.slice(1);
  parts.forEach((part, i) => write(`data/posters/${i}.json`, JSON.stringify(part)));
  /* c, d and w: cast, directors and other crew as [person, name]; u: the day the film opened in the United States. */
  const crew = readJson(root, 'data/en-crew.json', {}), crewOf = id => (crew.films?.[id] || []).slice(1).filter(p => crew.people[p]).map(p => [p, crew.people[p]]);
  const shards = Array.from({ length: 64 }, () => ({}));
  for (const [id, f] of Object.entries(names.catalog)) if (f.overview || f.cast) shards[Number(id) % 64][id] = { ...(crew.films?.[id]?.[0] ? { u: crew.films[id][0] } : {}), ...(crewOf(id).length ? { w: crewOf(id) } : {}), t: f.title || '', ...(f.poster ? { p: f.poster } : {}), ...(f.overview ? { o: f.overview } : {}), ...(f.directors ? { d: f.directors } : {}), ...(f.cast ? { c: f.cast } : {}) };
  shards.forEach((s, i) => write(`data/film/${i}.json`, JSON.stringify(s)));
  writeMapTitles(root, write, names);
  return { pages: pages.length, missing, names: all.size, translate: engine.translate, html: h => translateHtml(h, engine.translate, changed), film: id => names.catalog[id] || names.best10[id] || {} };
}
const stalePatches = root => { staleParts.clear(); for (const f of new Set([...Object.keys(PATCHES), ...Object.keys(US_PATCHES)])) patch(f, fs.readFileSync(path.join(root, f.endsWith('.html') ? f : 'js/' + f), 'utf8').replace(/(["'`])(data|assets|js)\/(?=[\w$-])/g, '$1/$2/')); return [...staleParts]; };
module.exports = { stalePatches, writeEnglishPages, writeMapTitles, translateHtml, renderPage, pageFiles, cleanName, dictionary, collectNames };
