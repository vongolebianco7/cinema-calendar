/* English pages (/en/) only. The Japanese pages, their scripts and all stored records stay exactly as they are; this layer
   swaps the text a visitor sees. Order: known phrase, film or person name, date, phrase with values, then parts of a list.
   Also used by scripts/build-en-pages.cjs, so the published HTML is already English before any script runs. */
(function (root) {
  'use strict';
  const FULL = /[（）、。：｜「」『』・／〜～]/;
  const JA = /[ぁ-んァ-ヶ一-龥々]/;
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const DAYS = { 日: 'Sun', 月: 'Mon', 火: 'Tue', 水: 'Wed', 木: 'Thu', 金: 'Fri', 土: 'Sat' };
  const squash = s => s.replace(/\s+/g, ' ').trim();
  /* Titles are typed in different widths (ナンバー２, ･, ～): compare them in one form. */
  const nameKey = s => squash(s).normalize('NFKC').replace(/[〜～∼]/g, '~').replace(/[－―—–]/g, '-').replace(/[‘’]/g, "'").replace(/\s+/g, '').toLowerCase();
  /* "1 movies" and similar. */
  const singular = s => s.replace(/(^|[^\d.,/])1 (movies|films|days|cinemas|records|reviews|votes|weeks|items|categories|results|chains|themes|matches|sources)\b/g,
    (_, a, w) => a + '1 ' + (w === 'movies' ? 'movie' : w === 'categories' ? 'category' : w === 'matches' ? 'match' : w.slice(0, -1)));

  function create(dict) {
    const exact = new Map(), patterns = [], names = new Map(), longText = new Map(), cache = new Map();
    for (const [ja, en, plain] of dict || []) { // plain: used when a value has no English
      if (!ja.includes('¤')) { exact.set(squash(ja), en); continue; }
      const parts = squash(ja).split('¤'), weight = parts.join('').length;
      /* A value in front of a counter (本, 年, 分 …) has to end in a digit: 日本語 is not "日" + 本 + "語". */
      const body = parts.map((p, i) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + (i === parts.length - 1 ? '' : /^[本年月分件館人円位日票回個]/.test(parts[i + 1]) ? '([\\s\\S]*?\\d)' : '([\\s\\S]*?)')).join('');
      patterns.push({ re: new RegExp('^' + body + '$'), en, plain, weight, key: parts.reduce((a, b) => (b.length > a.length ? b : a), '') });
    }
    patterns.sort((a, b) => b.weight - a.weight);
    const day = (m, d) => !MONTHS[m - 1] ? m + '/' + d : MONTHS[m - 1].slice(0, 3) + ' ' + Number(d);
    /* 億 is 100 million: 407.5億円 is ¥40.75B. */
    const yen = oku => oku >= 10 ? '¥' + Number((oku / 10).toFixed(2)) + 'B' : '¥' + Math.round(oku * 100) + 'M';
    const numbers = s => s.replace(/（([月火水木金土日])）/g, (_, w) => ' (' + DAYS[w] + ')')
      .replace(/(\d{4})年\s*(\d{1,2})月\s*(\d{1,2})日/g, (_, y, m, d) => day(m, d) + ', ' + y)
      .replace(/(\d{4})年\s*(\d{1,2})月/g, (_, y, m) => MONTHS[m - 1] + ' ' + y)
      .replace(/(\d{1,2})月\s*(\d{1,2})日/g, (_, m, d) => day(m, d))
      .replace(/(^|[^\d])(1[0-2]|[1-9])月/g, (_, a, m) => a + MONTHS[m - 1])
      .replace(/(\d{4})年代/g, '$1s').replace(/(\d{4})年度?/g, '$1')
      .replace(/(\d+)時間\s*(\d+)分/g, '$1h $2m').replace(/(\d{1,2})時\s*(\d{2})分/g, '$1:$2').replace(/(\d{1,2})時(?![間点])/g, '$1:00').replace(/(\d+)分/g, '$1 min')
      .replace(/([\d,]+)円/g, '¥$1').replace(/(約)?\s*¥?\s*([\d,]+(?:\.\d+)?)億円(超)?/g, (_, about, n, over) => (about ? '~' : over ? 'over ' : '') + yen(Number(n.replace(/,/g, '')))).replace(/(\d[\d,]*)(?:作品|本)(?![ぁ-んァ-ヶ一-龥])/g, '$1 movies').replace(/(\d[\d,]*)件/g, '$1').replace(/(\d[\d,]*)館(?![ぁ-んァ-ヶ一-龥])/g, '$1 cinemas').replace(/([\d,]+)票/g, '$1 votes')
      .replace(/(\d+)位/g, '#$1').replace(/(\d+)日/g, '$1');
    function lookup(s) { const hit = exact.get(s); return hit !== undefined ? hit : s.length < 200 ? names.get(nameKey(s)) : longText.get(s); }
    function convert(s, depth) {
      const known = lookup(s); if (known !== undefined) return known;
      if (!JA.test(s)) return s;
      if (DAYS[s]) return DAYS[s];
      if (s.length === 1) return ''; // the initial shown in place of a portrait
      if (depth > 4) return null;
      const dated = numbers(s); if (dated !== s && !JA.test(dated)) return dated;
      for (const p of patterns) {
        if (!s.includes(p.key)) continue;
        const m = p.re.exec(s); if (!m) continue;
        let unknown = false;
        const values = m.slice(1).map(v => { if (!JA.test(v)) return v; const inner = convert(squash(v), depth + 1); if (inner === null || JA.test(inner)) unknown = true; return inner === null ? v : inner; });
        if (unknown && p.plain) return p.plain.replace(/\$(\d)/g, (_, n) => values[n - 1] ?? '');
        if (unknown && (p.weight < 5 || s.length > p.weight * 12)) continue; // too little of the sentence is known
        return p.en.replace(/\$(\d)/g, (_, n) => values[n - 1] ?? '');
      }
      /* 作品賞（2025） */
      const year = /^([\s\S]+)（(\d{4})年?）$/.exec(s), won = year && convert(squash(year[1]), depth + 1);
      if (won && !JA.test(won)) return `${won} (${year[2]})`;
      /* Lists such as "ドラマ・スリラー" or "日本、フランス": every part must be known, or the text stays as it is. */
      for (const [cut, join] of [[' · ', ' · '], ['\n', '\n'], [' | ', ' | '], ['｜', ' | '], ['、', ', '], [' / ', ' / '], ['／', ' / '], ['・', ', '], ['：', ': '], [' ', ' ']]) {
        if (!s.includes(cut)) continue;
        const parts = s.split(cut).map(x => x.trim()); let changed = false;
        const out = parts.map(x => { if (!JA.test(x)) return x; const y = convert(x, depth + 1); if (y !== null && y !== x) { changed = true; return y; } return x; });
        if (changed && (cut === ' · ' || cut === '\n' || !out.some(x => JA.test(x)))) return out.join(join);
      }
      const wrapped = /^((?:\d{1,3}\. )?[「『（(【\[★▶✓•\-–—<>←→#“”"'\s]*)([\s\S]*?)([」』）)】\]→↗×:：。、“”"'\s]*)$/.exec(s);
      if (wrapped && (wrapped[1] || wrapped[3]) && wrapped[2] && wrapped[2] !== s) {
        const mid = convert(wrapped[2], depth + 1);
        if (mid !== null && !JA.test(mid)) return wrapped[1].replace(/[「『]/g, '“').replace(/（/g, ' (').replace(/【/g, '[') + mid + wrapped[3].replace(/[」』]/g, '”').replace(/）/g, ')').replace(/】/g, ']').replace(/。/g, '.').replace(/、/g, ',').replace(/：/g, ':');
      }
      return dated !== s ? dated : null;
    }
    /* Full-width marks left between English words. */
    const marks = s => (JA.test(s) ? s : s.replace(/\s*（/g, ' (').replace(/）/g, ')').replace(/、/g, ', ').replace(/。/g, '. ').replace(/：/g, ': ').replace(/\s*｜\s*/g, ' | ').replace(/「|『/g, '“').replace(/」|』/g, '”').replace(/・/g, ', ').replace(/／/g, ' / ').replace(/\s*[〜～]\s*/g, ' – ').replace(/ {2,}/g, ' '));
    function translate(text) {
      const raw = String(text); if (!JA.test(raw)) return FULL.test(raw) ? marks(raw) : raw;
      const s = squash(raw); if (s.length > 3000) return raw;
      let out = cache.get(s);
      if (out === undefined) { out = convert(s, 0); if (out !== null) out = singular(marks(out)).trim(); if (cache.size > 20000) cache.clear(); cache.set(s, out); }
      if (out === null) return raw;
      return (/^\s/.test(raw) && !/^\s/.test(out) ? ' ' : '') + out + (/\s$/.test(raw) && !/\s$/.test(out) ? ' ' : '');
    }
    /* First spelling wins, so curated phrases and the data files outrank names learned later. */
    function learn(ja, en) { ja = squash(String(ja || '')); en = String(en || '').trim(); if (!ja || !en || !JA.test(ja) || JA.test(en) || exact.has(ja)) return false; const map = ja.length < 200 ? names : longText, k = ja.length < 200 ? nameKey(ja) : ja; if (map.has(k)) return false; map.set(k, en); return true; }
    return { translate, learn, forget: () => cache.clear(), has: s => lookup(squash(s)) !== undefined, JA };
  }
  /* Labels that stylesheets add with content:"…". */
  const styleText = (css, translate) => css.replace(/(content:\s*)(["'])((?:(?!\2).)*)\2/g, (all, a, q, v) => (JA.test(v) ? a + q + translate(v).replace(/["'\\]/g, '’') + q : all));
  const api = { create, styleText, JA };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }

  /* Cinema dates and streaming services are for the United States unless the visitor chose Japan. */
  const REGION = 'cinelva.region', US = (() => { try { return root.localStorage.getItem(REGION) !== 'JP'; } catch { return true; } })();
  root.CinelvaRegion = US ? 'US' : 'JP';
  const doc = root.document, engine = create(root.CINELVA_EN_DICT), T = engine.translate, ATTRS = ['aria-label', 'placeholder', 'title', 'alt', 'label', 'data-label', 'data-badge'];
  const base = '/en/', pages = new Set(root.CINELVA_EN_PAGES || []), posters = new Map(), englishPosters = new Set(), askedPosters = new Set();
  /* Posters are matched by the first 8 characters of the TMDB file name (scripts/build-en-pages.cjs). */
  const posterKey = file => file.slice(1, 9), TMDB = /^https:\/\/image\.tmdb\.org\/t\/p\/\w+(\/[\w-]{20,}\.\w+)$/;
  const learnPosters = list => { for (const [key, file] of Object.entries(list || {})) { posters.set(key, '/' + file); englishPosters.add('/' + file); } };
  function swapPoster(el) {
    const src = el.getAttribute('src') || '', file = TMDB.exec(src)?.[1]; if (!file || englishPosters.has(file)) return;
    const swap = posters.get(posterKey(file)); if (swap) { el.setAttribute('src', src.slice(0, -file.length) + swap); return; }
    const part = file.charCodeAt(1) * 31 + file.charCodeAt(2) & 63; if (askedPosters.has(part) || posters.size === 0) return;
    askedPosters.add(part); getJson(`/en/data/posters/${part}.json`).then(list => { learnPosters(list); for (const img of doc.images) swapPoster(img); });
  }
  const SKIP = '.gLang,script,style,textarea,noscript,[contenteditable=""],[contenteditable="true"],[translate="no"]';
  /* What a node said before a partial translation, to try again when more names arrive. */
  const missed = new Map(); let restAsked = false;
  function miss(node, was) { if (missed.size < 5000) missed.set(node, was); if (!restAsked) { restAsked = true; root.setTimeout(loadRest, 0); } }
  function text(node) {
    const old = node.data; if (!JA.test(old) && !FULL.test(old) || missed.get(node)?.now === old) return;
    const host = node.parentElement;
    if (host && host.tagName === 'STYLE') { const css = styleText(old, T); if (css !== old) node.data = css; return; }
    if (host && host.closest(SKIP)) return;
    /* <option> without a value uses its text as the value: keep the Japanese one the page's code compares with. */
    if (host && host.tagName === 'OPTION' && !host.hasAttribute('value')) host.setAttribute('value', host.text);
    const now = old.trim() === '水' && host && host.closest('.sfxCard,.ratioSlider,[data-screening-section]') ? 'Water' : T(old); if (now !== old) node.data = now; if (JA.test(now)) miss(node, { now, old });
  }
  function localUrl(value) {
    if (!value || value[0] === '#' || /^(mailto|tel|javascript|data|blob):/i.test(value)) return null;
    let u; try { u = new URL(value, root.location.href); } catch { return null; }
    if (u.origin !== root.location.origin || u.pathname.startsWith(base)) return null;
    const name = u.pathname.replace(/^\//, '').replace(/\.html$/, '').replace(/\/$/, '') || 'index';
    return pages.has(name) || /^movie\/\d+$/.test(name) ? base + u.pathname.slice(1) + u.search + u.hash : null;
  }
  /* Filmarks is in Japanese only: point to the same film on Letterboxd, which accepts TMDB ids. Cinema searches keep Filmarks: Letterboxd does not list Japanese cinemas. */
  function toLetterboxd(el) {
    if (el.closest('.detailExtLinks')?.querySelector('a[href*="letterboxd.com"]')) { el.style.setProperty('display', 'none', 'important'); return; }
    let box = el.parentElement, tmdb = null; for (let i = 0; i < 3 && box && !tmdb; i++, box = box.parentElement) tmdb = box.querySelector('a[href*="themoviedb.org/movie/"]');
    const id = /\/movie\/(\d+)/.exec(tmdb?.getAttribute('href') || '')?.[1]; if (!id) return;
    el.setAttribute('href', 'https://letterboxd.com/tmdb/' + id + '/');
    const w = doc.createTreeWalker(el, 4); let n; while ((n = w.nextNode())) if (/Filmarks/.test(n.data)) n.data = T(n.data).replace(/Filmarks/g, 'Letterboxd').replace(/ ↗$/, el.closest('.detailExtLinks') ? ' ↗' : ''); // the longer name fits a card without the arrow
    for (const a of ['aria-label', 'title']) if (/Filmarks/.test(el.getAttribute(a) || '')) el.setAttribute(a, T(el.getAttribute(a)).replace(/Filmarks/g, 'Letterboxd'));
  }
  function attrs(el) {
    if (el.closest(SKIP) && el.tagName !== 'TEXTAREA') return;
    for (const a of ATTRS) { const v = el.getAttribute(a); if (v && (JA.test(v) || FULL.test(v)) && missed.get(el)?.[a]?.now !== v) { const n = T(v); if (n !== v) el.setAttribute(a, n); if (JA.test(n)) miss(el, { ...missed.get(el), [a]: { now: n, old: v } }); } }
    if (el.tagName === 'A' && !el.classList.contains('gLang')) { const to = localUrl(el.getAttribute('href')); if (to) el.setAttribute('href', to); }
    else if (el.tagName === 'FORM' && el.hasAttribute('action')) { const to = localUrl(el.getAttribute('action')); if (to) el.setAttribute('action', to); }
    else if (el.tagName === 'IMG' && /^(\.\.\/)?assets\//.test(el.getAttribute('src') || '')) el.setAttribute('src', el.getAttribute('src').replace(/^(\.\.\/)?/, '/'));
    else if (el.tagName === 'IMG') swapPoster(el);
    if (el.tagName === 'A' && !el.matches('.sfxShowtimes,.cta') && /^https:\/\/filmarks\.com\//.test(el.getAttribute('href') || '')) toLetterboxd(el);
  }
  function walk(node) {
    if (node.nodeType === 3) { text(node); return; }
    if (node.nodeType !== 1 && node.nodeType !== 9 && node.nodeType !== 11) return;
    if (node.nodeType === 1) { attrs(node); if (/^(SCRIPT|TEXTAREA)$/.test(node.tagName)) return; }
    const w = doc.createTreeWalker(node, 5); let n; const list = []; while ((n = w.nextNode())) list.push(n);
    for (n of list) if (n.nodeType === 3) text(n); else attrs(n);
  }
  let refill = () => {}; // the search boxes, set up below
  function again() { engine.forget(); refill(); const list = [...missed]; missed.clear();
    for (const [n, was] of list) if (n.isConnected) {
      if (n.nodeType === 3) { if (n.data === was.now && was.old !== was.now) n.data = was.old; text(n); }
      else { for (const [a, w] of Object.entries(was)) if (n.getAttribute(a) === w.now && w.old !== w.now) n.setAttribute(a, w.old); attrs(n); }
    } }
  /* Runs before the browser paints, so Japanese text does not flash. */
  new MutationObserver(records => { for (const r of records) { if (r.type === 'characterData') text(r.target); else if (r.type === 'attributes') attrs(r.target); else for (const n of r.addedNodes) walk(n); } })
    .observe(doc, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS, 'href', 'action', 'src'] });
  walk(doc.documentElement);

  const nativeFetch = root.fetch.bind(root), pause = ms => new Promise(done => root.setTimeout(done, ms));
  /* A failed or stalled download is tried again, so one bad moment does not leave Japanese names on the page. */
  async function getJson(url) {
    for (const wait of [500, 2000, 6000, 0]) {
      const stop = new AbortController(), timer = root.setTimeout(() => stop.abort(), 20000);
      try { const r = await nativeFetch(url, { signal: stop.signal }); if (r.ok) return await r.json(); } catch { /* Try again below. */ } finally { root.clearTimeout(timer); }
      if (wait) await pause(wait);
    }
    return {};
  }
  const take = d => { for (const [ja, en] of Object.entries(d.names || {})) engine.learn(ja, en); learnPosters(d.posters); };
  const name = root.location.pathname.slice(base.length).replace(/\.html$/, '').replace(/\/$/, '') || 'index';
  const names = Promise.all([getJson('/en/data/names.json'), getJson('/en/data/posters.json'), /quiz|diagnosis/.test(name) ? getJson('/en/data/quiz-posters.json') : name === 'rankings' ? getJson('/en/data/ranking-posters.json') : {}]).then(list => { list.forEach(take); again(); for (const img of doc.images) swapPoster(img); });
  /* The page waits only briefly for names; late ones replace the Japanese when they arrive. */
  const core = Promise.race([names, pause(2500)]);
  function loadRest() { names.then(async () => {
    if (![...missed.keys()].some(n => n.isConnected)) { restAsked = false; return; }
    take(await getJson('/en/data/names-more.json')); again(); root.setInterval(synopses, 700);
  }); }
  /* Synopses stored in the data files: find the film by the opening words, then use its English synopsis. */
  let openings = null; const tried = new Set();
  async function synopses() {
    const long = [...missed].filter(([n, w]) => n.nodeType === 3 && n.isConnected && w.old && squash(w.old).length > 40 && !tried.has(squash(w.old))).map(([, w]) => squash(w.old));
    if (!long.length) return;
    long.forEach(s => tried.add(s)); openings = openings || getJson('/en/data/openings.json'); const index = await openings; let found = false;
    for (const s of long) { const id = index[s.slice(0, 24)], f = id && await film(id); if (f) found = engine.learn(s, f.o || 'The synopsis is not available in English.') || found; }
    if (found) again();
  }
  const shards = new Map(), film = id => { const k = Number(id) % 64; if (!shards.has(k)) shards.set(k, getJson(`/en/data/film/${k}.json`)); return shards.get(k).then(d => d[id]); };
  /* The film API answers in Japanese: learn the English of whatever it returned before the page draws it. */
  async function learnFrom(data) {
    const detail = data && data.movie, id = detail && Number(detail.tmdbId || detail.id);
    if (id) {
      const f = await film(id);
      if (f) {
        const shown = TMDB.exec(String(detail.poster || ''))?.[1]; if (shown && f.p && shown !== f.p) learnPosters({ [posterKey(shown)]: f.p.slice(1) });
        engine.learn(detail.title, f.t); if (detail.overview) engine.learn(detail.overview, f.o || 'The synopsis is not available in English.');
        const people = new Map([...(f.w || []), ...(f.d || []), ...(f.c || [])]);
        for (const p of [...(detail.cast_people || []), ...Object.values(detail.dna || {}).flat()]) if (p && people.has(p.id)) engine.learn(p.name, people.get(p.id));
        if (f.d && f.d[0]) engine.learn(detail.director, f.d[0][1]);
      }
    }
    (function dig(o, depth) {
      if (!o || typeof o !== 'object' || depth > 6) return;
      if (Array.isArray(o)) { o.forEach(x => dig(x, depth + 1)); return; }
      const original = o.original_title || o.original_name || o.director_original_name;
      if (original && !JA.test(original) && !/[^\x00-\u024f\u1e00-\u1eff\u2010-\u2030]/.test(original)) { if (o.original_title) engine.learn(o.title, original); else if (o.original_name) engine.learn(o.name, original); }
      if (o.director_original_name && !JA.test(o.director_original_name)) engine.learn(o.director, o.director_original_name);
      for (const v of Object.values(o)) if (v && typeof v === 'object') dig(v, depth + 1);
    })(data, 0);
    engine.forget();
  }
  /* The same lists for the United States, written by scripts/build-us-data.cjs in the same shape. */
  const LISTS = /^(index|discover|revivals|experience)$/, usName = file => {
    if (/^(availability-[\w-]+|now_playing|weekend-notes|rankings)\.json$|^availability-shards\/\d+\.json$/.test(file)) return file;
    if (file === 'availability.json') return 'availability-lite.json';
    if (!LISTS.test(name) || name === 'revivals' || name === 'experience') return /^theatrical(-recent)?\.json$/.test(file) ? file : '';
    if (/^(movies-list|movies|movies-synopses|theatrical|theatrical-recent)\.json$/.test(file)) return file === 'movies.json' ? 'movies-list.json' : file;
    return /^(streaming|streaming-official-current|special_screenings|revival_screenings|release_history)\.json$/.test(file) ? 'empty.json' : '';
  };
  const usAddress = value => { const file = US && /^(?:https?:\/\/[^/]+)?\/?(?:en\/)?data\/([^?#]+)/.exec(String(value).replace(root.location.origin, '')); const to = file && usName(file[1]); return to ? '/en/data/us/' + to : ''; };
  let usDates = null; const datesOf = () => (usDates = usDates || getJson('/en/data/us/dates.json').then(d => d.dates || {}));
  /* The film API answers for Japan: put the US services and date in their place. */
  async function forUs(response) {
    const data = await response.json(), movie = data && data.movie, id = movie && String(movie.tmdbId || movie.id || ''); if (!id) return response;
    const [shard, dates, facts] = await Promise.all([getJson(`/en/data/us/availability-shards/${Number(id) % 64}.json`), datesOf(), film(id)]);
    movie.availability = (shard.movies || {})[id] || {};
    const row = dates[id]; if (row && (row[0] || row[1])) { movie.date = row[0] || row[1]; movie.us_release = row[0] ? 'US release date' : 'US digital release'; }
    else if (facts && facts.u) { movie.date = facts.u; movie.us_release = 'US release date'; }
    else { movie.us_release = 'Release date'; movie.date = movie.release_date || movie.date; } // TMDB knows no US opening: the date is the film's first one anywhere
    delete movie.release_dates; // the Japanese opening in it would win over the US date
    if (movie.us_release && movie.date) movie.release_date = movie.jp_release_date = movie.date;
    return new Response(JSON.stringify(data), { status: response.status, headers: { 'content-type': 'application/json' } });
  }
  root.fetch = async function (input, init) {
    const us = typeof input === 'string' || input instanceof URL ? usAddress(input) : ''; if (us) input = us;
    /* Pages ask for data next to themselves; only the English files live under /en/. */
    if (typeof input === 'string' || input instanceof URL) { try { const u = new URL(input, root.location.href); if (u.origin === root.location.origin && /^\/en\/(data|assets|js)\//.test(u.pathname) && !/^\/en\/data\/(us|names|names-more|openings|posters|ranking-posters|quiz-posters|poster-quiz-titles|poster-quiz-catalog|best10-[\w-]+|movie-map-en)(\.json|\/)|^\/en\/data\/film\//.test(u.pathname)) input = u.pathname.slice(3) + u.search; } catch { /* Use it as given. */ } }
    const url = String(input && input.url || input), ours = /cinelva-api\.|\/data\//.test(url) && !(init && init.method && !/^get$/i.test(init.method));
    if (!ours) return nativeFetch(input, init);
    const response = await nativeFetch(input, init);
    try { await core; if (/cinelva-api\./.test(url) && response.ok) { await learnFrom(await response.clone().json()); if (US && /movie-detail/.test(url)) return await forUs(response.clone()); } } catch { /* Show the page even if names are missing. */ }
    return response;
  };

  /* A page that fills a search box itself (a chosen film, an example) uses the title in its data: show the English one. What the
     visitor types is never touched. */
  const field = root.HTMLInputElement && Object.getOwnPropertyDescriptor(root.HTMLInputElement.prototype, 'value'), filled = new Map();
  const isSearch = el => el.type === 'search' || el.getAttribute('role') === 'combobox';
  if (field && field.set) {
    Object.defineProperty(root.HTMLInputElement.prototype, 'value', { ...field, set(v) {
      const s = String(v ?? ''); filled.delete(this);
      if (!JA.test(s) || !isSearch(this)) { field.set.call(this, v); return; }
      const en = T(s); field.set.call(this, en); if (JA.test(en)) filled.set(this, s);
    } });
    refill = () => { for (const [el, was] of filled) { if (field.get.call(el) !== was) { filled.delete(el); continue; } const en = T(was); if (!JA.test(en)) { filled.delete(el); field.set.call(el, en); } } };
  }

  /* Text drawn, spoken or shared outside the page's elements. */
  for (const key of ['alert', 'confirm', 'prompt']) { const native = root[key]; if (native) root[key] = (m, ...a) => native.call(root, m === undefined ? m : T(m), ...a); }
  const canvas = root.CanvasRenderingContext2D && root.CanvasRenderingContext2D.prototype;
  if (canvas) for (const key of ['fillText', 'strokeText', 'measureText']) { const native = canvas[key]; canvas[key] = function (s, ...a) { return native.call(this, JA.test(s) ? T(s) : s, ...a); }; }
  const lines = s => { const whole = T(s); return JA.test(whole) ? String(s).split('\n').map(T).join('\n') : whole; };
  if (root.navigator.share) { const native = root.navigator.share.bind(root.navigator); root.navigator.share = d => native(d ? { ...d, ...(d.text ? { text: lines(d.text) } : {}), ...(d.title ? { title: T(d.title) } : {}) } : d); }
  if (root.navigator.clipboard && root.navigator.clipboard.writeText) { const native = root.navigator.clipboard.writeText.bind(root.navigator.clipboard); root.navigator.clipboard.writeText = s => native(lines(s)); }
  const nativeOpen = root.open; root.open = function (url, ...a) { try { const u = new URL(url, root.location.href), t = u.searchParams.get('text'); if (t && JA.test(t)) { u.searchParams.set('text', lines(t)); url = u.href; } } catch { /* Open it as given. */ } return nativeOpen.call(root, url, ...a); };
  /* The choice of country, where the page says which one its dates are for. */
  function choice(place) {
    const box = doc.createElement('span'); box.className = 'enRegion'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Country for dates and streaming');
    for (const [code, label] of [['US', 'United States'], ['JP', 'Japan']]) {
      const b = doc.createElement('button'); b.type = 'button'; b.textContent = label; b.setAttribute('aria-pressed', String((code === 'US') === US));
      b.onclick = () => { if ((code === 'US') === US) return; try { root.localStorage.setItem(REGION, code); } catch { /* Private browsing: the choice lasts for no page. */ } root.location.reload(); };
      box.append(b);
    }
    place.append(box);
  }
  const look = doc.createElement('style'); look.textContent = 'html body .enFor:not(#_){display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;margin-bottom:12px}.enRegion{display:inline-flex;border:1px solid var(--line);border-radius:999px;padding:2px}html body .enRegion button:not(#_):not(#_){min-height:36px;padding:0 16px;border:0;border-radius:999px;background:none!important;color:var(--muted)!important;font:inherit;font-size:13px;font-weight:600;cursor:pointer}html body .enRegion button[aria-pressed=true]:not(#_):not(#_){background:var(--text)!important;color:var(--bg)!important}.wnChip.hbo{background:#5a3fc0}.wnChip.peacock{background:#8a6410}.wnChip.paramount{background:#1f62d0}.wnChip.appletv{background:#3a3a3c}'; (doc.head || doc.documentElement).append(look);
  const places = () => { for (const place of doc.querySelectorAll('[data-region-choice]:empty')) choice(place); };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', places); else places();
  root.CinelvaEn = { translate: T, ready: core, engine };
})(typeof window === 'undefined' ? globalThis : window);
