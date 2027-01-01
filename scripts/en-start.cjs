'use strict';
// The opening of the English home page: what works in any country comes first, the calendar for Japan after it.
const fs = require('node:fs'), path = require('node:path');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const IMAGE = 'https://image.tmdb.org/t/p/w342';

/* The same order as the rankings page shows first: rating weighted by votes. */
function topRated(root, film, count = 12) {
  const found = new Map(), walk = node => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== 'object') return;
    if (node.id && node.votes) { found.set(node.id, node); return; }
    Object.values(node).forEach(walk);
  };
  try { walk(JSON.parse(fs.readFileSync(path.join(root, 'data/rankings.json'), 'utf8')).rankings); } catch { return []; }
  const weight = m => { const v = Number(m.votes) || 0, r = Number(m.score) || 0; return v / (v + 500) * r + 500 / (v + 500) * 6.5; };
  return [...found.values()].sort((a, b) => weight(b) - weight(a)).map(m => ({ id: m.id, ja: m.title, title: film(m.id).title, poster: film(m.id).poster })).filter(m => m.title && m.poster).slice(0, count);
}

const STYLE = `<style id="enStartStyle">
.enStart{padding:20px 0 8px}.enStart *{box-sizing:border-box}html.enListing .enStart{display:none}
html body .enStart h1{font-size:clamp(25px,6.6vw,38px);line-height:1.16;letter-spacing:-.025em;font-weight:700;margin:0 0 16px;max-width:none;text-wrap:balance}
.enStart a{color:inherit;text-decoration:none}.enStart a:focus-visible{outline:2px solid currentColor;outline-offset:3px}
.enMap{position:relative;display:block;height:min(96vw,430px);border-radius:16px;overflow:hidden;color:#fff!important;background:radial-gradient(120% 90% at 50% 100%,#1d3f74 0,#0f2140 46%,#0a1322 100%)}
.enMap img{position:absolute;left:50%;top:33%;width:min(112vw,520px);height:auto;max-width:none;transform:translateX(-50%);border-radius:50%;box-shadow:0 0 46px 6px rgba(120,178,255,.5)}
.enMap .enWords{position:absolute;inset:0;padding:20px;display:flex;flex-direction:column;align-items:flex-start}
.enMap h2{font-size:21px;line-height:1.2;letter-spacing:-.01em;margin:0 0 6px;color:#fff}.enMap p{margin:0;font-size:14px;line-height:1.45;color:rgba(255,255,255,.82)}
.enMap .enGo{margin-top:auto;align-self:center;background:#fff;color:#16181c;font-size:15px;font-weight:700;border-radius:999px;padding:12px 24px;box-shadow:0 4px 18px rgba(0,0,0,.3)}
.enPair{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:20px}.enPair img{display:block;width:100%;height:auto;aspect-ratio:4/3;object-position:left center;object-fit:cover;border-radius:12px;background:#ebe7de}
.enPair h2{font-size:16px;line-height:1.25;margin:10px 0 2px}.enPair p{margin:0;font-size:13px;line-height:1.4;color:var(--muted)}
.enTop{margin-top:28px}.enTop header{display:flex;align-items:baseline;justify-content:space-between;margin-bottom:10px}.enTop h2,.enJapan{font-size:20px!important;line-height:1.2;margin:0}.enTop header a{font-size:14px;font-weight:600;padding:8px 0}
.enRow{display:flex;gap:10px;overflow-x:auto;scrollbar-width:none;margin:0 -16px;padding:0 16px;scroll-padding:0 16px}.enRow::-webkit-scrollbar{display:none}
.enRow a{flex:0 0 112px;font-size:12px;line-height:1.35;font-weight:600}.enRow img{display:block;width:112px;height:168px;object-fit:cover;border-radius:8px;background:var(--panel2);margin-bottom:6px}
html:not(.enListing) body .enJapanHead{margin-top:28px;padding-top:24px!important;border-top:1px solid var(--line)!important;scroll-margin-top:60px}
html body .enJapanHead .heroAction{white-space:normal!important;line-height:1.25}html body .enJapanHead .heroAction[href="rankings.html"]{display:none!important}
@media(min-width:760px){.enGrid{display:grid;grid-template-columns:1.35fr 1fr;gap:20px}.enMap{height:460px}.enMap img{width:620px;top:30%}.enMap h2{font-size:26px}.enPair{grid-template-columns:1fr;margin:0}.enPair a{display:grid;grid-template-rows:1fr auto}.enPair img{aspect-ratio:auto;height:160px}}
</style>`;

function start(root, film) {
  const films = JSON.parse(fs.readFileSync(path.join(root, 'data/movie-map.json'), 'utf8')).count, rounded = (Math.floor(films / 1000) * 1000).toLocaleString('en-US');
  const row = topRated(root, film).map(m => `<a href="search.html?id=${m.id}&amp;search=${encodeURIComponent(m.ja)}"><img src="${IMAGE}${esc(m.poster)}" alt="" width="112" height="168" loading="lazy" decoding="async">${esc(m.title)}</a>`).join('');
  /* A link to one list (?mode=…) or to the calendar's place skips the opening. */
  return `${STYLE}<script>if(/[?&](mode|date)=/.test(location.search))document.documentElement.classList.add('enListing');
/* Already on this page, the menu's Calendar only scrolls: close the menu over it. */
document.addEventListener('click',e=>{const link=e.target.closest&&e.target.closest('a[href$="#japan"]');if(link)link.closest('aside')?.querySelector('button')?.click()})</script>
<section class="enStart" aria-label="Start here"><h1>Explore movies, wherever you are</h1><div class="enGrid">
<a class="enMap" href="movie-map.html"><img src="/assets/en-start-globe.webp" alt="" width="880" height="880" fetchpriority="high"><span class="enWords"><h2>Where movies take place</h2><p>${rounded}+ films on one globe</p><span class="enGo">Open the map</span></span></a>
<div class="enPair"><a href="my-best10.html"><img src="/assets/best10-sample-en.webp" alt="" width="1200" height="630" loading="lazy"><span><h2>My Best 10</h2><p>Pick ten films, share the picture</p></span></a>
<a href="specials.html"><img src="/assets/poster-quiz-art.webp" alt="" style="object-position:center" loading="lazy"><span><h2>Movie quizzes</h2><p>Posters, cast links and more</p></span></a></div></div>
${row ? `<section class="enTop"><header><h2>Top rated</h2><a href="rankings.html">See all ›</a></header><div class="enRow">${row}</div></section>` : ''}</section>`;
}

/* Called with the finished English page; a page whose opening has changed is published as it is. */
function openEnglishHome(html, root, film) {
  const from = '<section class="hero"><h1>Movie calendar</h1>';
  if (!html.includes(from)) return html;
  const about = 'See where thousands of films take place on one globe, share your ten favorite movies, play movie quizzes and browse rankings. Plus what is showing in Japan.';
  return html.replace(from, `${start(root, film)}<section class="hero enJapanHead" id="japan"><h2 class="enJapan">Movie calendar: Japan</h2>`)
    .replace('<title>Cinelva</title>', '<title>Cinelva | Movie map, best 10 maker, quizzes and rankings</title>')
    .replace(/(<meta (?:name="description"|property="og:description") content=")[^"]*"/g, `$1${about}"`)
    .replace(/(<meta property="og:title" content=")[^"]*"/, '$1Cinelva | Explore movies, wherever you are"');
}
module.exports = { openEnglishHome, topRated };
