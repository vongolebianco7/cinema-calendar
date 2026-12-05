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
  // 後ろから見た黒い映画館の座席。原点は座席の下端中央。
  // 見えるのは背面側だけ: ひじ掛けは背もたれの向こうに隠れ、座面やドリンクホルダーは描かない。
  function seat(sw, h) {
    const u = h * .01, x = sw / 2;
    // ひじ掛けの後ろ端
    for (const d of [-1, 1]) path(() => ctx.roundRect(d * sw * .52 - sw * .075, -u * 9, sw * .15, u * 15, sw * .05), shade(-u * 9, u * 4, ['#26292e', '#0b0c0e']), 'rgba(120,170,215,.35)', .8);
    // ヘッドレストの背面と支柱
    for (const d of [-1, 1]) path(() => ctx.rect(d * x * .24 - sw * .025, -u * 26, sw * .05, u * 5), shade(-u * 26, -u * 21, ['#6d747d', '#202328']));
    const head = () => ctx.roundRect(-x * .6, -u * 32.5, sw * .6, u * 8.4, [sw * .2, sw * .2, sw * .1, sw * .1]);
    path(head, shade(-u * 32.5, -u * 24, ['#30343b', '#15171a', '#0a0b0c']), '#000', 1);
    // 背もたれ(上が丸い一枚の背面)
    const back = () => {
      ctx.moveTo(-x * .84, u * 5); ctx.lineTo(-x * .94, -u * 16);
      ctx.quadraticCurveTo(-x * .96, -u * 22.5, -x * .52, -u * 22.8); ctx.quadraticCurveTo(0, -u * 23.6, x * .52, -u * 22.8);
      ctx.quadraticCurveTo(x * .96, -u * 22.5, x * .94, -u * 16); ctx.lineTo(x * .84, u * 5); ctx.closePath();
    };
    path(back, shade(-u * 23, u * 3, ['#2c3037', '#141619', '#070809']), '#000', 1.2);
    // 外側へ丸く回り込む背面の艶
    ctx.save(); ctx.beginPath(); back(); ctx.clip();
    const side = ctx.createLinearGradient(-x, 0, x, 0);
    [[0, 'rgba(0,0,0,.7)'], [.22, 'rgba(0,0,0,.1)'], [.38, 'rgba(160,185,215,.13)'], [.6, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.7)']].forEach(s => side.addColorStop(s[0], s[1]));
    ctx.fillStyle = side; ctx.fillRect(-x * 1.1, -u * 26, sw * 1.1, u * 32);
    ctx.restore();
    // 背面パネルの合わせ目と座席番号のプレート
    path(() => ctx.roundRect(-x * .68, -u * 18.5, sw * .68, u * 24, [sw * .14, sw * .14, 2, 2]), null, 'rgba(0,0,0,.85)', 1.4);
    path(() => { ctx.moveTo(-x * .56, -u * 17.7); ctx.quadraticCurveTo(0, -u * 18.7, x * .56, -u * 17.7); }, null, 'rgba(170,195,225,.22)', 1);
    path(() => ctx.roundRect(-sw * .1, -u * 15.5, sw * .2, u * 2.6, 2), shade(-u * 15.5, -u * 12.9, ['#c9cfd6', '#6f767e']));
    // 画面の光が座席の上の縁に回り込む
    path(() => { ctx.moveTo(-x * .58, -u * 29); ctx.quadraticCurveTo(-x * .58, -u * 32.5, -x * .34, -u * 32.5); ctx.lineTo(x * .34, -u * 32.5); ctx.quadraticCurveTo(x * .58, -u * 32.5, x * .58, -u * 29); }, null, 'rgba(140,210,255,.85)', 1.4);
    path(() => { ctx.moveTo(-x * .93, -u * 16); ctx.quadraticCurveTo(-x * .96, -u * 22.5, -x * .52, -u * 22.8); ctx.quadraticCurveTo(0, -u * 23.6, x * .52, -u * 22.8); ctx.quadraticCurveTo(x * .96, -u * 22.5, x * .93, -u * 16); }, null, 'rgba(140,210,255,.7)', 1.3);
  }
  function seats(w, h, fx, t) {
    const n = 4, sw = w / 5.2, gap = (w - n * sw) / (n + 1), beat = Math.sin(t * 9);
    ctx.fillStyle = shade(h * .8, h, ['rgba(0,0,0,0)', 'rgba(0,0,0,.88)']); ctx.fillRect(0, h * .8, w, h * .2);
    for (let i = 0; i < n; i++) {
      let angle = 0, lift = 0;
      if (fx === 'tilt') { angle = Math.sin(t * 4.2) * .2; lift = Math.sin(t * 8.4) * h * .018; }
      if (fx === 'thump') lift = -Math.pow(Math.max(0, beat), 6) * h * .07;
      ctx.save();
      ctx.translate(gap + i * (sw + gap) + sw / 2, h * 1.045 + lift);
      ctx.rotate(angle);
      seat(sw, h);
      ctx.restore();
      if (fx === 'tilt' || fx === 'thump') motion(gap + i * (sw + gap) + sw / 2, h, sw, fx, t);
    }
  }
  // 座席の動きがわかる目印: 傾きは左右の弧、突き上げは上向きの矢印。
  function motion(x, h, sw, fx, t) {
    ctx.strokeStyle = '#ffd36b'; ctx.lineWidth = 2.5; ctx.lineCap = ctx.lineJoin = 'round';
    ctx.beginPath();
    if (fx === 'tilt') {
      const y = h * .76, dir = Math.cos(t * 4.2) > 0 ? 1 : -1, r = sw * .5;
      ctx.arc(x, y + r * .45, r, -Math.PI / 2 - .75, -Math.PI / 2 + .75);
      const a = -Math.PI / 2 + dir * .75, ex = x + Math.cos(a) * r, ey = y + r * .45 + Math.sin(a) * r;
      ctx.moveTo(ex - dir * 8, ey - 5); ctx.lineTo(ex, ey); ctx.lineTo(ex - dir * 9, ey + 4);
    } else {
      const y = h * (.67 - Math.pow(Math.max(0, Math.sin(t * 9)), 6) * .06);
      ctx.moveTo(x - 9, y + 8); ctx.lineTo(x, y); ctx.lineTo(x + 9, y + 8);
      ctx.moveTo(x - 9, y + 17); ctx.lineTo(x, y + 9); ctx.lineTo(x + 9, y + 17);
    }
    ctx.stroke();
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
        ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r, h * .76 + Math.sin(a) * r);
        ctx.lineTo(cx + Math.cos(a) * (r + len), h * .76 + Math.sin(a) * (r + len)); ctx.stroke();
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
      seats(w, h, fx, t);
      if (fx === 'wind' || fx === 'water' || fx === 'air') DRAW[fx](w, h, t);
    }
    if (!still.matches && visible && !root.hidden) frame = requestAnimationFrame(paint);
  }
  function restart() { cancelAnimationFrame(frame); start = performance.now(); frame = requestAnimationFrame(paint); }
  function sync() {
    const next = stage.classList.contains('is4dx') ? 'is4dx' : stage.classList.contains('isMx4d') ? 'isMx4d' : '';
    if (next === kind) return;
    kind = next; index = 0; pinned = false; cancelAnimationFrame(frame);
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
