/* 上映方式ガイドのスクリーン表示と立体音響デモ。描画はCanvas、音はWeb Audioの合成音。外部通信なし。
 * 音はスピーカーの位置から鳴らすので、置き方の違いがそのまま聞こえ方の違いになる。違いは分かりやすいよう強調している。 */
(() => {
'use strict';
const root = document.getElementById('ratioSlider');
if (!root) return;
const stage = root.querySelector('.ratioStage'), presets = root.querySelector('.ratioPresets');

/* ---------- スピーカーと音の位置 (x: 左右, y: 高さ, z: 奥行き。-z がスクリーン) ---------- */
const EAR = [0, 2.4, 1.5];
const mirror = list => list.flatMap(([x, y, z]) => (x ? [[-x, y, z], [x, y, z]] : [[x, y, z]]));
const LCR = [[-3.6, 3, -7.7], [0, 3, -7.7], [3.6, 3, -7.7]];
const S71 = [...LCR, ...mirror([[6.8, 3.4, 1.5], [2.8, 3.4, 7.8]])];
const ATMOS = [...LCR, ...mirror([[6.8, 3.6, -3], [6.8, 3.8, -.5], [6.8, 4, 2], [6.8, 4.2, 4.5], [1.6, 4, 7.8], [4.4, 4, 7.8], [3, 8.8, -4.5], [3, 8.8, -1.5], [3, 8.8, 1.5], [3, 8.8, 4.5]])];
const S6 = [...LCR, [0, 7.4, -7.7], ...mirror([[3.8, 4.4, 7.8]])];
const S12 = [...LCR, [0, 8, -7.7], ...mirror([[3.8, 4.4, 7.8], [6.8, 4.6, 2], [2.6, 8.8, -2], [2.6, 8.8, 3.5]])];
/* 番号は画角ボタンの data-v と同じ。ratio はスクリーンの横÷縦。枠はこの形そのままで、黒い余白は作らない */
const F = [
  { name: '通常上映', ratio: 2.39, sp: S71, mode: 'channel', wet: .3, tail: 1.4, sub: .12 },
  { name: 'Dolby Cinema', ratio: 2.39, sp: ATMOS, mode: 'object', wet: .05, tail: .5, sub: .45 },
  { name: 'IMAX(デジタル)', soft: 1, ratio: 1.9, sp: S6, mode: 'channel', wet: .18, tail: 1.8, sub: .65 },
  { name: 'IMAXレーザー', ratio: 1.9, sp: S12, mode: 'channel', wet: .16, tail: 1.8, sub: .8 },
  { name: 'IMAX GT', ratio: 1.43, sp: S12, mode: 'channel', wet: .16, tail: 2, sub: 1 },
  { name: '4DX', ratio: 2.39, sp: S71, mode: 'channel', wet: .24, tail: 1.2, sub: .9 },
  { name: 'MX4D', ratio: 2.39, sp: S71, mode: 'channel', wet: .24, tail: 1.2, sub: .8 },
  { name: 'ScreenX', ratio: 2.39, sp: S71, mode: 'channel', wet: .24, tail: 1.2, sub: .2, sides: 1 }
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
box.innerHTML = '<canvas class="f3d" role="img" aria-label="上映方式ごとのスクリーンの形"></canvas>' +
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
stage.after(panel);
const playBtn = panel.querySelector('.sndPlay'), abBtn = panel.querySelector('.sndAB'), muteBtn = panel.querySelector('.sndMute');

/* ---------- 状態 ---------- */
let v = Number(stage.dataset.v || 4), scene = 'jet', run = null, visible = true, frame = 0;
/* ScreenXは正面の左右に壁の映像が張り出すので、枠全体は正面より横長になる */
const FRONT_W = .72, FRONT_H = .74;
const boxRatio = fmt => (fmt.sides ? fmt.ratio * FRONT_H / FRONT_W : fmt.ratio);
let shown = boxRatio(F[v]);
const still = window.matchMedia('(prefers-reduced-motion: reduce)');
const image = new Image();
let imageAsked = false;
function loadImage() {
  if (imageAsked) return;
  const m = getComputedStyle(document.documentElement).getPropertyValue('--aspect-base').match(/url\(["']?(.*?)["']?\)\s*$/);
  if (!m) return;
  imageAsked = true; image.onload = () => { coarse = null; draw(); }; image.src = m[1];
}

/* IMAXデジタルとレーザーは画角が同じで解像度だけが違うので、デジタルは粗くした画像を貼る */
let source = image, coarse = null;
function softened() {
  if (!coarse && image.naturalWidth) {
    const small = document.createElement('canvas'); small.width = 340; small.height = Math.round(340 * image.naturalHeight / image.naturalWidth);
    small.getContext('2d').drawImage(image, 0, 0, small.width, small.height);
    coarse = document.createElement('canvas'); coarse.width = image.naturalWidth; coarse.height = image.naturalHeight;
    coarse.getContext('2d').drawImage(small, 0, 0, coarse.width, coarse.height);
  }
  return coarse || image;
}
function cover(ratio) {
  const iw = image.naturalWidth, ih = image.naturalHeight;
  return iw / ih > ratio ? [(iw - ih * ratio) / 2, 0, ih * ratio, ih] : [0, (ih - iw / ratio) / 2, iw, iw / ratio];
}
/* ScreenXの左右の壁。外側ほど背が高い台形を、縦の帯に分けて貼る */
function wing(src, side, W, H) {
  const [sx, sy, sw, sh] = cover(F[v].ratio), wide = W * (1 - FRONT_W) / 2, inner = H * FRONT_H, n = 24;
  for (let i = 0; i < n; i++) {
    const k = i / n, h = inner + (H - inner) * k, x = side < 0 ? wide - (k * wide) - wide / n : W - wide + k * wide;
    const from = side < 0 ? sx + sw * .25 * (1 - (i + 1) / n) : sx + sw * (.75 + .25 * k);
    ctx.drawImage(src, from, sy, sw * .25 / n, sh, x, (H - h) / 2, wide / n + .6, h);
  }
  ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath();
  const a = side < 0 ? wide : W - wide, b = side < 0 ? 0 : W;
  ctx.moveTo(a, (H - inner) / 2); ctx.lineTo(b, 0); ctx.lineTo(b, H); ctx.lineTo(a, (H + inner) / 2); ctx.fill();
}

/* ---------- 描画 ---------- */
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
/* 音の位置を画面の上に置く。左右はそのまま、高いほど上、うしろのスピーカーは下の端 */
const spot = (p, W, H) => [clamp(W / 2 + p[0] / 6.8 * (W / 2), 14, W - 14), p[1] > 7 ? 14 : p[2] > 6 ? H - 14 : clamp(H * (.5 - (p[1] - 3) / 9), 14, H - 14)];
function glow(x, y, r, inner, outer) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, inner); g.addColorStop(1, outer);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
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
  const fmt = F[run ? run.v : v];
  stage.style.aspectRatio = String(shown);
  const rect = box.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
  if (!rect.width || !rect.height) return;
  if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) { canvas.width = Math.round(rect.width * dpr); canvas.height = Math.round(rect.height * dpr); }
  const W = rect.width, H = rect.height; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  loadImage();
  const now = performance.now();
  let pos = null, k = 0;
  if (run) { k = Math.min(1, (now - run.t0) / (run.sec * 1000)); pos = SCENES[run.scene].path(k); }
  const fw = fmt.sides ? W * FRONT_W : W, fh = fmt.sides ? H * FRONT_H : H, fx = (W - fw) / 2, fy = (H - fh) / 2;
  if (image.naturalWidth) {
    const src = fmt.soft ? softened() : image;
    ctx.drawImage(src, ...cover(fw / fh), fx, fy, fw, fh);
    if (fmt.sides) { wing(src, -1, W, H); wing(src, 1, W, H); }
  } else { ctx.fillStyle = '#12466e'; ctx.fillRect(fx, fy, fw, fh); }
  /* スクリーンの枠 */
  ctx.strokeStyle = '#8b949f'; ctx.lineWidth = 2; ctx.strokeRect(fx + 1, fy + 1, fw - 2, fh - 2);
  const gains = pos ? mix(fmt, pos) : null;
  const levels = fmt.sp.map((s, i) => (gains ? gains[i] : 0));
  if (pos) {
    fmt.sp.forEach((s, i) => {
      if (levels[i] <= .25) return;
      const [x, y] = spot(s, W, H);
      glow(x, y, 16 + levels[i] * 18, 'rgba(255,205,90,.95)', 'rgba(255,205,90,0)');
    });
    for (let i = 14; i >= 0; i--) {
      const [x, y] = spot(SCENES[run.scene].path(Math.max(0, k - i * .012)), W, H);
      glow(x, y, 22 - i, i ? 'rgba(120,220,255,' + (.5 - i * .03).toFixed(2) + ')' : '#fff', 'rgba(120,220,255,0)');
    }
  }
  const lit = levels.filter(l => l > .25).length;
  box.dataset.speakers = String(fmt.sp.length); box.dataset.lit = String(lit);
  const overhead = fmt.sp.filter(s => s[1] > 8).length;
  nowLabel.textContent = pos ? (run.label ? run.label + '｜' : '') + '音は ' + where(pos) : 'スピーカー ' + fmt.sp.length + '・天井 ' + overhead;
}
function tick() {
  frame = 0;
  const target = boxRatio(F[run ? run.v : v]), moving = !still.matches && Math.abs(target - shown) >= .005;
  shown = moving ? lerp(shown, target, .18) : target;
  if (run && performance.now() - run.t0 >= run.sec * 1000) { const next = run.next; finish(); if (next) next(); }
  draw();
  if (visible && !frame && (run || moving)) frame = requestAnimationFrame(tick);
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
playBtn.addEventListener('click', () => { if (run) { finish(); return; } wakeAudio(); start(v); });
abBtn.addEventListener('click', () => {
  wakeAudio();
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
  wakeAudio(); start(v);
}));
new MutationObserver(() => { const next = Number(stage.dataset.v); if (next !== v) { v = next; finish(); } wakeDraw(); }).observe(stage, { attributes: true, attributeFilter: ['data-v'] });
new MutationObserver(() => { imageAsked = false; loadImage(); wakeDraw(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
if ('IntersectionObserver' in window) new IntersectionObserver(e => { visible = e[0].isIntersecting; if (visible) wakeDraw(); }).observe(stage);
if ('ResizeObserver' in window) new ResizeObserver(wakeDraw).observe(box);
wakeDraw();
})();
