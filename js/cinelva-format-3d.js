/* 上映方式ガイドの3D劇場と立体音響デモ。描画は自前の透視投影(Canvas)、音はWeb Audioの合成音。外部通信なし。
 * 音はスピーカーの位置から鳴らすので、置き方の違いがそのまま聞こえ方の違いになる。違いは分かりやすいよう強調している。 */
(() => {
'use strict';
const root = document.getElementById('ratioSlider');
if (!root) return;
const stage = root.querySelector('.ratioStage'), presets = root.querySelector('.ratioPresets');

/* ---------- 劇場の寸法 (x: 左右, y: 高さ, z: 奥行き。-z がスクリーン) ---------- */
const HALF = 7, FRONT = -8, BACK = 8, CEIL = 9, EAR = [0, 2.4, 1.5];
const mirror = list => list.flatMap(([x, y, z]) => (x ? [[-x, y, z], [x, y, z]] : [[x, y, z]]));
const LCR = [[-3.6, 3, -7.7], [0, 3, -7.7], [3.6, 3, -7.7]];
const S71 = [...LCR, ...mirror([[6.8, 3.4, 1.5], [2.8, 3.4, 7.8]])];
const ATMOS = [...LCR, ...mirror([[6.8, 3.6, -3], [6.8, 3.8, -.5], [6.8, 4, 2], [6.8, 4.2, 4.5], [1.6, 4, 7.8], [4.4, 4, 7.8], [3, 8.8, -4.5], [3, 8.8, -1.5], [3, 8.8, 1.5], [3, 8.8, 4.5]])];
const S6 = [...LCR, [0, 7.4, -7.7], ...mirror([[3.8, 4.4, 7.8]])];
const S12 = [...LCR, [0, 8, -7.7], ...mirror([[3.8, 4.4, 7.8], [6.8, 4.6, 2], [2.6, 8.8, -2], [2.6, 8.8, 3.5]])];
/* 番号は画角ボタンの data-v と同じ。screen は [幅, 縦横比, 下端の高さ] */
const F = [
  { name: '通常上映', screen: [8, 2.39, 2], sp: S71, mode: 'channel', wet: .3, tail: 1.4, sub: .12 },
  { name: 'Dolby Cinema', screen: [9.6, 2.39, 1.8], sp: ATMOS, mode: 'object', wet: .05, tail: .5, sub: .45 },
  { name: 'IMAX(デジタル)', screen: [11.4, 1.9, 1.2], sp: S6, mode: 'channel', wet: .18, tail: 1.8, sub: .65, curve: 1 },
  { name: 'IMAXレーザー', screen: [12.4, 1.9, 1], sp: S12, mode: 'channel', wet: .16, tail: 1.8, sub: .8, curve: 1 },
  { name: 'IMAX GT', screen: [12.4, 1.43, .15], sp: S12, mode: 'channel', wet: .16, tail: 2, sub: 1, curve: 1 },
  { name: '4DX', screen: [8, 2.39, 2], sp: S71, mode: 'channel', wet: .24, tail: 1.2, sub: .9, moving: 1 },
  { name: 'MX4D', screen: [8, 2.39, 2], sp: S71, mode: 'channel', wet: .24, tail: 1.2, sub: .8, moving: 2 },
  { name: 'ScreenX', screen: [8, 2.39, 2], sp: S71, mode: 'channel', wet: .24, tail: 1.2, sub: .2, sides: 1 }
];
const lerp = (a, b, k) => a + (b - a) * k;
const along = (pts, k) => { const n = pts.length - 1, i = Math.min(n - 1, Math.floor(k * n)), u = k * n - i; return pts[i].map((v, j) => lerp(v, pts[i + 1][j], u)); };
const SCENES = {
  jet: { label: 'ジェット機', hint: 'うしろ → 頭の真上 → 正面', sec: 6, path: k => along([[-4, 8, 8], [-1.5, 8.5, 4.5], [0, 8.6, 1.5], [1, 6, -3], [2, 3.5, -8]], k) },
  siren: { label: 'サイレン', hint: '右うしろ → 目の前 → 左へ', sec: 6, path: k => along([[6.5, 2.4, 7], [6, 2.4, 2], [1.5, 2.4, -1.5], [-5, 2.4, -.5], [-6.8, 2.4, 6]], k) },
  wave: { label: '波', hint: 'まわりを2周', sec: 8, path: k => { const a = k * Math.PI * 4; return [5.5 * Math.sin(a), 2, 1.5 - 5.5 * Math.cos(a)]; } },
  bird: { label: '鳥', hint: '頭の上を飛び回る', sec: 7, path: k => [5 * Math.sin(k * 9.2), 6.6 + 1.6 * Math.sin(k * 21), 1.5 + 4.5 * Math.sin(k * 14 + 1)] }
};

/* ---------- 画面 ---------- */
const box = document.createElement('div');
box.className = 'f3dBox';
box.innerHTML = '<canvas class="f3d" role="img" aria-label="劇場の立体図。指で左右になぞると向きが変わります"></canvas>' +
  '<div class="f3dViews" role="group" aria-label="見る位置"><button type="button" data-view="seat" aria-pressed="true">客席</button><button type="button" data-view="top" aria-pressed="false">全体</button></div>' +
  '<p class="f3dNow" aria-live="polite"></p>';
stage.prepend(box);
const canvas = box.querySelector('canvas'), ctx = canvas.getContext('2d'), nowLabel = box.querySelector('.f3dNow');
const panel = document.createElement('div');
panel.className = 'sndPanel';
const ICON = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7z"/></svg>',
  stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="1.5"/></svg>',
  on: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 8.5a5 5 0 010 7M18.5 6a8.5 8.5 0 010 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  off: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9l6 6M22 9l-6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>'
};
panel.innerHTML = '<div class="sndScenes" role="group" aria-label="鳴らす音">' +
  Object.entries(SCENES).map(([k, s], i) => '<button type="button" data-scene="' + k + '" aria-pressed="' + !i + '">' + s.label + '</button>').join('') + '</div>' +
  '<div class="sndRow"><button type="button" class="sndPlay" aria-label="再生">' + ICON.play + '</button><button type="button" class="sndAB">通常と聞き比べる</button><button type="button" class="sndMute" aria-label="音を出す" aria-pressed="true">' + ICON.on + '</button></div>' +
  '<p class="sndHint">ヘッドホンで聞くと、前後と上下の違いがわかります</p>';
presets.after(panel);
const playBtn = panel.querySelector('.sndPlay'), abBtn = panel.querySelector('.sndAB'), muteBtn = panel.querySelector('.sndMute');

/* ---------- 状態 ---------- */
let v = Number(stage.dataset.v || 4), scene = 'jet', view = 'seat', yaw = 0, run = null, visible = true, frame = 0;
let shown = F[v].screen.slice();
const still = window.matchMedia('(prefers-reduced-motion: reduce)');
const image = new Image();
let imageAsked = false;
function loadImage() {
  if (imageAsked) return;
  const m = getComputedStyle(document.documentElement).getPropertyValue('--aspect-base').match(/url\(["']?(.*?)["']?\)\s*$/);
  if (!m) return;
  imageAsked = true; image.onload = draw; image.src = m[1];
}

/* ---------- 投影 ---------- */
let W = 0, H = 0, cam;
function setCamera() {
  cam = view === 'seat'
    ? { p: [0, 4.4, 6], yaw, pitch: .02, f: W * .74 }
    : { p: [Math.sin(yaw) * -20, 20, 1 + Math.cos(yaw) * 20], yaw, pitch: -.74, f: W * 1.08 };
}
function toCam(p) {
  const x = p[0] - cam.p[0], y = p[1] - cam.p[1], z = p[2] - cam.p[2];
  const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  const xr = x * cy + z * sy, fwd = x * sy - z * cy;
  return [xr, y * cp - fwd * sp, fwd * cp + y * sp];
}
const proj = c => [W / 2 + cam.f * c[0] / c[2], H * .5 - cam.f * c[1] / c[2]];
const NEAR = .3;
function clip(pts) {
  const out = [];
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length], ina = a[2] > NEAR, inb = b[2] > NEAR;
    if (ina) out.push(a);
    if (ina !== inb) { const k = (NEAR - a[2]) / (b[2] - a[2]); out.push([lerp(a[0], b[0], k), lerp(a[1], b[1], k), NEAR]); }
  });
  return out;
}
function poly(world, fill, stroke, width) {
  const c = clip(world.map(toCam));
  if (c.length < 3) return;
  ctx.beginPath(); c.forEach((q, i) => { const s = proj(q); i ? ctx.lineTo(s[0], s[1]) : ctx.moveTo(s[0], s[1]); }); ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width || 1; ctx.stroke(); }
}
/* 画像の三角形を画面上の三角形へ貼る */
function tri(s, d) {
  const [[x0, y0], [x1, y1], [x2, y2]] = s, [[X0, Y0], [X1, Y1], [X2, Y2]] = d;
  const den = x0 * (y1 - y2) + x1 * (y2 - y0) + x2 * (y0 - y1);
  if (!den) return;
  const a = (X0 * (y1 - y2) + X1 * (y2 - y0) + X2 * (y0 - y1)) / den, b = (Y0 * (y1 - y2) + Y1 * (y2 - y0) + Y2 * (y0 - y1)) / den;
  const c = (X0 * (x2 - x1) + X1 * (x0 - x2) + X2 * (x1 - x0)) / den, e = (Y0 * (x2 - x1) + Y1 * (x0 - x2) + Y2 * (x1 - x0)) / den;
  const f = (X0 * (x1 * y2 - x2 * y1) + X1 * (x2 * y0 - x0 * y2) + X2 * (x0 * y1 - x1 * y0)) / den;
  const g = (Y0 * (x1 * y2 - x2 * y1) + Y1 * (x2 * y0 - x0 * y2) + Y2 * (x0 * y1 - x1 * y0)) / den;
  const mx = (X0 + X1 + X2) / 3, my = (Y0 + Y1 + Y2) / 3, grow = p => { const dx = p[0] - mx, dy = p[1] - my, l = Math.hypot(dx, dy) || 1; return [p[0] + dx / l * .8, p[1] + dy / l * .8]; };
  ctx.save(); ctx.beginPath(); d.map(grow).forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.clip();
  ctx.transform(a, b, c, e, f, g); ctx.drawImage(image, 0, 0); ctx.restore();
}
/* 曲面も貼れるように分割して映す。at(u, w) はスクリーン上の点を返す。crop は画像の使う範囲 [x, y, 幅, 高さ] */
function screenMesh(at, crop, nx, ny) {
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const cell = [[i / nx, j / ny], [(i + 1) / nx, j / ny], [(i + 1) / nx, (j + 1) / ny], [i / nx, (j + 1) / ny]];
    const c = cell.map(([u, w]) => toCam(at(u, w)));
    if (c.some(q => q[2] <= NEAR)) continue;
    const d = c.map(proj);
    if (!image.naturalWidth) { ctx.fillStyle = 'rgb(' + [18, 70 - j * 7, 110 - j * 9] + ')'; ctx.beginPath(); d.forEach((p, k) => (k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.fill(); continue; }
    const s = cell.map(([u, w]) => [crop[0] + u * crop[2], crop[1] + w * crop[3]]);
    tri([s[0], s[1], s[2]], [d[0], d[1], d[2]]); tri([s[0], s[2], s[3]], [d[0], d[2], d[3]]);
  }
}
function cover(ratio) {
  const iw = image.naturalWidth, ih = image.naturalHeight;
  if (!iw) return [0, 0, 0, 0];
  return iw / ih > ratio ? [(iw - ih * ratio) / 2, 0, ih * ratio, ih] : [0, (ih - iw / ratio) / 2, iw, iw / ratio];
}

/* ---------- 描画 ---------- */
function seatShape(x, z, rock) {
  const base = Math.max(0, z + 4) * .22, y = base + rock[1], q = rock[0];
  const back = [[x - .46, y, z + .35], [x + .46, y, z + .35], [x + .46 + q, y + 1.25, z + .55], [x + .3 + q, y + 1.45, z + .57], [x - .3 + q, y + 1.45, z + .57], [x - .46 + q, y + 1.25, z + .55]];
  poly(back, '#4a1f29', '#8d4552', 1);
}
function speaker(p, level) {
  const c = toCam(p);
  if (c[2] <= NEAR) return;
  const [x, y] = proj(c), r = Math.max(2.5, cam.f * .22 / c[2]);
  if (level > .02) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * (3 + level * 5));
    g.addColorStop(0, 'rgba(255,205,90,' + Math.min(1, level).toFixed(2) + ')'); g.addColorStop(1, 'rgba(255,205,90,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * (3 + level * 5), 0, 7); ctx.fill();
  }
  ctx.fillStyle = level > .25 ? '#ffe2a0' : '#20252d'; ctx.strokeStyle = p[1] > 7 ? '#c79bff' : '#aeb9c8'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect(x - r * .8, y - r, r * 1.6, r * 2, r * .35); ctx.fill(); ctx.stroke();
  ctx.fillStyle = level > .25 ? '#8a5a10' : '#6d7887'; ctx.beginPath(); ctx.arc(x, y + r * .25, r * .42, 0, 7); ctx.fill();
}
/* 各スピーカーの音量配分。方式の違いはここ: 近いスピーカーほど大きく鳴らす */
function mix(fmt, pos) {
  const w = fmt.sp.map(s => Math.pow(Math.hypot(s[0] - pos[0], s[1] - pos[1], s[2] - pos[2]) + .6, fmt.mode === 'object' ? -5 : -4));
  const sum = Math.hypot(...w);
  return w.map(x => x / sum);
}
function where(p) {
  const x = p[0] - EAR[0], y = p[1] - EAR[1], z = p[2] - EAR[2];
  const lr = x > 1.8 ? '右' : x < -1.8 ? '左' : '', fb = z > 1.8 ? 'うしろ' : z < -1.8 ? '前' : '';
  const flat = lr + fb || (y > 2.5 ? '真' : 'すぐそば');
  return flat + (y > 2.5 ? (flat === '真' ? '上' : '・上') : '');
}
function draw() {
  const rect = box.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
  if (!rect.width || !rect.height) return;
  if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) { canvas.width = Math.round(rect.width * dpr); canvas.height = Math.round(rect.height * dpr); }
  W = rect.width; H = rect.height; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  loadImage(); setCamera();
  const now = performance.now(), fmt = F[run ? run.v : v];
  let pos = null, k = 0;
  if (run) { k = Math.min(1, (now - run.t0) / (run.sec * 1000)); pos = SCENES[run.scene].path(k); }
  ctx.fillStyle = '#05070b'; ctx.fillRect(0, 0, W, H);
  /* 床・壁・天井 */
  poly([[-HALF, 0, FRONT], [HALF, 0, FRONT], [HALF, 0, -4], [-HALF, 0, -4]], '#14171e');
  poly([[-HALF, 0, -4], [HALF, 0, -4], [HALF, 2.7, BACK], [-HALF, 2.7, BACK]], '#191a22');
  poly([[-HALF, 0, FRONT], [HALF, 0, FRONT], [HALF, CEIL, FRONT], [-HALF, CEIL, FRONT]], '#0a0c11', '#252c38');
  for (const x of [-HALF, HALF]) poly([[x, 0, FRONT], [x, CEIL, FRONT], [x, CEIL, BACK], [x, 2.7, BACK], [x, 0, -4]], view === 'seat' ? (v === 1 ? '#08090c' : '#12151c') : 'rgba(90,110,140,.10)', '#2b3342');
  for (let z = FRONT; z <= BACK; z += 4) { poly([[-HALF, CEIL, z], [HALF, CEIL, z], [HALF, CEIL, z + .04]], null, '#1c232f'); }
  /* スクリーン。大きさ・形・位置そのものを方式ごとに変える */
  const [sw, ratio, sy] = shown, sh = sw / ratio, curve = fmt.curve ? .9 : 0;
  const front = (u, w) => [(u - .5) * sw, sy + sh * (1 - w), FRONT + .15 + curve * (2 * u - 1) ** 2];
  screenMesh(front, cover(sw / sh), 14, 6);
  if (fmt.sides) {
    const iw = image.naturalWidth, ih = image.naturalHeight, z0 = FRONT + .2, z1 = 2.5;
    for (const side of [-1, 1]) {
      ctx.globalAlpha = .75;
      screenMesh((u, w) => [side * (HALF - .05), sy + sh * (1 - w), side < 0 ? lerp(z1, z0, u) : lerp(z0, z1, u)], [side < 0 ? 0 : iw * .7, ih * .2, iw * .3, ih * .55], 10, 3);
      ctx.globalAlpha = 1;
    }
  }
  /* 大きさの目安の人 */
  {
    const px = -Math.min(6.4, sw / 2 + .5), z = FRONT + 1.2;
    poly([[px - .32, 0, z], [px - .1, .85, z], [px - .36, .85, z], [px - .3, 1.45, z], [px + .3, 1.45, z], [px + .36, .85, z], [px + .1, .85, z], [px + .32, 0, z], [px + .06, 0, z], [px, .7, z], [px - .06, 0, z]], '#e8e4da');
    const head = toCam([px, 1.75, z]);
    if (head[2] > NEAR) { const [hx, hy] = proj(head); ctx.fillStyle = '#e8e4da'; ctx.beginPath(); ctx.arc(hx, hy, cam.f * .22 / head[2], 0, 7); ctx.fill(); }
  }
  const gains = pos ? mix(fmt, pos) : null;
  const levels = fmt.sp.map((s, i) => (gains ? gains[i] : 0));
  const items = [];
  const rockT = now / 1000;
  for (let row = 0; row < 5; row++) for (let col = -4; col <= 4; col++) {
    const z = -2.6 + row * 1.75, x = col * 1.3;
    const rock = !fmt.moving || still.matches ? [0, 0] : fmt.moving === 1 ? [Math.sin(rockT * 3.4) * .28, Math.sin(rockT * 6.8) * .08] : [0, Math.max(0, Math.sin(rockT * 8)) ** 6 * .35];
    items.push({ d: toCam([x, 1, z])[2], f: () => seatShape(x, z, rock) });
  }
  fmt.sp.forEach((s, i) => items.push({ d: toCam(s)[2], f: () => speaker(s, levels[i]) }));
  items.sort((a, b) => b.d - a.d).forEach(it => it.f());
  /* 自分の席 */
  if (view === 'top') {
    const c = toCam(EAR);
    if (c[2] > NEAR) { const [x, y] = proj(c); ctx.fillStyle = '#5bc8ff'; ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = '700 11px system-ui'; ctx.textAlign = 'center'; ctx.fillText('あなた', x, y + 19); }
  }
  /* 音: 軌跡と現在位置 */
  if (pos) {
    for (let i = 14; i >= 0; i--) {
      const p = SCENES[run.scene].path(Math.max(0, k - i * .012)), c = toCam(p);
      if (c[2] <= NEAR) continue;
      const [x, y] = proj(c), r = Math.min(26, cam.f * (.42 - i * .022) / c[2]);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2);
      g.addColorStop(0, i ? 'rgba(120,220,255,' + (.5 - i * .03).toFixed(2) + ')' : '#fff'); g.addColorStop(.4, 'rgba(120,220,255,' + (i ? .12 : .8) + ')'); g.addColorStop(1, 'rgba(120,220,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 2, 0, 7); ctx.fill();
    }
    const c = toCam(pos), [x, y] = c[2] > NEAR ? proj(c) : [-1, -1];
    /* 客席視点で画面の外にあるときは、端に向きを出す */
    if (c[2] <= NEAR || x < 0 || x > W || y < 0 || y > H) {
      const a = Math.atan2(-c[1], c[0]), ex = W / 2 + Math.cos(a) * (W / 2 - 22), ey = H / 2 + Math.sin(a) * (H / 2 - 22);
      ctx.save(); ctx.translate(ex, ey); ctx.rotate(a); ctx.fillStyle = '#78dcff'; ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-8, -11); ctx.lineTo(-8, 11); ctx.fill(); ctx.restore();
    }
  }
  const lit = levels.filter(l => l > .25).length;
  box.dataset.speakers = String(fmt.sp.length); box.dataset.lit = String(lit);
  const overhead = fmt.sp.filter(s => s[1] > 8).length;
  nowLabel.textContent = pos ? (run.label ? run.label + '｜' : '') + '音は ' + where(pos) : 'スピーカー ' + fmt.sp.length + '・天井 ' + overhead;
}
function tick() {
  frame = 0;
  const target = F[run ? run.v : v].screen;
  let moving = false;
  shown = shown.map((s, i) => { if (Math.abs(target[i] - s) < .01 || still.matches) return target[i]; moving = true; return lerp(s, target[i], .14); });
  if (run && performance.now() - run.t0 >= run.sec * 1000) { const next = run.next; finish(); if (next) next(); }
  draw();
  if (visible && !frame && (run || moving || (F[v].moving && !still.matches))) frame = requestAnimationFrame(tick);
}
const wakeDraw = () => { if (!frame) frame = requestAnimationFrame(tick); };

