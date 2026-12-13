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

stage.prepend(box);
const bar = document.createElement('div');
bar.className = 'f3dBar';
bar.innerHTML = '<p class="f3dNow" aria-live="polite"></p><button type="button" class="f3dWide"></button>';
stage.after(bar);
const canvas = box.querySelector('canvas'), ctx = canvas.getContext('2d'), nowLabel = bar.querySelector('.f3dNow');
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
  '<div class="sndRow"><button type="button" class="sndPlay" aria-label="再生">' + ICON.play + '</button><button type="button" class="sndAB">通常と聞き比べる</button><button type="button" class="sndMute" aria-label="音を消している" aria-pressed="false">' + ICON.off + '</button></div>' +
  '<p class="sndHint">右のスピーカーを押すと音が出ます。ヘッドホンがおすすめです</p>';
bar.after(panel);
const playBtn = panel.querySelector('.sndPlay'), abBtn = panel.querySelector('.sndAB'), muteBtn = panel.querySelector('.sndMute');

/* ---------- 状態 ---------- */
let v = Number(stage.dataset.v || 4), scene = 'jet', run = null, visible = true, frame = 0;
/* 画面の境目が画像の端に見えないよう、スクリーンのまわりに壁・天井・床を少しだけ描く。長さは横幅を1とした値 */
const nearFit = fmt => (fmt.sides ? { sw: .72, top: .09, bottom: .08 } : { sw: .93, top: .085, bottom: .055 });
const boxRatio = fmt => 1 / (nearFit(fmt).top + nearFit(fmt).sw / fmt.ratio + nearFit(fmt).bottom);
let shown = 0;
/* 引きの視点は客席ごと後ろから見る。4DXとMX4Dは座席の動きが主役なので最初から引き */
let wideChoice = false, motion = { roll: 0, bob: 0 };
const wideBtn = bar.querySelector('.f3dWide');
const is4D = () => v === 5 || v === 6;
const isWide = () => is4D() || !!wideChoice;
/* 引きでも画面はほぼ横幅いっぱい。座席は画面の下に少し重ねる。ScreenXだけは左右の壁に広がる分をあける */
const WIDE_SEATS = .49; /* 座席はスクリーンの下の枠にかからない位置(4D系が傾いても当たらない) */
const wideFit = fmt => (fmt.sides ? { sw: .76, top: .09 } : { sw: .93, top: .085 });
const wideHeight = fmt => wideFit(fmt).top + wideFit(fmt).sw / fmt.ratio + WIDE_SEATS; /* 横幅を1とした高さ */
const viewRatio = idx => (isWide() ? 1 / wideHeight(F[idx]) : boxRatio(F[idx]));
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
/* ScreenXは1枚の映像を左右の壁まで広げる。正面は中央、壁はその外側の続きで、同じ部分は映さない */
const SIDE = .2;
function frontCrop(fmt, ratio) {
  const [x, y, w, h] = cover(ratio);
  return fmt.sides ? [x + w * SIDE, y + h * SIDE, w * (1 - SIDE * 2), h * (1 - SIDE * 2)] : [x, y, w, h];
}
/* ScreenXの左右の壁。外側ほど背が高い台形を、縦の帯に分けて貼る。wide は壁の幅、top と inner は正面の位置、outer は外側の高さ */
function wing(src, side, W, wide, top, inner, outer) {
  const [sx, , sw] = cover(F[v].ratio), [, sy, , sh] = frontCrop(F[v], F[v].ratio), n = 24, mid = top + inner / 2;
  for (let i = 0; i < n; i++) {
    const k = i / n, h = inner + (outer - inner) * k, x = side < 0 ? wide - (k * wide) - wide / n : W - wide + k * wide;
    const from = side < 0 ? sx + sw * SIDE * (1 - (i + 1) / n) : sx + sw * (1 - SIDE + SIDE * k);
    ctx.drawImage(src, from, sy, sw * SIDE / n, sh, x, mid - h / 2, wide / n + .6, h);
  }
  ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath();
  const a = side < 0 ? wide : W - wide, b = side < 0 ? 0 : W;
  ctx.moveTo(a, top); ctx.lineTo(b, mid - outer / 2); ctx.lineTo(b, mid + outer / 2); ctx.lineTo(a, top + inner); ctx.fill();
}
function shape(points, fill) {
  ctx.fillStyle = fill; ctx.beginPath(); points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.fill();
}
const block = (x, y, w, h, r, fill) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); };
/* 後ろから見た座席1脚。(cx, y) は頭の部分の上端中央、s は幅 */
function fill(style, draw) { ctx.fillStyle = style; ctx.beginPath(); draw(); ctx.fill(); }
function shade(y0, y1, stops) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  return g;
}
function line(style, width, draw) { ctx.strokeStyle = style; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.beginPath(); draw(); ctx.stroke(); }
function chair(cx, y, s, is4d) {
  const X = k => cx + s * k, Y = k => y + s * k;
  /* 脚 */
  fill(shade(Y(1), Y(1.3), ['#2a2e37', '#0d0f13']), () => { ctx.moveTo(X(-.14), Y(.98)); ctx.lineTo(X(.14), Y(.98)); ctx.lineTo(X(.2), Y(1.26)); ctx.lineTo(X(-.2), Y(1.26)); });
  /* 背もたれの外殻: 肩が丸く、腰に向かって少し細くなる */
  fill(shade(Y(.2), Y(1.05), ['#7d2733', '#4a151d']), () => {
    ctx.moveTo(X(-.37), Y(1.04)); ctx.bezierCurveTo(X(-.42), Y(.7), X(-.45), Y(.42), X(-.36), Y(.28));
    ctx.bezierCurveTo(X(-.24), Y(.18), X(.24), Y(.18), X(.36), Y(.28)); ctx.bezierCurveTo(X(.45), Y(.42), X(.42), Y(.7), X(.37), Y(1.04)); });
  line('rgba(255,170,170,.4)', Math.max(1, s * .016), () => { ctx.moveTo(X(-.34), Y(.29)); ctx.bezierCurveTo(X(-.22), Y(.2), X(.22), Y(.2), X(.34), Y(.29)); });
  /* 縫い目 */
  for (const k of [-.23, .23]) line('rgba(0,0,0,.35)', Math.max(1, s * .014), () => { ctx.moveTo(X(k), Y(.3)); ctx.quadraticCurveTo(X(k * 1.18), Y(.62), X(k), Y(.66)); });
  /* 頭の部分: 左右の張り出しと中央のクッション */
  fill(shade(Y(0), Y(.3), ['#a23a46', '#66202a']), () => {
    ctx.moveTo(X(-.27), Y(.27)); ctx.bezierCurveTo(X(-.34), Y(.06), X(-.24), Y(-.01), X(-.15), Y(.03));
    ctx.quadraticCurveTo(X(0), Y(-.02), X(.15), Y(.03)); ctx.bezierCurveTo(X(.24), Y(-.01), X(.34), Y(.06), X(.27), Y(.27)); ctx.quadraticCurveTo(X(0), Y(.21), X(-.27), Y(.27)); });
  for (const k of [-.15, .15]) line('rgba(0,0,0,.3)', Math.max(1, s * .012), () => { ctx.moveTo(X(k), Y(.05)); ctx.lineTo(X(k * 1.08), Y(.22)); });
  /* 背面の下側は樹脂のカバー。4D系はここに風と水の噴き出し口がある */
  fill(shade(Y(.66), Y(1.06), ['#2c313b', '#14171d']), () => { ctx.roundRect(X(-.34), Y(.68), s * .68, s * .38, [s * .1, s * .1, s * .04, s * .04]); });
  if (is4d) for (const k of [-.13, .13]) {
    fill('#0a0c10', () => ctx.arc(X(k), Y(.8), s * .042, 0, 7));
    fill('#7f8998', () => ctx.arc(X(k), Y(.8), s * .016, 0, 7));
  }
  /* ひじ掛けとカップ置き */
  for (const side of [-1, 1]) {
    const x = X(side * .46);
    fill(shade(Y(.6), Y(1.02), ['#232730', '#101217']), () => ctx.roundRect(x - s * .055, Y(.64), s * .11, s * .38, s * .035));
    fill('#474e5c', () => ctx.ellipse(x, Y(.64), s * .072, s * .032, 0, 0, 7));
    fill('#0b0d11', () => ctx.ellipse(x, Y(.64), s * .042, s * .018, 0, 0, 7));
  }
}
/* 4D系は4席がひとつの台に乗り、台ごと傾いたり跳ねたりする */
function unit(cx, y, s, moving) {
  const gap = s * 1.04, base = y + s * 1.36, half = gap * 2 + s * .04;
  if (moving) { /* 台の下の支柱は床に固定 */
    fill(shade(base - s * .14, base + s * .06, ['#3b414d', '#12151a']), () => ctx.roundRect(cx - s * .42, base - s * .14, s * .84, s * .2, s * .04));
  }
  ctx.save();
  if (moving) { ctx.translate(cx, base + motion.bob * s * .22); ctx.rotate(motion.roll * .11); ctx.translate(-cx, -base); }
  for (let i = 0; i < 4; i++) chair(cx + (i - 1.5) * gap, y, s, moving);
  if (moving) {
    fill(shade(y + s * 1.08, y + s * 1.24, ['#596171', '#222732']), () => ctx.roundRect(cx - half, y + s * 1.1, half * 2, s * .13, s * .04));
    line('rgba(255,255,255,.35)', 1, () => { ctx.moveTo(cx - half + s * .05, y + s * 1.11); ctx.lineTo(cx + half - s * .05, y + s * 1.11); });
  }
  ctx.restore();
}
/* スクリーンではない部分: 天井と照明、正面の壁、床の手前の縁 */
function wall(W, H, floor) {
  const back = ctx.createLinearGradient(0, 0, 0, floor);
  back.addColorStop(0, '#3b4150'); back.addColorStop(1, '#232834');
  shape([[0, 0], [W, 0], [W, H], [0, H]], back);
  const ceil = W * .032;
  shape([[0, 0], [W, 0], [W - W * .05, ceil], [W * .05, ceil]], '#171a22');
  for (let i = 0; i < 5; i++) {
    const x = W * (.18 + i * .16);
    glow(x, ceil, W * .045, 'rgba(255,226,170,.55)', 'rgba(255,226,170,0)');
    block(x - W * .008, ceil - W * .009, W * .016, W * .006, W * .003, '#ffe9bd');
  }
  shape([[0, floor], [W, floor], [W, H], [0, H]], '#171b24');
  shape([[0, floor], [W, floor], [W, floor + 2], [0, floor + 2]], '#4a5162');
}
/* 黒い縁と細い枠で、壁からスクリーンを区切る */
function frameScreen(x, y, w, h) {
  ctx.strokeStyle = '#05070b'; ctx.lineWidth = 4; ctx.strokeRect(x - 2, y - 2, w + 4, h + 4);
  ctx.strokeStyle = '#9aa3b0'; ctx.lineWidth = 1; ctx.strokeRect(x - 4.5, y - 4.5, w + 9, h + 9);
}
/* 引きの視点: 壁と床、スクリーン、2列の座席 */
function room(src, W, H, fmt) {
  const fit = wideFit(fmt), sw = W * fit.sw, sh = sw / fmt.ratio, x = (W - sw) / 2, y = W * fit.top, floor = y + sh;
  wall(W, H, floor + W * .012);
  if (src) {
    ctx.drawImage(src, ...frontCrop(fmt, fmt.ratio), x, y, sw, sh);
    if (fmt.sides) { wing(src, -1, W, x, y, sh, sh * 1.4); wing(src, 1, W, x, y, sh, sh * 1.4); }
  } else shape([[x, y], [x + sw, y], [x + sw, y + sh], [x, y + sh]], '#12466e');
  frameScreen(x, y, sw, sh);
  const moving = is4D(), far = W * .095;
  for (const cx of [W * .28, W * .72]) unit(cx, floor + W * .045, far, moving);
  unit(W / 2, floor + W * .19, W * .2, moving);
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
  const wide = isWide();
  if (!shown) shown = viewRatio(v);
  stage.dataset.wide = wide ? '1' : '';
  wideBtn.textContent = wide ? '客席を隠す' : '客席を表示';
  wideBtn.hidden = is4D();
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
  const near = nearFit(fmt), fw = W * near.sw, fh = fw / fmt.ratio, fx = (W - fw) / 2, fy = W * near.top;
  const src = image.naturalWidth ? (fmt.soft ? softened() : image) : null;
  if (wide) room(src, W, H, fmt);
  else {
    wall(W, H, H - W * near.bottom * .55);
    if (src) {
      ctx.drawImage(src, ...frontCrop(fmt, fw / fh), fx, fy, fw, fh);
      if (fmt.sides) { wing(src, -1, W, fx, fy, fh, fh * 1.36); wing(src, 1, W, fx, fy, fh, fh * 1.36); }
    } else { ctx.fillStyle = '#12466e'; ctx.fillRect(fx, fy, fw, fh); }
    frameScreen(fx, fy, fw, fh);
  }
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
  const target = viewRatio(run ? run.v : v), moving = !still.matches && Math.abs(target - shown) >= .005;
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
  if (!soundOn()) return; /* 音を出すと決めるまで、端末の音声には触れない */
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
  if (!soundOn()) muteBtn.click(); /* 「聞き比べる」は音を聞く操作なので、ここで音を出す */
  wakeAudio();
  const mine = v || 1;
  start(0, '① 通常', () => start(mine, '② ' + F[mine].name));
});
muteBtn.addEventListener('click', () => {
  const on = !soundOn(); muteBtn.setAttribute('aria-pressed', String(on)); muteBtn.setAttribute('aria-label', on ? '音を出す' : '音を消している'); muteBtn.innerHTML = on ? ICON.on : ICON.off;
  if (!on) hush(); else { wakeAudio(); if (run) start(v); }
});
panel.querySelectorAll('[data-scene]').forEach(b => b.addEventListener('click', () => {
  scene = b.dataset.scene;
  panel.querySelectorAll('[data-scene]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  panel.querySelector('.sndHint').textContent = SCENES[scene].label + '：' + SCENES[scene].hint;
  wakeAudio(); start(v);
}));
wideBtn.addEventListener('click', () => { wideChoice = !isWide(); wakeDraw(); });
stage.addEventListener('fxmotion', e => { motion = e.detail; if (isWide()) wakeDraw(); });
new MutationObserver(() => { const next = Number(stage.dataset.v); if (next !== v) { v = next; motion = { roll: 0, bob: 0 }; finish(); } wakeDraw(); }).observe(stage, { attributes: true, attributeFilter: ['data-v'] });
new MutationObserver(() => { imageAsked = false; loadImage(); wakeDraw(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
if ('IntersectionObserver' in window) new IntersectionObserver(e => { visible = e[0].isIntersecting; if (visible) wakeDraw(); }).observe(stage);
if ('ResizeObserver' in window) new ResizeObserver(wakeDraw).observe(box);
wakeDraw();
})();
