'use strict';
// Generates one static, crawlable page per work (/movie/<tmdb id>/), plus sitemap.xml and robots.txt.
// Pages carry only factual metadata already shipped in data/ (no synopsis, no ratings) and, by the owner's
// decision of 2026-12-27, the same TMDB poster as the rest of the site, with the TMDB credit below. The interactive detail view stays in search.html?id=<id>.
const fs = require('node:fs');
const path = require('node:path');
const jaTitles = require('./ja-titles.cjs');
// The same corrections as genreNames in js/cinelva-movie-identity.js.
const GENRE_WORDS = { 履歴: '歴史', 謎: 'ミステリー', 西洋: '西部劇' };
const runIsOn = (() => { try { return require('../js/cinelva-now-playing.js').runIsOn; } catch { return () => false; } })();

const ORIGIN = 'https://cinelva.app';
const OG_IMAGE = `${ORIGIN}/assets/cinelva-og.png?v=20261201-icon`;
const STATIC_ROUTES = ['/', '/discover', '/experience', '/theaters', '/rankings', '/movie-map', '/specials', '/revivals', '/my-best10', '/en/my-best10', '/poster-quiz', '/chain-quiz'];

const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const readJson = (root, name) => {
  try { return JSON.parse(fs.readFileSync(path.join(root, 'data', name), 'utf8')); } catch { return null; }
};
const toId = value => {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 && n < 1e8 ? String(n) : '';
};
const year = value => (String(value || '').match(/^(\d{4})/) || [])[1] || '';
const posterPath = value => (String(value || '').match(/^https:\/\/image\.tmdb\.org\/t\/p\/\w+(\/[\w-]+\.(?:jpg|jpeg|png|webp))$/) || [])[1] || '';
const list = value => (Array.isArray(value) ? value : []).map(v => String(v || '').trim()).filter(Boolean);

// People credited in another script (김태용): the Japanese name we hold, else the English credit of the same film.
const OTHER_SCRIPT = /[\u0370-\u1dff\ua000-\ud7ff]/;
// Letters an English spelling may use for the first Korean consonant, in Unicode order.
const KOREAN_INITIAL = ['KG', 'KG', 'N', 'DT', 'DT', 'RLN', 'M', 'BP', 'BP', 'S', 'S', 'AEIOUYWLR', 'JCZ', 'JCZ', 'C', 'KC', 'T', 'P', 'H'];
/* English credits are matched by billing order, so a name that cannot sound alike means the orders differ. */
function soundsAlike(original, english) {
  const code = original.charCodeAt(0) - 0xac00, words = text => text.trim().split(/\s+/);
  if (code >= 0 && code < 11172) return words(english.toUpperCase()).some(word => KOREAN_INITIAL[Math.floor(code / 588)].includes(word[0]));
  return Math.abs(words(original).length - words(english).length) <= 1;
}
function nameReader(root) {
  const japanese = new Map(), films = readJson(root, 'en-catalog.json')?.films || {};
  const learn = (original, name) => { if (original && name && OTHER_SCRIPT.test(original) && !OTHER_SCRIPT.test(name) && !japanese.has(original)) japanese.set(original, name); };
  for (const row of Object.values(readJson(root, 'director_name_readings.json')?.directors || {})) learn(row.original_name, row.nameJa);
  for (const row of Object.values(readJson(root, 'directors.json')?.directors || {})) for (const name of [row.original_name, ...(row.also_known_as || [])]) learn(name, row.nameJa);
  for (const [original, name] of Object.entries(readJson(root, 'person-names-manual.json')?.names || {})) learn(original, name);
  return (id, names, role) => {
    const credits = (films[id]?.[role] || []).map(credit => String(credit[1] || ''));
    const same = names.every((name, i) => !OTHER_SCRIPT.test(name) || (credits[i] && !OTHER_SCRIPT.test(credits[i]) && soundsAlike(name, credits[i])));
    return names.map((name, i) => (OTHER_SCRIPT.test(name) ? japanese.get(name) || (same ? credits[i] : name) : name));
  };
}

