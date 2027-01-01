/* 4DX / MX4D の演出イメージ。客席の動きと風・水しぶき・光・煙を1つずつ順に描く(外部通信なし)。 */
(() => {
  'use strict';
  const root = document.getElementById('ratioSlider');
  if (!root) return;
  const stage = root.querySelector('.ratioStage'), chips = document.getElementById('fxChips');
  const canvas = document.createElement('canvas');
  canvas.className = 'fxCanvas'; canvas.setAttribute('aria-hidden', 'true'); stage.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const still = { get matches() { return calm.matches && root.dataset.motion !== 'on'; } };
  const SETS = {
    is4dx: [['tilt', '傾き・揺れ'], ['wind', '風'], ['water', '水しぶき'], ['light', '閃光'], ['smoke', '煙']],
    isMx4d: [['thump', '突き上げ'], ['air', '首元の風'], ['water', '水しぶき'], ['smoke', '煙']]
  };
  const DURATION = 2600;
  let kind = '', index = 0, pinned = false, start = 0, frame = 0, visible = true;
  const rnd = n => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

  const shade = (y0, y1, stops) => { const g = ctx.createLinearGradient(0, y0, 0, y1); stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c)); return g; };
  function path(d, fill, stroke, width) {
    ctx.beginPath(); d();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width || 1; ctx.stroke(); }
  }
  // 揺れるのは座席だけで、スクリーンは動かない。座席は引きの視点で描くので、動きを知らせる。
  function shake(fx, t) {
    const moving = !still.matches, roll = moving && fx === 'tilt' ? Math.sin(t * 4.2) : 0;
    const bob = !moving ? 0 : fx === 'tilt' ? Math.sin(t * 8.4) * .35 : fx === 'thump' ? -Math.pow(Math.max(0, Math.sin(t * 9)), 6) : 0;
    stage.dispatchEvent(new CustomEvent('fxmotion', { detail: { roll, bob } }));
  }
  // 演出は客席のあたりに細かく出し、スクリーンの映像は隠さない。top は客席の始まる高さ。
  const zone = h => { const top = h * (Number(stage.dataset.floor) || .66); return [top, h - top]; };
  // 客席の列(奥から手前)。y は列の高さ、s は座席の大きさ。
  const rows = (w, h) => (stage.dataset.rows || '.66:.074,.74:.094').split(',').map(v => { const [y, s] = v.split(':').map(Number); return { y: y * h, s: s * w }; });
  // 風: どの列の間も抜ける細く短い筋。
  function wind(w, h, t) {
    const list = rows(w, h), gust = .5 + .5 * Math.abs(Math.sin(t * 2.4));
    ctx.lineCap = 'round';
    list.forEach((row, r) => {
      for (let n = 0; n < 12; n++) {
        const i = r * 20 + n, len = w * (.05 + rnd(i) * .09), x = ((t * (.7 + rnd(i + 9) * .6) + rnd(i + 3)) % 1.3) * w - len, y = row.y + row.s * (rnd(i + 5) * 1.2);
        const g = ctx.createLinearGradient(x, 0, x + len, 0);
        g.addColorStop(0, 'rgba(220,240,255,0)'); g.addColorStop(1, 'rgba(220,240,255,' + (.55 * gust).toFixed(2) + ')');
        ctx.strokeStyle = g; ctx.lineWidth = .7 + rnd(i + 7) * .7;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + len / 2, y - 3, x + len, y); ctx.stroke();
      }
    });
  }
  // 首元の風: 各列の頭の高さから、小さな空気の粒が左右に短く吹き出す。
  function air(w, h, t) {
    rows(w, h).forEach((row, r) => {
      for (let n = 0; n < 6; n++) for (let i = 0; i < 9; i++) {
        const seed = r * 60 + n * 10 + i, p = (t * 1.2 + rnd(seed)) % 1, side = i % 2 ? 1 : -1, cx = w * (.1 + n * .16);
        const x = cx + side * (w * .008 + p * w * .03), y = row.y + row.s * .35 - p * row.s * .5 + (rnd(seed + 3) - .5) * 6;
        ctx.fillStyle = 'rgba(215,245,255,' + (.8 * (1 - p)).toFixed(2) + ')';
        ctx.beginPath(); ctx.arc(x, y, .6 + p * 1.2, 0, 7); ctx.fill();
      }
    });
  }
  // 水しぶき: すべての列で、前の座席の背から細かな霧が上がって落ちる。
  function water(w, h, t) {
    ctx.lineCap = 'round';
    rows(w, h).forEach((row, r) => {
      for (let n = 0; n < 190; n++) {
        const i = r * 200 + n, s = n % 6, q = (t * 1.1 + rnd(s + r * 7 + 50) * .25 + rnd(i + 6) * .18) % 1;
        const vx = (rnd(i) - .5) * row.s * 1.8, vy = row.s * (1.6 + rnd(i + 2) * 2), g = row.s * 4;
        const at = u => [w * (.1 + s * .16 + (r % 2) * .04) + vx * u, row.y + row.s * .7 - vy * u + g * u * u];
        const [x, y] = at(q), [px, py] = at(Math.max(0, q - .03));
        ctx.strokeStyle = 'rgba(220,244,255,' + ((1 - q) * (.7 + rnd(i + 8) * .3)).toFixed(2) + ')'; ctx.lineWidth = .7 + rnd(i + 4) * .9;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(x, y); ctx.stroke();
      }
    });
  }
  // 閃光: 左右の壁の小さな照明がやわらかく光る。点滅は1秒に1回未満に抑える。
  function light(w, h, t) {
    const [top, tall] = zone(h), a = Math.max(0, 1 - (t % 1.3) / .7);
    for (const x of [0, w]) for (const k of [.1, .5]) {
      const y = top + tall * k, g = ctx.createRadialGradient(x, y, 0, x, y, w * .16);
      g.addColorStop(0, 'rgba(255,246,210,' + (.15 + .7 * a).toFixed(2) + ')'); g.addColorStop(1, 'rgba(255,225,140,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, w * .16, 0, 7); ctx.fill();
      ctx.fillStyle = '#fffbe8'; ctx.beginPath(); ctx.roundRect(x ? w - 4 : 0, y - 7, 4, 14, 2); ctx.fill();
    }
  }
  // 煙: 足元にうすくたまって流れる。
  function smoke(w, h, t) {
    const [top, tall] = zone(h);
    for (let i = 0; i < 34; i++) {
      const p = (t * .18 + rnd(i)) % 1, x = w * ((rnd(i + 11) + t * .02) % 1), y = top + tall * (.95 - p * .4), r = w * (.035 + p * .06);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(215,220,228,' + (.2 * Math.sin(p * Math.PI)).toFixed(2) + ')'); g.addColorStop(1, 'rgba(215,220,228,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    }
  }
  const DRAW = { wind, air, water, light, smoke };

  function mark() { [...chips.children].forEach((c, i) => c.setAttribute('aria-pressed', String(i === index))); }
  function paint(now) {
    const list = SETS[kind];
    if (!list) return;
    if (!pinned && !still.matches && now - start > DURATION) { index = (index + 1) % list.length; start = now; mark(); }
    const box = stage.getBoundingClientRect(), ratio = Math.min(2, window.devicePixelRatio || 1);
    const w = box.width, h = box.height;
    if (w && h) {
      if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0); ctx.clearRect(0, 0, w, h);
      const fx = list[index][0], t = still.matches ? .3 : (now - start) / 1000;
      if (fx === 'smoke' || fx === 'light') DRAW[fx](w, h, t);
      shake(fx, t);
      if (fx === 'wind' || fx === 'water' || fx === 'air') DRAW[fx](w, h, t);
    }
    if (!still.matches && visible && !root.hidden) frame = requestAnimationFrame(paint);
  }
  function restart() { cancelAnimationFrame(frame); start = performance.now(); frame = requestAnimationFrame(paint); }
  function sync() {
    const next = stage.classList.contains('is4dx') ? 'is4dx' : stage.classList.contains('isMx4d') ? 'isMx4d' : '';
    if (next === kind) return;
    kind = next; index = 0; pinned = false; cancelAnimationFrame(frame); shake('', 0);
    canvas.hidden = chips.hidden = !kind;
    chips.innerHTML = '';
    (SETS[kind] || []).forEach(([, label], i) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = label;
      b.addEventListener('click', () => { index = i; pinned = true; mark(); restart(); });
      chips.appendChild(b);
    });
    if (kind) { mark(); restart(); }
  }
  new MutationObserver(() => { sync(); }).observe(stage, { attributes: true, attributeFilter: ['class'] });
  new MutationObserver(() => { if (kind && !root.hidden) restart(); }).observe(root, { attributes: true, attributeFilter: ['hidden', 'data-motion'] });
  if ('IntersectionObserver' in window) new IntersectionObserver(e => { visible = e[e.length - 1].isIntersecting; if (visible && kind) { cancelAnimationFrame(frame); frame = requestAnimationFrame(paint); } }).observe(stage);
  new MutationObserver(() => { if (kind) restart(); }).observe(root, { attributes: true, attributeFilter: ['data-motion'] });
  canvas.hidden = true; sync();
})();