/* ---------- 音 ---------- */
let ctxA = null, live = [], master = null;
const soundOn = () => muteBtn.getAttribute('aria-pressed') === 'true';
function wakeAudio() {
  if (!ctxA) {
    try {
      if (navigator.audioSession) navigator.audioSession.type = 'playback'; /* iPhoneのマナーモードでも鳴らす */
      ctxA = new (window.AudioContext || window.webkitAudioContext)();
    } catch (_) { return; }
  }
  if (ctxA.state === 'suspended') ctxA.resume();
}
function noiseBuffer(sec, decay) {
  const b = ctxA.createBuffer(2, Math.ceil(ctxA.sampleRate * sec), ctxA.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (decay ? (1 - i / d.length) ** 3 : 1); }
  return b;
}
const node = (type, props) => { const n = ctxA[type](); for (const [k, val] of Object.entries(props || {})) { if (n[k] && n[k].value !== undefined) n[k].value = val; else n[k] = val; } return n; };
/* 効果音を合成する。戻り値は出力と、開始する音源 */
function voice(kind, t0, sec) {
  const out = node('createGain'), src = [], env = out.gain;
  env.setValueAtTime(0, t0);
  const osc = (type, freq) => { const o = node('createOscillator', { type, frequency: freq }); src.push(o); return o; };
  const noise = () => { const s = node('createBufferSource'); s.buffer = noiseBuffer(2); s.loop = true; src.push(s); return s; };
  if (kind === 'jet') {
    const low = node('createBiquadFilter', { type: 'lowpass', frequency: 500 }), whine = osc('sawtooth', 2200), wg = node('createGain', { gain: .06 });
    low.frequency.setValueAtTime(600, t0); low.frequency.exponentialRampToValueAtTime(7000, t0 + sec * .45); low.frequency.exponentialRampToValueAtTime(500, t0 + sec);
    whine.frequency.setValueAtTime(2300, t0); whine.frequency.exponentialRampToValueAtTime(900, t0 + sec);
    noise().connect(low).connect(out); whine.connect(wg).connect(out);
    env.linearRampToValueAtTime(.5, t0 + sec * .15); env.linearRampToValueAtTime(1, t0 + sec * .45); env.linearRampToValueAtTime(0, t0 + sec);
  } else if (kind === 'siren') {
    const o = osc('square', 960), soft = node('createBiquadFilter', { type: 'lowpass', frequency: 3200 });
    for (let i = 0; i * .65 < sec; i++) o.frequency.setValueAtTime(i % 2 ? 770 : 960, t0 + i * .65);
    o.connect(soft).connect(out);
    env.linearRampToValueAtTime(.18, t0 + .3); env.setValueAtTime(.18, t0 + sec - .5); env.linearRampToValueAtTime(0, t0 + sec);
  } else if (kind === 'wave') {
    const low = node('createBiquadFilter', { type: 'lowpass', frequency: 600 });
    noise().connect(low).connect(out);
    for (let i = 0; i < 4; i++) { const at = t0 + i * sec / 4, len = sec / 4;
      env.linearRampToValueAtTime(.9, at + len * .45); env.linearRampToValueAtTime(.18, at + len * .98);
      low.frequency.setValueAtTime(500, at); low.frequency.linearRampToValueAtTime(4200, at + len * .45); low.frequency.linearRampToValueAtTime(500, at + len * .98); }
    env.linearRampToValueAtTime(0, t0 + sec);
  } else {
    const o = osc('sine', 3200); o.connect(out);
    for (let at = t0 + .1; at < t0 + sec - .4; at += .5 + Math.random() * .2) for (let c = 0; c < 3; c++) {
      const s = at + c * .11;
      o.frequency.setValueAtTime(2600 + Math.random() * 500, s); o.frequency.exponentialRampToValueAtTime(4600, s + .07);
      env.setValueAtTime(0, s); env.linearRampToValueAtTime(.35, s + .015); env.linearRampToValueAtTime(0, s + .085);
    }
  }
  return { out, src };
}
/* 耳の位置から見た方向に音を置く。上は高音を持ち上げ、うしろはこもらせて違いを強調する */
function place(input, points, times) {
  const pan = node('createPanner', { panningModel: 'HRTF', rolloffFactor: 0 }), up = node('createBiquadFilter', { type: 'peaking', frequency: 8000, Q: .8 }), behind = node('createBiquadFilter', { type: 'lowpass' });
  points.forEach((p, i) => {
    const x = p[0] - EAR[0], y = p[1] - EAR[1], z = p[2] - EAR[2], len = Math.hypot(x, y, z) || 1;
    const set = i ? 'linearRampToValueAtTime' : 'setValueAtTime', at = times[i];
    if (pan.positionX) { pan.positionX[set](x / len * 2, at); pan.positionY[set](y / len * 2, at); pan.positionZ[set](z / len * 2, at); }
    else if (!i) pan.setPosition(x / len * 2, y / len * 2, z / len * 2);
    up.gain[set](Math.max(0, y / len) * 14, at);
    behind.frequency[set](z > 0 ? 18000 - (z / len) * 14500 : 18000, at);
  });
  input.connect(up).connect(behind).connect(pan).connect(master);
}
function sound(kind, idx, sec) {
  if (!ctxA || !soundOn()) return;
  const fmt = F[idx], t0 = ctxA.currentTime + .05, v0 = voice(kind, t0, sec), path = SCENES[kind].path;
  const N = 60, keys = Array.from({ length: N + 1 }, (_, i) => i / N), times = keys.map(k => t0 + k * sec), points = keys.map(path);
  const comp = node('createDynamicsCompressor'), level = node('createGain', { gain: 1.3 });
  master = node('createGain'); master.connect(level).connect(comp).connect(ctxA.destination);
  const dry = node('createGain', { gain: 1 - fmt.wet });
  v0.out.connect(dry);
  if (fmt.mode === 'object') {
    /* 音そのものが空間を移動する */
    place(dry, points, times);
  } else {
    /* 決まった位置のスピーカーを順に鳴らす */
    const gains = points.map(p => mix(fmt, p));
    fmt.sp.forEach((s, i) => {
      if (!gains.some(g => g[i] > .08)) return;
      const g = node('createGain');
      gains.forEach((all, j) => g.gain[j ? 'linearRampToValueAtTime' : 'setValueAtTime'](all[i], times[j]));
      dry.connect(g); place(g, [s], [t0]);
    });
  }
  const room = node('createConvolver'), wet = node('createGain', { gain: fmt.wet });
  room.buffer = noiseBuffer(fmt.tail, true); v0.out.connect(room).connect(wet).connect(master);
  if (kind === 'jet' || kind === 'wave') {
    /* 重低音 */
    const low = node('createBiquadFilter', { type: 'lowpass', frequency: 110 }), sub = node('createGain', { gain: fmt.sub * 2.2 }), rumble = node('createOscillator', { type: 'sine', frequency: 46 }), rg = node('createGain', { gain: .5 });
    v0.out.connect(low).connect(sub).connect(master);
    const bed = node('createGain');
    bed.gain.setValueAtTime(0, t0); bed.gain.linearRampToValueAtTime(fmt.sub * .6, t0 + sec * .45); bed.gain.linearRampToValueAtTime(0, t0 + sec);
    rumble.connect(rg).connect(bed).connect(master); v0.src.push(rumble);
  }
  v0.src.forEach(s => { s.start(t0); s.stop(t0 + sec + .1); });
  live = v0.src;
}
function hush() {
  live.forEach(s => { try { s.stop(); } catch (_) { /* 停止済み */ } }); live = [];
  if (master) { try { master.disconnect(); } catch (_) { /* 切断済み */ } master = null; }
}
function setView(next) {
  view = next; yaw = 0;
  box.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === view)));
  wakeDraw();
}
function finish() {
  run = null; hush(); playBtn.innerHTML = ICON.play; playBtn.setAttribute('aria-label', '再生'); delete box.dataset.playing; wakeDraw();
}
function start(idx, label, next) {
  finish();
  const sec = SCENES[scene].sec;
  run = { v: idx, scene, sec, t0: performance.now(), label, next };
  box.dataset.playing = '1'; playBtn.innerHTML = ICON.stop; playBtn.setAttribute('aria-label', '止める');
  sound(scene, idx, sec); wakeDraw();
}