/* Facts for works people are looking up now: in cinemas, or arriving on a service this month. */
// The verdict comes from the same model as the interactive detail view, so both always agree.
const screeningModel = (() => { try { return require('../js/screening-model-v7.js'); } catch { return null; } })();
const PREFECTURES = '北海道 青森県 岩手県 宮城県 秋田県 山形県 福島県 茨城県 栃木県 群馬県 埼玉県 千葉県 東京都 神奈川県 新潟県 富山県 石川県 福井県 山梨県 長野県 岐阜県 静岡県 愛知県 三重県 滋賀県 京都府 大阪府 兵庫県 奈良県 和歌山県 鳥取県 島根県 岡山県 広島県 山口県 徳島県 香川県 愛媛県 高知県 福岡県 佐賀県 長崎県 熊本県 大分県 宮崎県 鹿児島県 沖縄県'.split(' ');
// Rows in theater_formats.json without a prefecture.
const THEATER_PREFECTURE = { '丸の内ピカデリー': '東京都', 'MOVIX さいたま': '埼玉県', 'MOVIX 京都': '京都府', 'ミッドランドスクエア シネマ': '愛知県', 'T・ジョイ横浜': '神奈川県', 'T・ジョイ博多': '福岡県', 'T・ジョイ梅田': '大阪府', '新宿バルト9': '東京都', 'TOHOシネマズ ららぽーと門真': '大阪府', 'TOHOシネマズ すすきの': '北海道', 'TOHOシネマズ 新宿': '東京都', 'TOHOシネマズ 西新井': '東京都', 'TOHOシネマズ 六本木ヒルズ': '東京都', 'TOHOシネマズ 海老名': '神奈川県', 'TOHOシネマズ 川崎': '神奈川県' };
// Chain entrance, used only when the cinema's own page is not on file. AEON's terms forbid links (js/cinelva-link-policy.js), so it has none.
const CHAIN_PAGES = [[/^TOHOシネマズ/, 'https://www.tohotheater.jp/theater/find.html'], [/^109シネマズ/, 'https://109cinemas.net/'], [/ユナイテッド・?シネマ/, 'https://www.unitedcinemas.jp/'], [/^T・ジョイ|^横浜ブルク|^新宿バルト/, 'https://tjoy.jp/'], [/シネマサンシャイン/, 'https://www.cinemasunshine.co.jp/'], [/^MOVIX|ピカデリー$/, 'https://www.smt-cinema.com/']];
const NO_LINK = /(^|\.)aeoncinema\.com$/;
const FORMAT_FAMILY = { IMAX: 'imax', 'IMAXレーザー': 'imax', 'IMAX GT': 'imax', 'Dolby Cinema': 'dolby_cinema', SCREENX: 'screenx', '4DX': '4dx', MX4D: 'mx4d' };
const FORMAT_LABEL = { imax: 'IMAX', dolby_cinema: 'Dolby Cinema', screenx: 'ScreenX', '4dx': '4DX', mx4d: 'MX4D' };
const plain = name => String(name || '').normalize('NFKC').replace(/[\s・]/g, '').toLowerCase();

function theatersByFormat(root) {
  const own = new Map();
  const learn = (name, url) => { try { const u = new URL(url); if (/^https?:$/.test(u.protocol) && !NO_LINK.test(u.hostname) && !own.has(plain(name))) own.set(plain(name), u.href); } catch { /* no usable address */ } };
  for (const venue of readJson(root, 'cinema_discounts.json')?.venues || []) learn(venue.name, venue.scheduleUrl);
  // A bare chain name in OpenStreetMap is one unnamed branch, never the cinema we mean.
  for (const row of readJson(root, 'theaters_osm.json')?.theaters || []) if (row.website) learn(row.name, row.website);
  const out = {};
  for (const row of readJson(root, 'theater_formats.json')?.screens || []) {
    const format = FORMAT_FAMILY[row.format], prefecture = row.prefecture || THEATER_PREFECTURE[row.theater];
    if (!format || !prefecture) continue;
    const list = out[format] ||= [];
    if (list.some(t => t.name === row.theater)) continue;
    const exact = own.get(plain(row.theater)), chain = (CHAIN_PAGES.find(([name]) => name.test(row.theater)) || [])[1] || '';
    list.push({ name: row.theater, prefecture, kind: format === 'imax' && row.format !== 'IMAX' ? row.format.replace('IMAX', '').trim() : '', url: exact || chain, exact: Boolean(exact), works: Boolean(row.status_note) });
  }
  for (const list of Object.values(out)) list.sort((a, b) => PREFECTURES.indexOf(a.prefecture) - PREFECTURES.indexOf(b.prefecture));
  return out;
}

