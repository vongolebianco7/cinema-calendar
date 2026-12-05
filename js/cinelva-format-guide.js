/* Cinelva 上映方式ガイド: 劇場/座席・料金・共有画像・海中シーンの動き。
 * 純粋ロジック(分類・料金計算)はNodeからテストできるようにUMDで公開する。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.CinelvaFormatGuide = api;
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => api.mount());
    else api.mount();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ---------- ④ 料金 ---------- */
  // 主要チェーンの公式料金案内（2026年12月確認）をもとにした追加料金の幅。劇場・作品で変わる。
  const SURCHARGES = [
    { key: 'imax', name: 'IMAX', min: 500, max: 800, note: 'IMAX GTの劇場は+800円' },
    { key: 'dolby_cinema', name: 'Dolby Cinema', min: 600, max: 700, note: '' },
    { key: 'screenx', name: 'ScreenX', min: 600, max: 700, note: '' },
    { key: '4dx', name: '4DX', min: 1000, max: 1200, note: 'ULTRA 4DXは+1,500円前後' },
    { key: 'mx4d', name: 'MX4D', min: 1100, max: 1300, note: '' },
    { key: 'atmos', name: 'Dolby Atmos（音響のみ）', min: 100, max: 200, note: '追加料金なしの劇場もあり' },
    { key: '3d', name: '3D', min: 300, max: 500, note: 'メガネ持参で200円引きの劇場あり' }
  ];
  const BASE_PRICES = [
    { id: 'general', label: '一般', min: 2000, max: 2200 },
    { id: 'service', label: 'サービスデー（水曜など）', min: 1300, max: 1400 },
    { id: 'late', label: 'レイトショー', min: 1500, max: 1600 },
    { id: 'ponta', label: 'Pontaパス割', min: 1100, max: 1400 }
  ];
  function priceRange(baseId, surchargeKey) {
    const b = BASE_PRICES.find(x => x.id === baseId) || BASE_PRICES[0];
    const s = SURCHARGES.find(x => x.key === surchargeKey) || { min: 0, max: 0 };
    return { min: b.min + s.min, max: b.max + s.max };
  }
  const PRICE_SOURCES = [
    { label: '109シネマズ 料金案内（公式PDF）', url: 'https://109cinemas.net/images/theater/20260528/20260528price_all.pdf' },
    { label: 'TOHOシネマズ 川崎 料金（公式）', url: 'https://www.tohotheater.jp/theater/010/price.html' }
  ];

  /* ---------- ② 劇場・座席 ---------- */
  const SEATS = [
    { key: 'imax', name: 'IMAX', rows: [0.45, 0.8], cols: [0.2, 0.8], text: '中央よりやや後ろ。画面が上下いっぱいに視界を覆う位置です。GTは前方だと見上げ続けて首が疲れます。' },
    { key: 'dolby_cinema', name: 'Dolby Cinema', rows: [0.4, 0.75], cols: [0.25, 0.75], text: '客席の真ん中あたり。音の聞こえ方がいちばん整う位置です。' },
    { key: 'motion', name: '4DX / MX4D', rows: [0.35, 0.8], cols: [0.2, 0.8], text: '揺れや効果はどの席も同じなので、画面全体が見える中央付近に。飲み物はふた付きがおすすめ。' },
    { key: 'screenx', name: 'ScreenX', rows: [0.6, 1], cols: [0.3, 0.7], text: '後方の中央。左右の壁の映像まで視界に入ります。前方や端の席では側面が見えにくくなります。' },
    { key: 'standard', name: '通常上映', rows: [0.5, 0.85], cols: [0.25, 0.75], text: '中央からやや後ろ。画面全体が首を動かさずに収まる位置です。' }
  ];

  /* ---------- browser ---------- */
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const yen = n => n.toLocaleString('ja-JP') + '円';
  const fetchJson = url => fetch(url).then(r => (r.ok ? r.json() : null)).catch(() => null);
  function seatMap(seat) {
    const R = 8, C = 12; let cells = '';
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
      const rr = (r + 0.5) / R, cc = (c + 0.5) / C;
      const on = rr >= seat.rows[0] && rr <= seat.rows[1] && cc >= seat.cols[0] && cc <= seat.cols[1];
      cells += '<i class="' + (on ? 'on' : '') + '"></i>';
    }
    return '<div class="fgSeatMap" role="img" aria-label="' + esc(seat.name) + 'のおすすめ座席の範囲"><div class="fgScreen' + (seat.key === 'screenx' ? ' wide' : '') + '">SCREEN</div><div class="fgSeats">' + cells + '</div></div>';
  }

  async function renderTheater(host) {
    const tf = await fetchJson('data/theater_formats.json');
    const screens = (tf && tf.screens) || [];
    const count = f => new Set(screens.filter(s => s.format === f).map(s => s.theater)).size;
    const fmtLinks = [['IMAX', 'IMAX'], ['Dolby Cinema', 'Dolby Cinema'], ['Dolby Atmos', 'Dolby Atmos'], ['4DX', '4DX'], ['MX4D', 'MX4D'], ['ScreenX', 'SCREENX']];
    const imaxCount = count('IMAX') + count('IMAXレーザー') + count('IMAX GT');
    host.innerHTML =
      '<h3 class="fgH3">どの席がいい？</h3><p class="fgLead">明るい部分がおすすめの範囲の目安です。劇場の形で多少変わります。</p>' +
      '<div class="fgSeatGrid">' + SEATS.map(s => '<article class="fgSeat"><b>' + esc(s.name) + '</b>' + seatMap(s) + '<p>' + esc(s.text) + '</p></article>').join('') + '</div>' +
      '<h3 class="fgH3">方式ごとの映画館</h3><div class="fgFmtLinks">' + fmtLinks.map(([label, f]) => {
        const n = f === 'IMAX' ? imaxCount : count(f);
        return '<a href="theaters.html?format=' + encodeURIComponent(f) + '"><b>' + esc(label) + '</b><span>' + n + '館</span></a>';
      }).join('') + '</div>';
  }

  // 料金のものさし: 一般料金と割引料金の合計(追加料金込み)を、同じ目盛りの上に帯で並べる。
  const SCALE = { min: 1000, max: 3600 };
  const at = v => (v - SCALE.min) / (SCALE.max - SCALE.min) * 100;
  const span = r => yen(r.min).replace('円', '') + (r.max !== r.min ? '〜' + yen(r.max) : '円');
  const band = (cls, r) => '<i class="' + cls + '" style="left:' + at(r.min).toFixed(1) + '%;width:' + (at(r.max) - at(r.min)).toFixed(1) + '%"></i>';
  const RULER_ROWS = [{ key: 'standard', name: '通常上映', min: 0, max: 0 }].concat(SURCHARGES);
  function rulerHtml(discountId) {
    const d = BASE_PRICES.find(x => x.id === discountId) || BASE_PRICES[1];
    const guide = band('fgGuide', priceRange('general', 'standard'));
    return RULER_ROWS.map(s => {
      const g = priceRange('general', s.key), c = priceRange(d.id, s.key);
      return '<div class="fgRule" data-key="' + s.key + '"><div class="fgRuleHead"><b>' + esc(s.name) + '</b><span>' + (s.max ? '+' + span(s) : '追加なし') + '</span></div>' +
        '<div class="fgTrack">' + guide + band('fgOff', c) + band('fgFull', g) + '</div>' +
        '<div class="fgNums"><span class="off">' + span(c) + '</span><span class="full">' + span(g) + '</span></div></div>';
    }).join('') + '<div class="fgAxis">' + [1000, 2000, 3000].map(v => '<span style="left:' + at(v).toFixed(1) + '%">' + yen(v) + '</span>').join('') + '</div>';
  }
  function renderPrice(host) {
    const discounts = BASE_PRICES.filter(b => b.id !== 'general');
    host.innerHTML =
      '<h3 class="fgH3">料金のものさし</h3><p class="fgLead">金色が一般、青が割引の合計額です。薄い縦の帯は、一般で通常上映を観る金額です。</p>' +
      '<div class="fgChips" role="group" aria-label="比べる割引">' + discounts.map((b, n) => '<button type="button" data-discount="' + b.id + '" aria-pressed="' + (n === 0) + '">' + esc(b.label.replace('（水曜など）', '')) + '</button>').join('') + '</div>' +
      '<div class="fgRuler" id="fgRuler" aria-live="polite">' + rulerHtml(discounts[0].id) + '</div>' +
      '<p class="fgLead">主要な映画館チェーンの料金案内（2026年12月確認）をもとにした幅です。IMAX GTの劇場は+800円、ULTRA 4DXは+1,500円前後です。招待券や一部の割引は特殊上映に使えない劇場があります。</p>' +
      '<div class="fgLinks"><a class="fgMore" href="theaters.html#discounts">劇場ごとの割引を見る →</a>' +
      PRICE_SOURCES.map(s => '<a class="fgSrc" href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.label) + ' ↗</a>').join('') + '</div>';
    const chips = [...host.querySelectorAll('[data-discount]')];
    chips.forEach(c => c.addEventListener('click', () => {
      host.querySelector('#fgRuler').innerHTML = rulerHtml(c.dataset.discount);
      chips.forEach(x => x.setAttribute('aria-pressed', String(x === c)));
    }));
  }

  /* ---------- ⑥ 判定結果の整理と共有画像 ---------- */
  function wrapLines(ctx, text, maxWidth) {
    const lines = []; let line = '';
    for (const ch of String(text)) { if (ctx.measureText(line + ch).width > maxWidth && line) { lines.push(line); line = ch; } else line += ch; }
    if (line) lines.push(line); return lines;
  }
  function loadImage(url) {
    return new Promise(resolve => { if (!url) return resolve(null); const img = new Image(); const t = setTimeout(() => resolve(null), 6000);
      img.crossOrigin = 'anonymous'; img.onload = () => { clearTimeout(t); resolve(img); }; img.onerror = () => { clearTimeout(t); resolve(null); }; img.src = url; });
  }
  async function shareCanvas(data) {
    const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const ctx = cv.getContext('2d');
    const font = '"Hiragino Sans","Yu Gothic",-apple-system,sans-serif';
    ctx.fillStyle = '#0b0d10'; ctx.fillRect(0, 0, W, H);
    const poster = await loadImage(data.poster);
    let y = 90;
    if (poster) { const ph = 560, pw = Math.round(ph * poster.width / poster.height); ctx.drawImage(poster, (W - pw) / 2, y, pw, ph); y += ph + 60; } else y = 420;
    ctx.textAlign = 'center'; ctx.fillStyle = '#f4efe5'; ctx.font = '800 56px ' + font;
    wrapLines(ctx, data.title, W - 160).slice(0, 2).forEach(l => { ctx.fillText(l, W / 2, y); y += 70; });
    y += 20; ctx.fillStyle = '#cdbfa9'; ctx.font = '700 34px ' + font; ctx.fillText('この映画は', W / 2, y); y += 84;
    ctx.fillStyle = '#ffffff'; ctx.font = '800 76px ' + font; ctx.fillText(data.format + 'で観るべき', W / 2, y); y += 80;
    ctx.fillStyle = '#e5b64d'; ctx.font = '700 60px ' + font; ctx.fillText(data.stars, W / 2, y); y += 70;
    ctx.fillStyle = '#b8bec6'; ctx.font = '500 32px ' + font;
    wrapLines(ctx, data.reason, W - 200).slice(0, 3).forEach(l => { ctx.fillText(l, W / 2, y); y += 46; });
    ctx.fillStyle = '#8b9099'; ctx.font = '700 30px ' + font; ctx.fillText('Cinelva 上映方式ガイド', W / 2, H - 60);
    return cv;
  }
  async function shareRecommendation(btn) {
    const out = document.getElementById('formatResult'); if (!out) return;
    const data = {
      title: (out.querySelector('.decisionNote b') || {}).textContent || '',
      format: (out.querySelector('.formatBestHead b') || {}).textContent || '',
      stars: (out.querySelector('.formatBestHead strong') || {}).textContent || '',
      reason: (out.querySelector('.formatBestReason') || {}).textContent || '',
      poster: (document.querySelector('#formatSelectedMovie img') || {}).src || ''
    };
    btn.disabled = true; const label = btn.textContent; btn.textContent = '画像を作成中…';
    try {
      const cv = await shareCanvas(data);
      let blob = null; try { blob = await new Promise(r => cv.toBlob(r, 'image/png')); } catch (_) { blob = null; }
      if (!blob) { data.poster = ''; blob = await new Promise(r => shareCanvas(data).then(c => c.toBlob(r, 'image/png'))); }
      const name = ('cinelva-' + data.title + '-' + data.format).replace(/[\\/:*?"<>|\s]/g, '-').slice(0, 80) + '.png';
      const file = typeof File === 'function' ? new File([blob], name, { type: 'image/png' }) : null;
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], text: data.title + 'は' + data.format + 'で観るべき #Cinelva' }); } catch (_) { /* キャンセル */ }
      } else {
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      }
    } finally { btn.disabled = false; btn.textContent = label; }
  }
  function enhanceResult(out) {
    if (!out.querySelector('.formatBest') || out.querySelector('.fgShare')) return;
    // 長い注釈は「判定のしくみ」にまとめ、本文と同じ大きさで読めるようにする。
    const notes = [...out.querySelectorAll(':scope > .decisionNote')].filter(n => /^※/.test(n.textContent.trim()));
    notes.forEach(n => {
      const d = document.createElement('details'); d.className = 'fgHow';
      d.innerHTML = '<summary>判定のしくみ</summary><p>星は、作品の特徴と上映方式の相性を示す目安です。公式に確認できた上映や仕様は「確認できた根拠」に分けて出しています。</p><p>IMAXは、IMAX向けの撮影か、上下に広がる画面を確認できた作品だけ採点します。通常の画面を大きく映すだけの拡大上映は点数なしです。</p><p>上映の有無や時間は劇場公式でご確認ください。</p>';
      n.replaceWith(d);
    });
    const best = out.querySelector('.formatBest');
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'fgShare'; btn.textContent = 'この判定を画像で共有';
    btn.addEventListener('click', () => shareRecommendation(btn));
    best.append(btn);
  }

  /* ---------- mount ---------- */
  const RENDERERS = { theater: ['fgTheater', renderTheater], price: ['fgPrice', renderPrice] };
  const done = new Set();
  function ensure(key) {
    if (key === 'theater' || key === 'price') { render('theater'); render('price'); }
  }
  function render(key) {
    const r = RENDERERS[key]; if (!r || done.has(key)) return; const host = document.getElementById(r[0]); if (!host) return;
    done.add(key); Promise.resolve(r[1](host)).catch(() => { host.innerHTML = '<p class="fgEmpty">読み込めませんでした。時間をおいてお試しください。</p>'; });
  }
  // 海中シーンの静止画に、光のゆらぎ・泡・漂う粒子を重ねて動かす（CSSは assets/format-guide.css）。
  function addSeaMotion() {
    document.querySelectorAll('.ratioViewport, .qScreen').forEach(el => {
      if (el.querySelector('.seaFx')) return;
      const fx = document.createElement('span'); fx.className = 'seaFx'; fx.setAttribute('aria-hidden', 'true');
      fx.innerHTML = '<i class="seaGlow"></i><i class="seaRays"></i><i class="seaSnow"></i><i class="seaFish f1"></i><i class="seaFish f2"></i><i class="seaFish f3"></i><i class="seaBubbles"></i>';
      el.append(fx);
    });
  }
  function mount() {
    if (typeof document === 'undefined' || !document.querySelector('.expTabs')) return;
    addSeaMotion();
    const prev = globalThis.switchExperienceTab;
    if (typeof prev === 'function' && !prev.__fg) {
      const wrapped = (key, scroll) => { prev(key, scroll); ensure(key); }; wrapped.__fg = true; globalThis.switchExperienceTab = wrapped;
    }
    document.querySelectorAll('[data-exp-tab]').forEach(t => t.addEventListener('click', () => ensure(t.dataset.expTab)));
    document.querySelectorAll('[data-exp-panel]').forEach(p => { if (!p.hidden) ensure(p.dataset.expPanel); });
    document.addEventListener('click', ev => { const el = ev.target.closest && ev.target.closest('[data-fg-go]'); if (el && globalThis.switchExperienceTab) globalThis.switchExperienceTab(el.dataset.fgGo, true); });
    const out = document.getElementById('formatResult');
    if (out && typeof MutationObserver === 'function') new MutationObserver(() => enhanceResult(out)).observe(out, { childList: true });
  }

  return { SURCHARGES, BASE_PRICES, priceRange, SEATS, mount };
});
