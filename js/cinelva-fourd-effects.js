/* 4DX / MX4D の演出イメージ。客席の動きと風・水しぶき・光・煙を1つずつ順に描く(外部通信なし)。 */
(() => {
  'use strict';
  const root = document.getElementById('ratioSlider');
  if (!root) return;
  const stage = root.querySelector('.ratioStage'), chips = document.getElementById('fxChips');
  const canvas = document.createElement('canvas');
  canvas.className = 'fxCanvas'; canvas.setAttribute('aria-hidden', 'true'); stage.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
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
  // 揺れは、引きの視点では座席そのものが動き、寄りの視点では自分の席から見た画面の揺れで表す。
  function shake(fx, h, t) {
    const view = stage.querySelector('.f3d');
    if (!view) return;
    const moving = !still.matches, roll = moving && fx === 'tilt' ? Math.sin(t * 4.2) : 0;
    const bob = !moving ? 0 : fx === 'tilt' ? Math.sin(t * 8.4) * .35 : fx === 'thump' ? -Math.pow(Math.max(0, Math.sin(t * 9)), 6) : 0;
    const wide = stage.dataset.wide === '1';
    view.style.transform = !wide && (roll || bob) ? 'translateY(' + (bob * h * .05).toFixed(1) + 'px) rotate(' + (roll * 4).toFixed(2) + 'deg) scale(1.12)' : '';
    stage.dispatchEvent(new CustomEvent('fxmotion', { detail: { roll, bob } }));
  }
  // 風: 左右から吹き抜ける、先細りの長い筋。突風として強弱をつける。
  function wind(w, h, t) {
    const gust = .45 + .55 * Math.abs(Math.sin(t * 2.4));
    for (let i = 0; i < 16; i++) {
      const len = w * (.18 + rnd(i) * .3), x = ((t * (1.1 + rnd(i + 9)) + rnd(i + 3)) % 1.6) * w - len, y = h * (.14 + rnd(i + 5) * .66);
      const g = ctx.createLinearGradient(x, 0, x + len, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,' + (.75 * gust).toFixed(2) + ')');
      ctx.strokeStyle = g; ctx.lineWidth = 1 + rnd(i + 7) * 2.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + len / 2, y - h * .025, x + len, y); ctx.stroke();
    }
  }
  // 首元の風: 各座席の頭の両脇から、空気が2波続けて噴き出す。
  function air(w, h, t) {
    ctx.lineCap = 'round';
    for (let wave = 0; wave < 2; wave++) {
      const p = (t * 1.3 + wave * .5) % 1;
      for (let s = 0; s < 4; s++) for (const side of [-1, 1]) for (let i = -1; i <= 1; i++) {
        const cx = w * (.14 + s * .24) + side * w * .055, a = -Math.PI / 2 + side * (.75 + i * .32), r = h * (.012 + p * .1), len = h * .055;
        ctx.strokeStyle = 'rgba(215,245,255,' + (1 - p * p).toFixed(2) + ')'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r, h * (stage.dataset.wide ? .67 : .76) + Math.sin(a) * r);
        ctx.lineTo(cx + Math.cos(a) * (r + len), h * (stage.dataset.wide ? .67 : .76) + Math.sin(a) * (r + len)); ctx.stroke();
      }
    }
  }
  // 水しぶき: 前の座席の背から扇状に吹き上がり、放物線で落ちる密な飛沫。顔(手前)には不ぞろいな水はねが散る。
  function water(w, h, t) {
    const q = (t % .95) / .95, fade = Math.min(1, (1 - q) * 1.8);
    ctx.lineCap = 'round';
    for (let i = 0; i < 260; i++) {
      const s = i % 4, vx = (rnd(i) - .5) * w * .34, vy = h * (.35 + rnd(i + 2) * .95), g = h * .95;
      const at = u => [w * (.14 + s * .24) + vx * u, h * .8 - vy * u + g * u * u];
      const u = q * (.75 + rnd(i + 6) * .25), [x, y] = at(u), [px, py] = at(Math.max(0, u - .055));
      ctx.strokeStyle = 'rgba(225,246,255,' + (fade * (.55 + rnd(i + 8) * .45)).toFixed(2) + ')'; ctx.lineWidth = .8 + rnd(i + 4) * 2.2;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(x, y); ctx.stroke();
    }
    if (q > .3) for (let i = 0; i < 6; i++) {
      const x = w * (.1 + rnd(i + 30) * .8), y = h * (.22 + rnd(i + 40) * .38), r = w * (.014 + rnd(i + 20) * .016);
      ctx.fillStyle = ctx.strokeStyle = 'rgba(232,248,255,' + (fade * .85).toFixed(2) + ')';
      for (let k = 0; k < 9; k++) {
        const a = k * .7 + rnd(i * 9 + k), d = r * (1.1 + rnd(i + k * 5) * 1.6);
        ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r * (.1 + rnd(k + i) * .22), 0, 7); ctx.fill();
      }
      ctx.beginPath(); ctx.arc(x, y, r * .6, 0, 7); ctx.fill();
      ctx.lineWidth = r * .35; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + r * (1 + (q - .3) * 5)); ctx.stroke();
    }
  }
  // 閃光: 左右の壁のライトが光る。点滅は1秒に1回未満に抑える。
  function light(w, h, t) {
    const a = Math.max(0, 1 - (t % 1.3) / .85);
    for (const x of [0, w]) {
      const g = ctx.createRadialGradient(x, h * .42, 0, x, h * .42, w * .6);
      g.addColorStop(0, 'rgba(255,248,215,' + (.35 + .6 * a).toFixed(2) + ')'); g.addColorStop(.35, 'rgba(255,225,140,' + (.55 * a).toFixed(2) + ')'); g.addColorStop(1, 'rgba(255,225,140,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#fffbe8';
      for (const y of [.24, .42, .6]) { ctx.beginPath(); ctx.roundRect(x ? w - w * .022 : 0, h * y - h * .05, w * .022, h * .1, 3); ctx.fill(); }
    }
    ctx.strokeStyle = 'rgba(255,240,190,' + a.toFixed(2) + ')'; ctx.lineWidth = 2;
    for (const x of [0, w]) for (let i = -3; i <= 3; i++) {
      const d = x ? -1 : 1, ang = i * .3;
      ctx.beginPath(); ctx.moveTo(x + d * w * .05 * Math.cos(ang), h * .42 + w * .05 * Math.sin(ang)); ctx.lineTo(x + d * w * .2 * Math.cos(ang), h * .42 + w * .2 * Math.sin(ang)); ctx.stroke();
    }
  }
  // 煙: 足元から立ちのぼって広がる。
  function smoke(w, h, t) {
    for (let i = 0; i < 26; i++) {
      const p = (t * .28 + rnd(i)) % 1, x = w * rnd(i + 11) + Math.sin(t + i) * w * .04, y = h * (1 - p * .55), r = w * (.07 + p * .13);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(225,228,232,' + (.34 * Math.sin(p * Math.PI)).toFixed(2) + ')'); g.addColorStop(1, 'rgba(225,228,232,0)');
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
      shake(fx, h, t);
      if (fx === 'wind' || fx === 'water' || fx === 'air') DRAW[fx](w, h, t);
    }
    if (!still.matches && visible && !root.hidden) frame = requestAnimationFrame(paint);
  }
  function restart() { cancelAnimationFrame(frame); start = performance.now(); frame = requestAnimationFrame(paint); }
  function sync() {
    const next = stage.classList.contains('is4dx') ? 'is4dx' : stage.classList.contains('isMx4d') ? 'isMx4d' : '';
    if (next === kind) return;
    kind = next; index = 0; pinned = false; cancelAnimationFrame(frame); shake('', 0, 0);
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
  new MutationObserver(() => { if (kind && !root.hidden) restart(); }).observe(root, { attributes: true, attributeFilter: ['hidden'] });
  if ('IntersectionObserver' in window) new IntersectionObserver(e => { visible = e[0].isIntersecting; if (visible && kind) { cancelAnimationFrame(frame); frame = requestAnimationFrame(paint); } }).observe(stage);
  canvas.hidden = true; sync();
})();