const jpDate = value => { const [, y, m, d] = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})/) || []; return y ? `${y}年${Number(m)}月${Number(d)}日` : ''; };

/* Adds release date, screening formats, this month's arrivals and related works to the works people look up now. */
function addCurrentFacts(root, works, today) {
  const evidence = readJson(root, 'screening_format_evidence.json'), live = readJson(root, 'screening_live_formats.json');
  if (evidence && live) evidence.live_formats = live;
  const theaters = theatersByFormat(root), releases = new Map(), arrivals = new Map(), playing = new Map();
  for (const row of readJson(root, 'theatrical.json')?.movies || []) { const id = toId(row.tmdbId ?? row.id); if (row.event === 'theatrical' && !releases.has(id)) releases.set(id, row); }
  for (const row of readJson(root, 'now_playing.json')?.movies || []) playing.set(toId(row.tmdbId ?? row.id), row);
  for (const row of readJson(root, 'streaming.json')?.movies || []) {
    const id = toId(row.tmdbId ?? row.tmdb_id ?? row.id);
    if (!id || row.event !== 'streaming' || !row.service || !today || String(row.date).slice(0, 7) !== today.slice(0, 7)) continue;
    const list = arrivals.get(id) || []; arrivals.set(id, list);
    if (!list.some(a => a.service === row.service)) list.push({ service: row.service, date: String(row.date).slice(0, 10), source: /^https:\/\//.test(row.source_url || '') ? row.source_url : '' });
  }
  // Showtimes stay on the partner site: only a film-number table is kept here, never times or cinemas.
  const showtimes = readJson(root, 'showtime-links.json'), age = (Date.parse(today) - Date.parse(showtimes?.checked_at)) / 864e5;
  const running = new Set(['special_screenings.json', 'revival_screenings.json'].flatMap(f => readJson(root, f)?.screenings || []).filter(row => runIsOn(row, Date.parse(today))).map(row => toId(row.tmdbId ?? row.tmdb_id ?? row.id)));
  for (const work of works) {
    const number = toId(showtimes?.films?.[work.id]);
    // A film that left now_playing.json may still be showing; trust the last check for two weeks.
    if (number && (work.nowPlaying || age <= 14)) work.showtimes = { url: `https://eigaland.com/movie/${number}/booking`, label: '上映時間を見る', site: '映画ランド' };
    else if (work.nowPlaying || running.has(work.id)) work.showtimes = { url: `https://filmarks.com/search/movies?q=${encodeURIComponent(work.title)}`, label: '上映館を探す', site: 'Filmarks' };
  }
  const current = [];
  for (const work of works) {
    work.arrivals = (arrivals.get(work.id) || []).sort((a, b) => a.date.localeCompare(b.date));
    if (!work.nowPlaying && !work.arrivals.length) continue;
    work.current = true; current.push(work);
    if (!work.nowPlaying) continue;
    const release = releases.get(work.id);
    work.releaseDate = release?.date || '';
    if (!evidence || !screeningModel) continue;
    const movie = { ...playing.get(work.id), ...release, id: work.id, runtime: work.runtime };
    const found = screeningModel.evidenceFor(movie, evidence), rows = screeningModel.scoreMovie(movie, evidence);
    const formats = rows.filter(row => row.released && row.key !== 'standard').flatMap(row => (row.key !== 'motion' ? [row.key] : ['4dx', 'mx4d'].filter(key => found[`official_${key}`] === true)));
    if (!formats.length) continue;
    work.formats = formats.map(key => ({ key, label: FORMAT_LABEL[key], theaters: theaters[key] || [] }));
    work.pick = found.release_notice?.title || screeningModel.pickBest(rows).name;
    work.screeningHtml = screeningModel.detailSection(movie, evidence).replace(/href="experience\.html/g, 'href="/experience');
  }
  const names = work => String(work.director || '').split(/[、,]\s*/).filter(Boolean);
  const take = (list, seen, n) => list.filter(w => w.poster && !seen.has(w.id)).sort((a, b) => Number(b.nowPlaying || 0) - Number(a.nowPlaying || 0) || Number(b.year) - Number(a.year)).slice(0, n).map(w => (seen.add(w.id), { id: w.id, title: w.title, year: w.year, poster: w.poster }));
  const index = (key, value, map) => { if (!map.has(key)) map.set(key, []); map.get(key).push(value); };
  const byDirector = new Map(), byActor = new Map();
  for (const work of works) if (hasSubstance(work)) { for (const n of names(work)) index(n, work, byDirector); for (const n of work.cast) index(n, work, byActor); }
  for (const work of current) {
    const seen = new Set([work.id]); work.related = [];
    for (const name of names(work)) { const list = take(byDirector.get(name) || [], seen, 6); if (list.length) work.related.push([`${name}監督の映画`, list]); }
    for (const name of work.cast.slice(0, 3)) { const list = take(byActor.get(name) || [], seen, 6); if (list.length) work.related.push([`${name}の出演作`, list]); }
    const label = work.nowPlaying ? '上映中の映画' : '今月から配信の映画';
    const peers = current.filter(w => (work.nowPlaying ? w.nowPlaying : w.arrivals.length)), at = peers.indexOf(work);
    // Starting after this work spreads links over the whole list instead of always the same six.
    const ring = [...peers.slice(at + 1), ...peers.slice(0, at)].filter(w => w.poster && !seen.has(w.id)).slice(0, 6);
    if (ring.length) work.related.push([label, ring.map(w => ({ id: w.id, title: w.title, year: w.year, poster: w.poster }))]);
  }
}

function collectWorks(root) {
  const byId = new Map(), japanese = jaTitles.titleMap(root), posters = jaTitles.posterMap(root), readable = nameReader(root);
  const posterOf = value => { const file = posterPath(value); return posters.get(file) || file; };
  const directorsOf = (id, names) => (OTHER_SCRIPT.test(names) ? readable(id, names.split(/[,、]\s*/).filter(Boolean), 'directors').join('、') : names);
  // The date of a streaming or TV row is when it arrives there, not when the film came out.
  const isArrival = movie => Boolean(movie.event) && movie.event !== 'theatrical';
  const add = (movie, extra = {}) => {
    const id = toId(movie?.tmdbId ?? movie?.tmdb_id ?? movie?.id);
    const own = String(movie?.title || '').trim(), title = jaTitles.needsTitle(own) && japanese.get(id) || own;
    if (!id || !title) return;
    if (title !== own && !movie.original_title) movie = { ...movie, original_title: own };
    const prev = byId.get(id) || {};
    byId.set(id, {
      id,
      title: prev.title || title,
      originalTitle: prev.originalTitle || String(movie.original_title || '').trim(),
      year: prev.year || (isArrival(movie) ? year(movie.release_year) : year(movie.date || movie.release_date || movie.year || movie.release_year)),
      poster: prev.poster || posterOf(movie.poster),
      director: prev.director || directorsOf(id, String(movie.director || '').trim()),
      cast: prev.cast?.length ? prev.cast : readable(id, list(movie.cast).slice(0, 4), 'cast'),
      runtime: prev.runtime || (Number(movie.runtime) > 0 ? Number(movie.runtime) : 0),
      genres: prev.genres?.length ? prev.genres : list(movie.genres).slice(0, 4),
      ...(prev.nowPlaying ? { nowPlaying: true } : {}),
      ...extra,
    });
  };
  for (const movie of readJson(root, 'movies.json')?.movies || []) add(movie);
  for (const movie of readJson(root, 'now_playing.json')?.movies || []) add(movie, { nowPlaying: true });
  for (const movie of readJson(root, 'discover-catalog.json')?.movies || []) add(movie);
  // now_playing.json has no credits; the release calendar does.
  for (const movie of readJson(root, 'theatrical.json')?.movies || []) if (byId.get(toId(movie.tmdbId ?? movie.id))?.nowPlaying) add(movie);
  // Works arriving on a service this month get a page too.
  const month = String(readJson(root, 'availability.json')?.generated_at || '').slice(0, 7);
  for (const movie of readJson(root, 'streaming.json')?.movies || []) if (month && movie.event === 'streaming' && String(movie.date).startsWith(month)) add(movie);
  // Where the story is set, from the settings map.
  const settings = new Map();
  const placesOf = id => { const k = Number(id) % 512; if (!settings.has(k)) settings.set(k, readJson(root, `movie-map-by-film/${k}.json`)?.films || {}); return settings.get(k)[id] || []; };
  for (const work of byId.values()) work.places = placesOf(work.id);
  const availability = readJson(root, 'availability.json') || {};
  const watch = availability.movies || {};
  for (const work of byId.values()) {
    const entry = watch[work.id];
    if (!entry) continue;
    work.poster = work.poster || posterOf(entry.poster);
    work.flatrate = list(entry.flatrate);
    work.rent = list(entry.rent);
    work.checkedAt = String(entry.checked_at || '').slice(0, 10);
    work.year = work.year || year(entry.jp_release_date || entry.year);
    work.runtime = work.runtime || (Number(entry.runtime) > 0 ? Number(entry.runtime) : 0);
  }
  const generatedAt = String(availability.generated_at || '').slice(0, 10), works = [...byId.values()];
  addCurrentFacts(root, works, generatedAt);
  return { works, generatedAt };
}

// A page needs something beyond a bare title to be worth indexing (a current work has at least its release or arrival date).
const hasSubstance = work => Boolean(work.current || work.director || work.cast.length || work.flatrate?.length || work.rent?.length);

const formatNames = work => work.formats.map(f => f.label).join('・');

// What people type is the title plus "IMAX" or "配信", so the page title answers that when we hold the fact.
function pageTitleOf(work, label) {
  if (work.formats?.length) return `${work.title}は${formatNames(work)}のどれで観る？上映方式の違いと劇場 | Cinelva`.replace(work.formats.length === 1 ? 'のどれで観る？' : /$^/, 'で観るべき？');
  if (work.arrivals?.length) {
    const services = [];
    for (const name of [...work.arrivals.map(a => a.service), ...(work.flatrate || [])].map(name => name.replace(/^Amazon (?=Prime Video)/, ''))) if (!/^HBO Max/.test(name) && !services.some(s => s.toLowerCase() === name.toLowerCase())) services.push(name);
    return `${label}はどこで見れる？${services.slice(0, 3).join('・')}${services.length > 3 ? 'など' : ''}で配信 | Cinelva`;
  }
  return `${label}｜上映・配信情報 | Cinelva`;
}

function leadOf(work) {
  const lines = [];
  if (work.nowPlaying && work.releaseDate) lines.push(`${jpDate(work.releaseDate)}に日本公開、上映中。`);
  if (work.formats?.length) lines.push(`${formatNames(work)}での上映を確認しています。Cinelvaのおすすめは${work.pick}です。`);
  for (const a of work.arrivals || []) lines.push(`${jpDate(a.date)}から${a.service}で配信。`);
  return lines.join('');
}

function theaterSection(work) {
  const formats = (work.formats || []).filter(f => f.theaters.length);
  if (!formats.length) return '';
  const cinema = t => {
    const name = `${esc(t.name)}${t.kind ? ` <span>${esc(t.kind)}</span>` : ''}${t.works ? ' <span>改修の予定があったため要確認</span>' : ''}`;
    return t.url ? `<li><b>${name}</b><a href="${esc(t.url)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(t.name)}の${t.exact ? '公式ページ' : '系列の公式サイト'}">${t.exact ? '上映時間を公式で見る' : '系列の公式サイトへ'}</a></li>` : `<li><b>${name}</b></li>`;
  };
  const block = f => {
    const groups = new Map(); for (const t of f.theaters) { if (!groups.has(t.prefecture)) groups.set(t.prefecture, []); groups.get(t.prefecture).push(t); }
    return `<details><summary>${esc(f.label)}の設備がある劇場<span>${f.theaters.length}館</span></summary>${[...groups].map(([name, list]) => `<h3>${esc(name)}</h3><ul>${list.map(cinema).join('')}</ul>`).join('')}</details>`;
  };
  return `<section class="cinemas"><h2>どの劇場で観られる？</h2><p>設備がある劇場の一覧です。この作品をその方式で上映しているかと上映時間は、公式サイトで確認してください。</p>${formats.map(block).join('')}<p><a href="/theaters">料金と割引を比べる</a></p></section>`;
}

function arrivalSection(work) {
  if (!work.arrivals?.length) return '';
  return `<section><h2>どこで配信される？</h2><ul>${work.arrivals.map(a => `<li>${esc(a.service)}：${jpDate(a.date)}から${a.source ? `（<a href="${esc(a.source)}" target="_blank" rel="noopener noreferrer">公式発表</a>）` : ''}</li>`).join('')}</ul></section>`;
}

// Same line style as the place pin in the detail screen; also used in js/screening-model-v7.js.
const CLOCK_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
const showtimesButton = work => (work.showtimes ? `<a class="cta icon" href="${esc(work.showtimes.url)}" target="_blank" rel="noopener noreferrer">${CLOCK_ICON}<span>${esc(work.showtimes.label)}（${esc(work.showtimes.site)}）</span></a>` : '');

const relatedSection = work => (work.related || []).map(([label, list]) => `<section class="related"><h2>${esc(label)}</h2><div>${list.map(w => `<a href="/movie/${w.id}/"><img src="https://image.tmdb.org/t/p/w185${w.poster}" width="185" height="278" loading="lazy" alt="" referrerpolicy="no-referrer"><span>${esc(w.title)}</span></a>`).join('')}</div></section>`).join('');

const CURRENT_STYLE = '<link rel="stylesheet" href="/assets/screening-section.css"><style>section{margin:32px 0 0}h2,.sfx>h3{font-size:20px;line-height:1.4;margin:0 0 8px}.lead{font-size:16px;margin:0 0 24px}section>p{margin:0 0 16px}.cinemas details{border-top:1px solid #292929}.cinemas details:last-of-type{border-bottom:1px solid #292929;margin-bottom:16px}.cinemas summary{display:flex;justify-content:space-between;align-items:center;min-height:48px;font-weight:700;cursor:pointer;list-style:none}.cinemas summary::-webkit-details-marker{display:none}.cinemas summary span{font-weight:400}.cinemas h3{font-size:16px;margin:16px 0 0}.cinemas li{display:flex;justify-content:space-between;align-items:center;gap:16px;min-height:44px;padding:4px 0}.cinemas li b{font-weight:400}.cinemas li span{font-size:14px;opacity:.75}.cinemas li a{flex:none;display:inline-flex;align-items:center;min-height:44px;font-size:14px}.related div{display:grid;grid-auto-flow:column;grid-auto-columns:112px;gap:12px;overflow-x:auto;padding-bottom:8px}.related a{text-decoration:none}.related img{display:block;width:100%;height:auto;aspect-ratio:2/3;object-fit:cover;border-radius:8px;background:#1c1d1f}.related span{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;margin-top:8px;font-size:14px;line-height:1.4}@media(prefers-color-scheme:light){.cinemas details,.cinemas details:last-of-type{border-color:#dcdee2}html .sfx{--sfx-card:#fff;--sfx-off:#f1f2f4;--sfx-text:#1c1d1f;--sfx-sub:#5f5f58;--sfx-line:#dcdee2;--sfx-gold:#8a6b21}}</style>';

function renderPage(work) {
  const label = work.year ? `${work.title}（${work.year}）` : work.title;
  const pageTitle = pageTitleOf(work, label), lead = work.current ? leadOf(work) : '';
  const facts = [];
  if (work.director) facts.push(`監督：${work.director}`);
  if (work.cast.length) facts.push(`出演：${work.cast.join('、')}`);
  if (work.runtime) facts.push(`上映時間：${work.runtime}分`);
  if (work.genres.length) facts.push(`ジャンル：${work.genres.map(g => GENRE_WORDS[g] || g).join('、')}`);
  const places = (work.places || []).map(([name]) => name);
  const watch = [];
  if (work.flatrate?.length) watch.push(`見放題：${work.flatrate.join('、')}`);
  if (work.rent?.length) watch.push(`レンタル：${work.rent.join('、')}`);
  const description = [lead ? `${label}：${lead}` : `${label}の上映・配信情報。`, work.director ? `監督：${work.director}。` : '', watch[0] ? `${watch[0]}。` : '', lead ? '' : '上映方式のおすすめはCinelvaで確認。'].join('');
  const url = `${ORIGIN}/movie/${work.id}/`;
  const jsonLd = {
    '@context': 'https://schema.org', '@type': 'Movie', name: work.title, url,
    ...(work.originalTitle && work.originalTitle !== work.title ? { alternateName: work.originalTitle } : {}),
    ...(work.year ? { datePublished: work.year } : {}),
    ...(work.poster ? { image: `https://image.tmdb.org/t/p/w500${work.poster}` } : {}),
    ...(work.director ? { director: { '@type': 'Person', name: work.director } } : {}),
    ...(work.cast.length ? { actor: work.cast.map(name => ({ '@type': 'Person', name })) } : {}),
  };
  const detail = `/search.html?id=${work.id}`;
  return `<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style id="cinelvaNoDoubleTapZoom">html{touch-action:manipulation}</style>
<title>${esc(pageTitle)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website"><meta property="og:site_name" content="Cinelva">
<meta property="og:title" content="${esc(pageTitle)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${url}">
<meta property="og:image" content="${OG_IMAGE}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${OG_IMAGE}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>
<style>:root{color-scheme:dark light}body{margin:0;background:#0a0a0a;color:#f5f5f5;font-family:-apple-system,BlinkMacSystemFont,"Helvetica Neue","Hiragino Sans","Yu Gothic",sans-serif;line-height:1.7}main{max-width:720px;margin:auto;padding:28px 18px 60px}a{color:inherit}h1{font-size:26px;line-height:1.35;margin:0 0 4px}.orig{color:#999;margin:0 0 18px}ul{padding:0;margin:0 0 22px;list-style:none}li{padding:8px 0;border-top:1px solid #292929}.cta.icon{display:flex!important;align-items:center;justify-content:center;gap:8px}.cta.icon svg{flex:none}.cta.second{background:none!important;color:inherit!important;border:1px solid currentColor}.cta{display:block;text-align:center;background:#f5f5f5;color:#0a0a0a;border-radius:12px;padding:14px;font-weight:800;text-decoration:none;margin:22px 0 10px}.top{display:grid;grid-template-columns:minmax(0,1fr);gap:20px;margin:0 0 22px}.top.has{grid-template-columns:min(38%,220px) minmax(0,1fr);align-items:start}.top img{display:block;width:100%;height:auto;aspect-ratio:2/3;object-fit:cover;border-radius:8px;background:#1c1d1f}.top ul{margin:0;font-size:14px;line-height:1.6}.brand{display:inline-block;margin:0 0 22px;font:700 24px/1 Georgia,"Times New Roman",serif;letter-spacing:-.02em;color:#b18e60;text-decoration:none}@media(max-width:599px){h1{font-size:22px}}.sub{display:flex;gap:16px;flex-wrap:wrap;font-size:14px;color:#aaa}.note{font-size:12px;color:#777;margin-top:26px}@media(prefers-color-scheme:light){body{background:#ffffff;color:#1c1d1f}.orig,.sub,.note{color:#62666c}li{border-color:#dcdee2}.cta{background:#1c1d1f;color:#ffffff}}</style>${work.current ? CURRENT_STYLE : ''}
</head><body><main>
<a class="brand" href="/">Cinelva</a>
<div class="top${work.poster ? ' has' : ''}">${work.poster ? `<img src="https://image.tmdb.org/t/p/w342${work.poster}" width="342" height="513" alt="${esc(work.title)}のポスター" referrerpolicy="no-referrer">` : ''}<div>
<h1>${esc(label)}</h1>
${work.originalTitle && work.originalTitle !== work.title ? `<p class="orig">${esc(work.originalTitle)}</p>` : '<p class="orig"></p>'}
<ul>${facts.map(line => `<li>${esc(line)}</li>`).join('')}</ul></div></div>
${lead ? `<p class="lead">${esc(lead)}</p>` : ''}${showtimesButton(work)}${watch.length ? `<ul>${watch.map(line => `<li>${esc(line)}</li>`).join('')}</ul>` : ''}
${places.length ? `<ul><li>舞台：<a href="/movie-map?film=${work.id}">${esc(places.join('、'))}</a></li></ul>
` : ''}${work.screeningHtml || ''}${theaterSection(work)}${arrivalSection(work)}<a class="cta${work.showtimes ? ' second' : ''}" href="${detail}">${work.current ? '予告編を見る・この作品を記録する' : 'Cinelvaで上映方式・配信の詳細を見る'}</a>${work.current ? relatedSection(work) : ''}
<div class="sub"><a href="/experience">上映方式ガイド</a><a href="/discover">映画作品を探す</a><a href="/">カレンダー</a></div>
<p class="note">${work.checkedAt ? `配信状況の確認日：${esc(work.checkedAt)}。` : ''}情報は変更される場合があります。This product uses the TMDB API but is not endorsed or certified by TMDB. <a href="/credits.html">クレジット</a></p>
</main></body></html>
`;
}

/* English version of a work page, for films with an English title (from TMDB, or our own wording in i18n/en-names.json). */
const OTHER_SCRIPT_JA = /[ぁ-んァ-ヶ一-龥]/;
/* US services and US opening day by film number; the English pages are for the United States. */
function usFacts(root) {
  const watch = readJson(root, 'us/availability.json'), crew = readJson(root, 'en-crew.json')?.films || {};
  if (!watch?.movies) return null;
  return id => { const row = watch.movies[id]; const of = kind => (row?.[watch.kinds.indexOf(kind) + 1] || []).map(n => watch.names[n]); return { flatrate: of('flatrate'), rent: of('rent'), checkedAt: row ? row[0].slice(0, 10) : '', opened: crew[id]?.[0] || '' }; };
}
const usDay = d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
function renderEnglishPage(work, english, us = null) {
  const known = english.film(work.id), name = known.title || english.translate(work.title || ''); if (!name || OTHER_SCRIPT_JA.test(name)) return '';
  const film = { ...known, title: name }, here = us && us(work.id);
  const html = renderPage({ ...work, ...(here ? { flatrate: here.flatrate, rent: here.rent, checkedAt: here.checkedAt } : {}), current: false, formats: null, arrivals: null, screeningHtml: '', places: (work.places || []).map(([, name]) => [name]), title: film.title, originalTitle: '', director: (film.directors || []).map(d => d[1]).join(', ') || english.translate(work.director), cast: (film.cast || []).slice(0, 4).map(c => c[1]).concat(film.cast ? [] : work.cast.map(english.translate)) });
  const out = english.html(html);
  return (here ? out.replace(/(<meta [^>]*content="Where to watch [^"]*?) in Japan, with/g, '$1 in the United States, with').replace('Availability in Japan checked', 'Availability in the United States checked').replace('<li>Runtime:', m => (here.opened ? `<li>US release: ${usDay(here.opened)}</li>` : '') + m) : out).replace('<li>舞台：<a', '<li>Set in: <a')
    /* A name whose reading is not confirmed stays in Japanese; the words around it do not. */
    .replace(/>(監督|出演)：([^<]+)</g, (_, label, names) => `>${label === '監督' ? 'Director' : 'Cast'}: ${names.split('、').map(english.translate).join(', ')}<`).replace(/(https:\/\/cinelva\.app|href=")\/(movie\/|movie-map|search|experience|discover|credits)/g, '$1/en/$2').replace('href="/"', 'href="/en/"').replace(/href="\/"/g, 'href="/en/"')
    .replace('<link rel="canonical"', `<link rel="alternate" hreflang="ja" href="${ORIGIN}/movie/${work.id}/"><link rel="canonical"`).replace('<html lang="ja"', '<html lang="en"');
}

function renderSitemap(works, lastmod, extra = []) {
  const mod = lastmod ? `<lastmod>${lastmod}</lastmod>` : '';
  const urls = [...STATIC_ROUTES.map(route => `${ORIGIN}${route}`), ...works.map(work => `${ORIGIN}/movie/${work.id}/`), ...extra.map(route => `${ORIGIN}${route}`)];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `<url><loc>${esc(u)}</loc>${mod}</url>`).join('\n')}\n</urlset>\n`;
}

const ROBOTS = `User-agent: *\nAllow: /\n\nSitemap: ${ORIGIN}/sitemap.xml\n`;

function writeMoviePages(root, output, english = null) {
  const us = english ? usFacts(root) : null;
  const { works: all, generatedAt } = collectWorks(root);
  const works = all.filter(hasSubstance).sort((a, b) => Number(a.id) - Number(b.id));
  const extra = english ? STATIC_ROUTES.filter(r => !r.startsWith('/en')).map(r => (r === '/my-best10' ? '' : `/en${r}`)).filter(Boolean) : [];
  for (const work of works) {
    const dir = path.join(output, 'movie', work.id);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.html'), renderPage(work));
    let page = ''; try { page = english ? renderEnglishPage(work, english, us) : ''; } catch (error) { console.error('English work page skipped:', work.id, error.message); }
    if (page) { const to = path.join(output, 'en', 'movie', work.id); fs.mkdirSync(to, { recursive: true }); fs.writeFileSync(path.join(to, 'index.html'), page); extra.push(`/en/movie/${work.id}/`); }
  }
  fs.writeFileSync(path.join(output, 'sitemap.xml'), renderSitemap(works, generatedAt, extra));
  fs.writeFileSync(path.join(output, 'robots.txt'), ROBOTS);
  return { pages: works.length, skipped: all.length - works.length };
}

module.exports = { theatersByFormat, nameReader, OTHER_SCRIPT, collectWorks, hasSubstance, renderPage, renderSitemap, writeMoviePages, ROBOTS };
