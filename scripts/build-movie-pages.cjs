'use strict';
// Generates one static, crawlable page per work (/movie/<tmdb id>/), plus sitemap.xml and robots.txt.
// Pages carry only factual metadata already shipped in data/ (no synopsis, no ratings) and, by the owner's
// decision of 2026-12-27, the same TMDB poster as the rest of the site, with the TMDB credit below. The interactive detail view stays in search.html?id=<id>.
const fs = require('node:fs');
const path = require('node:path');
const jaTitles = require('./ja-titles.cjs');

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

function collectWorks(root) {
  const byId = new Map(), japanese = jaTitles.titleMap(root), posters = jaTitles.posterMap(root), readable = nameReader(root);
  const posterOf = value => { const file = posterPath(value); return posters.get(file) || file; };
  const directorsOf = (id, names) => (OTHER_SCRIPT.test(names) ? readable(id, names.split(/[,、]\s*/).filter(Boolean), 'directors').join('、') : names);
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
      year: prev.year || year(movie.date || movie.release_date || movie.year || movie.release_year),
      poster: prev.poster || posterOf(movie.poster),
      director: prev.director || directorsOf(id, String(movie.director || '').trim()),
      cast: prev.cast?.length ? prev.cast : readable(id, list(movie.cast).slice(0, 4), 'cast'),
      runtime: prev.runtime || (Number(movie.runtime) > 0 ? Number(movie.runtime) : 0),
      genres: prev.genres?.length ? prev.genres : list(movie.genres).slice(0, 4),
      ...extra,
    });
  };
  for (const movie of readJson(root, 'movies.json')?.movies || []) add(movie);
  for (const movie of readJson(root, 'now_playing.json')?.movies || []) add(movie, { nowPlaying: true });
  for (const movie of readJson(root, 'discover-catalog.json')?.movies || []) add(movie);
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
  return { works: [...byId.values()], generatedAt: String(availability.generated_at || '').slice(0, 10) };
}

// A page needs something beyond a bare title to be worth indexing.
const hasSubstance = work => Boolean(work.director || work.cast.length || work.flatrate?.length || work.rent?.length);

