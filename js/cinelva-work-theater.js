/* 作品画面の先頭に、その映画の場面写真を映した劇場を置く。
 * 方式・料金・理由・おすすめは、下の「どの上映方式？」のカードから読み取るので、必ず同じ内容になる。
 * 劇場(js/cinelva-theater.js)は画面が出たあとに読み込み、3Dが使えない端末では場面写真のまま表示する。 */
(() => {
'use strict';
const NUMBER = { standard: 0, dolby_cinema: 1, imax: 3, screenx: 7, '4dx': 5, mx4d: 6 };
const ORDER = ['imax', 'gt', 'dolby_cinema', 'screenx', '4dx', 'mx4d', 'standard'];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const picture = url => (String(url || '').match(/^https:\/\/image\.tmdb\.org\/t\/p\/\w+(\/[\w-]+\.(?:jpg|jpeg|png|webp))$/i) || [])[1] || '';

/* 公開が確認できた方式だけを並べる */
function formats(detail, movie) {
  const text = (card, selector) => { const node = card.querySelector(selector); if (!node) return ''; const copy = node.cloneNode(true); copy.querySelectorAll('span').forEach(s => s.remove()); return copy.textContent.trim().replace(/\s*\n\s*/g, ' '); };
  const list = [...detail.querySelectorAll('[data-screening-section] [data-format-key][data-released="true"]')].map(card => {
    const key = card.dataset.formatKey;
    return { key, v: NUMBER[key], name: card.querySelector('.sfxHead b')?.textContent.trim() || '', price: text(card, '.sfxPrice'), why: text(card, '.sfxReason'), pick: card.classList.contains('recommended') };
  }).filter(f => f.v !== undefined && f.name);
  const ratio = String(movie.screening_format_evidence?.imax_expanded_ratio || ''), imax = list.find(f => f.key === 'imax');
  if (imax && /^(1\.43|mixed)$/.test(ratio)) list.push({ ...imax, key: 'gt', v: 4, name: 'IMAX GT', pick: false });
  return list.sort((a, b) => ORDER.indexOf(a.key) - ORDER.indexOf(b.key));
}

let root = null, current = null;
function fill() {
  const list = formats(current.detail, current.movie), bar = root.querySelector('.f3dTop'), stage = root.querySelector('.ratioStage'), out = root.querySelector('.wtVerdict');
  const first = list.find(f => f.pick) || list.find(f => f.key === 'standard') || { v: 0 };
  const show = f => {
    stage.dataset.v = f.v; bar.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.v) === f.v)));
    out.innerHTML = f.name ? `<b>${esc(f.name)}${f.pick ? '<i>おすすめ</i>' : ''}</b><strong>${esc(f.price)}</strong><p>${esc(f.why)}</p>` : '';
  };
  bar.innerHTML = list.length > 1 ? list.map(f => `<button type="button" data-v="${f.v}">${esc(f.name.replace('通常上映', '通常'))}</button>`).join('') : '';
  bar.hidden = out.hidden = list.length < 2;
  bar.querySelectorAll('button').forEach((b, i) => { b.onclick = () => { show(list[i]); bar.scrollTo({ left: b.offsetLeft - (bar.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' }); }; });
  show(first);
}

function mount(detail, movie) {
  const path = picture(movie.backdrop); root = null; if (!path) return;
  root = document.createElement('section'); root.id = 'ratioSlider'; root.className = 'ratioSlider workTheater'; root.setAttribute('aria-label', 'この映画を劇場で観たときの見え方'); current = { detail, movie };
  root.innerHTML = `<img class="wtStill" src="https://image.tmdb.org/t/p/w780${path}" alt="${esc(movie.title)}の場面写真" crossorigin="anonymous"><div class="f3dTop wtFormats" role="group" aria-label="上映方式"></div><div class="ratioStage" data-v="0"></div><div class="wtVerdict" aria-live="polite"></div>`;
  detail.prepend(root); fill();
  const e = movie.screening_format_evidence || {}, wide = !!e.imax_expanded_ratio && !['none', 'unknown'].includes(e.imax_expanded_ratio);
  const mine = root, start = () => {
    if (root !== mine || !mine.isConnected) return;
    window.CinelvaTheaterStill = { images: [`https://image.tmdb.org/t/p/w1920_and_h1080_bestv2${path}`], bars: !wide };
    const s = document.createElement('script'); s.src = 'js/cinelva-theater.js?v=20261227work4'; s.onload = s.onerror = () => s.remove(); document.head.append(s);
  };
  /* 作品情報を先に出し、手が空いてから劇場を読み込む */
  const later = () => (window.requestIdleCallback ? requestIdleCallback(start, { timeout: 1500 }) : setTimeout(start, 400));
  if (document.readyState === 'complete') later(); else addEventListener('load', later, { once: true });
}
/* 上映中かどうかは後から分かることがある。カードが出たり消えたりしたら方式も合わせる */
const refresh = () => { if (root && root.isConnected) { const v = root.querySelector('.f3dTop').childElementCount, n = formats(current.detail, current.movie).length; if ((n > 1 ? n : 0) !== v) fill(); } };
window.CinelvaWorkTheater = { mount, refresh, formats };
})();