/* ---------- 操作 ---------- */
box.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => setView(b.dataset.view)));
playBtn.addEventListener('click', () => { if (run) { finish(); return; } wakeAudio(); if (view !== 'top') setView('top'); start(v); });
abBtn.addEventListener('click', () => {
  wakeAudio(); setView('top');
  const mine = v || 1;
  start(0, '① 通常', () => start(mine, '② ' + F[mine].name));
});
muteBtn.addEventListener('click', () => {
  const on = !soundOn(); muteBtn.setAttribute('aria-pressed', String(on)); muteBtn.setAttribute('aria-label', on ? '音を出す' : '音を消している'); muteBtn.innerHTML = on ? ICON.on : ICON.off;
  if (!on) hush(); else wakeAudio();
});
panel.querySelectorAll('[data-scene]').forEach(b => b.addEventListener('click', () => {
  scene = b.dataset.scene;
  panel.querySelectorAll('[data-scene]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  panel.querySelector('.sndHint').textContent = SCENES[scene].label + '：' + SCENES[scene].hint;
  wakeAudio(); setView('top'); start(v);
}));
let dragX = null;
canvas.addEventListener('pointerdown', e => { dragX = e.clientX; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', e => {
  if (dragX === null) return;
  yaw -= (e.clientX - dragX) * .008; dragX = e.clientX;
  if (view === 'top') yaw = Math.max(-1.2, Math.min(1.2, yaw));
  wakeDraw();
});
for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { dragX = null; });
new MutationObserver(() => { const next = Number(stage.dataset.v); if (next !== v) { v = next; finish(); } wakeDraw(); }).observe(stage, { attributes: true, attributeFilter: ['data-v'] });
new MutationObserver(() => { imageAsked = false; loadImage(); wakeDraw(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
if ('IntersectionObserver' in window) new IntersectionObserver(e => { visible = e[0].isIntersecting; if (visible) wakeDraw(); }).observe(stage);
if ('ResizeObserver' in window) new ResizeObserver(wakeDraw).observe(box);
wakeDraw();
})();