function renderPage(work) {
  const label = work.year ? `${work.title}（${work.year}）` : work.title;
  const pageTitle = `${label}｜上映・配信情報 | Cinelva`;
  const facts = [];
  if (work.director) facts.push(`監督：${work.director}`);
  if (work.cast.length) facts.push(`出演：${work.cast.join('、')}`);
  if (work.runtime) facts.push(`上映時間：${work.runtime}分`);
  if (work.genres.length) facts.push(`ジャンル：${work.genres.join('、')}`);
  const places = (work.places || []).map(([name]) => name);
  const watch = [];
  if (work.flatrate?.length) watch.push(`見放題：${work.flatrate.join('、')}`);
  if (work.rent?.length) watch.push(`レンタル：${work.rent.join('、')}`);
  const description = [`${label}の上映・配信情報。`, work.director ? `監督：${work.director}。` : '', watch[0] ? `${watch[0]}。` : '', '上映方式のおすすめはCinelvaで確認。'].join('');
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
<style>:root{color-scheme:dark light}body{margin:0;background:#0a0a0a;color:#f5f5f5;font-family:-apple-system,BlinkMacSystemFont,"Helvetica Neue","Hiragino Sans","Yu Gothic",sans-serif;line-height:1.7}main{max-width:720px;margin:auto;padding:28px 18px 60px}a{color:inherit}h1{font-size:26px;line-height:1.35;margin:0 0 4px}.orig{color:#999;margin:0 0 18px}ul{padding:0;margin:0 0 22px;list-style:none}li{padding:8px 0;border-top:1px solid #292929}.cta{display:block;text-align:center;background:#f5f5f5;color:#0a0a0a;border-radius:12px;padding:14px;font-weight:800;text-decoration:none;margin:22px 0 10px}.top{display:grid;grid-template-columns:minmax(0,1fr);gap:20px;margin:0 0 22px}.top.has{grid-template-columns:min(38%,220px) minmax(0,1fr);align-items:start}.top img{display:block;width:100%;height:auto;aspect-ratio:2/3;object-fit:cover;border-radius:8px;background:#1c1d1f}.top ul{margin:0;font-size:14px;line-height:1.6}.brand{display:inline-block;margin:0 0 22px;font:700 24px/1 Georgia,"Times New Roman",serif;letter-spacing:-.02em;color:#b18e60;text-decoration:none}@media(max-width:599px){h1{font-size:22px}}.sub{display:flex;gap:16px;flex-wrap:wrap;font-size:14px;color:#aaa}.note{font-size:12px;color:#777;margin-top:26px}@media(prefers-color-scheme:light){body{background:#ffffff;color:#1c1d1f}.orig,.sub,.note{color:#62666c}li{border-color:#dcdee2}.cta{background:#1c1d1f;color:#ffffff}}</style>
</head><body><main>
<a class="brand" href="/">Cinelva</a>
<div class="top${work.poster ? ' has' : ''}">${work.poster ? `<img src="https://image.tmdb.org/t/p/w342${work.poster}" width="342" height="513" alt="${esc(work.title)}のポスター" referrerpolicy="no-referrer">` : ''}<div>
<h1>${esc(label)}</h1>
${work.originalTitle && work.originalTitle !== work.title ? `<p class="orig">${esc(work.originalTitle)}</p>` : '<p class="orig"></p>'}
<ul>${facts.map(line => `<li>${esc(line)}</li>`).join('')}</ul></div></div>
${watch.length ? `<ul>${watch.map(line => `<li>${esc(line)}</li>`).join('')}</ul>` : ''}
${places.length ? `<ul><li>舞台：<a href="/movie-map?film=${work.id}">${esc(places.join('、'))}</a></li></ul>
` : ''}<a class="cta" href="${detail}">Cinelvaで上映方式・配信の詳細を見る</a>
<div class="sub"><a href="/experience">上映方式ガイド</a><a href="/discover">映画作品を探す</a><a href="/">カレンダー</a></div>
<p class="note">${work.checkedAt ? `配信状況の確認日：${esc(work.checkedAt)}。` : ''}情報は変更される場合があります。This product uses the TMDB API but is not endorsed or certified by TMDB. <a href="/credits.html">クレジット</a></p>
</main></body></html>
`;
}

/* English version of a work page, for films with an English title (from TMDB, or our own wording in i18n/en-names.json). */
const OTHER_SCRIPT_JA = /[ぁ-んァ-ヶ一-龥]/;
function renderEnglishPage(work, english) {
  const known = english.film(work.id), name = known.title || english.translate(work.title || ''); if (!name || OTHER_SCRIPT_JA.test(name)) return '';
  const film = { ...known, title: name };
  const html = renderPage({ ...work, places: (work.places || []).map(([, name]) => [name]), title: film.title, originalTitle: '', director: (film.directors || []).map(d => d[1]).join(', ') || english.translate(work.director), cast: (film.cast || []).slice(0, 4).map(c => c[1]).concat(film.cast ? [] : work.cast.map(english.translate)) });
  return english.html(html).replace('<li>舞台：<a', '<li>Set in: <a')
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
  const { works: all, generatedAt } = collectWorks(root);
  const works = all.filter(hasSubstance).sort((a, b) => Number(a.id) - Number(b.id));
  const extra = english ? STATIC_ROUTES.filter(r => !r.startsWith('/en')).map(r => (r === '/my-best10' ? '' : `/en${r}`)).filter(Boolean) : [];
  for (const work of works) {
    const dir = path.join(output, 'movie', work.id);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.html'), renderPage(work));
    let page = ''; try { page = english ? renderEnglishPage(work, english) : ''; } catch (error) { console.error('English work page skipped:', work.id, error.message); }
    if (page) { const to = path.join(output, 'en', 'movie', work.id); fs.mkdirSync(to, { recursive: true }); fs.writeFileSync(path.join(to, 'index.html'), page); extra.push(`/en/movie/${work.id}/`); }
  }
  fs.writeFileSync(path.join(output, 'sitemap.xml'), renderSitemap(works, generatedAt, extra));
  fs.writeFileSync(path.join(output, 'robots.txt'), ROBOTS);
  return { pages: works.length, skipped: all.length - works.length };
}

module.exports = { nameReader, OTHER_SCRIPT, collectWorks, hasSubstance, renderPage, renderSitemap, writeMoviePages, ROBOTS };
