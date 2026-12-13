/* 上映方式ガイドのスクリーン表示と立体音響デモ。描画はCanvas、音はWeb Audioの合成音。音声ファイルは同じサイトから読むだけ。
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
  { name: '通常上映', look: 'dim', ratio: 2.39, sp: S71, mode: 'channel', wet: .3, tail: 1.4, sub: .12 },
  { name: 'Dolby Cinema', look: 'deep', ratio: 2.39, sp: ATMOS, mode: 'object', wet: .05, tail: .5, sub: .45 },
  { name: 'IMAX(デジタル)', soft: 1, ratio: 1.9, sp: S6, mode: 'channel', wet: .18, tail: 1.8, sub: .65 },
  { name: 'IMAXレーザー', look: 'bright', ratio: 1.9, sp: S12, mode: 'channel', wet: .16, tail: 1.8, sub: .8 },
  { name: 'IMAX GT', look: 'bright', ratio: 1.43, sp: S12, mode: 'channel', wet: .16, tail: 2, sub: 1 },
  { name: '4DX', ratio: 2.39, sp: S71, mode: 'channel', wet: .24, tail: 1.2, sub: .9 },
  { name: 'MX4D', ratio: 2.39, sp: S71, mode: 'channel', wet: .24, tail: 1.2, sub: .8 },
  { name: 'ScreenX', ratio: 2.39, sp: S71, mode: 'channel', wet: .24, tail: 1.2, sub: .2, sides: 1 }
];
const lerp = (a, b, k) => a + (b - a) * k;
/* 鳴らすのは1種類: 左 → 右 → 上 の3か所から順に声が呼びかける。声はOpen JTalk + HTS Voice "Mei"(CC BY 3.0、credits.html#voice) */
const SPOTS = [[-6.8, 3, -1], [6.8, 3, 1.5], [0, 9, 3]];
const CAPTIONS = ['ほら、ここから……（左）', 'ここからも……（右）', 'そしてここから……（上）'];
const SEC = 7.5, step = k => Math.min(2, Math.floor(k * 3));

/* ---------- 画面 ---------- */
const box = document.createElement('div');
box.className = 'f3dBox';
box.innerHTML = '<canvas class="f3d" role="img" aria-label="上映方式ごとのスクリーンの形"></canvas>' +

stage.prepend(box);
const bar = document.createElement('div');
bar.className = 'f3dBar';
bar.innerHTML = '<button type="button" class="f3dWide"></button>';
stage.after(bar);
const room3d = document.createElement('div');
room3d.className = 'spkWin';
room3d.innerHTML = '<div class="spkHead"><b>スピーカーの位置</b><p class="f3dNow" aria-live="polite"></p></div><canvas class="spkCanvas" role="img" aria-label="劇場を斜めうしろから見たスピーカーの配置"></canvas>';
bar.after(room3d);
const spk = room3d.querySelector('.spkCanvas'), sctx = spk.getContext('2d');
const canvas = box.querySelector('canvas'), ctx = canvas.getContext('2d'), nowLabel = room3d.querySelector('.f3dNow');
const panel = document.createElement('div');
panel.className = 'sndPanel';
const ICON = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7z"/></svg>',
  stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="1.5"/></svg>',
  on: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 8.5a5 5 0 010 7M18.5 6a8.5 8.5 0 010 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  off: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9l6 6M22 9l-6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>'
};
panel.innerHTML = '<div class="sndRow"><button type="button" class="sndPlay" aria-label="再生">' + ICON.play + '</button><button type="button" class="sndAB">通常と聞き比べる</button><button type="button" class="sndMute" aria-label="音を消している" aria-pressed="false">' + ICON.off + '</button></div>' +
  '<p class="sndHint">右のスピーカーを押すと音が出ます。イヤホンで聞いてください</p>';
room3d.after(panel);
const playBtn = panel.querySelector('.sndPlay'), abBtn = panel.querySelector('.sndAB'), muteBtn = panel.querySelector('.sndMute');

/* ---------- 状態 ---------- */
let v = Number(stage.dataset.v || 4), run = null, visible = true, frame = 0;
/* 画面の境目が画像の端に見えないよう、スクリーンのまわりに壁・天井・床を少しだけ描く。長さは横幅を1とした値 */
const nearFit = fmt => (fmt.sides ? { sw: .54, top: .1, bottom: .085 } : { sw: .93, top: .085, bottom: .055 });
const boxRatio = fmt => 1 / (nearFit(fmt).top + nearFit(fmt).sw / fmt.ratio + nearFit(fmt).bottom);
let shown = 0;
/* 引きの視点は客席ごと後ろから見る。4DXとMX4Dは座席の動きが主役なので最初から引き */
let wideChoice = false, motion = { roll: 0, bob: 0 };
const wideBtn = bar.querySelector('.f3dWide');
const is4D = () => v === 5 || v === 6;
const isWide = () => is4D() || !!wideChoice;
/* 引きでも画面はほぼ横幅いっぱい。座席は画面の下に少し重ねる。ScreenXだけは左右の壁に広がる分をあける */
const WIDE_SEATS = .49; /* 座席はスクリーンの下の枠にかからない位置(4D系が傾いても当たらない) */
const wideFit = fmt => (fmt.sides ? { sw: .54, top: .1 } : { sw: .93, top: .085 });
const wideHeight = fmt => wideFit(fmt).top + wideFit(fmt).sw / fmt.ratio + WIDE_SEATS + (fmt.sides ? .05 : 0); /* 横幅を1とした高さ */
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
  wide -= 10; /* 正面の枠とのあいだに壁を少し見せる */
  for (let i = 0; i < n; i++) {
    const k = i / n, h = inner + (outer - inner) * k, x = side < 0 ? wide - (k * wide) - wide / n : W - wide + k * wide;
    const from = side < 0 ? sx + sw * SIDE * (1 - (i + 1) / n) : sx + sw * (1 - SIDE + SIDE * k);
    ctx.drawImage(src, from, sy, sw * SIDE / n, sh, x, mid - h / 2, wide / n + .6, h);
    ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = .45; ctx.drawImage(src, from, sy, sw * SIDE / n, sh, x, mid - h / 2, wide / n + .6, h); ctx.restore();
  }
  /* 縁のデザインは正面のスクリーンと同じ(黒い縁と細い枠)。手前側は画面の外まで続く */
  const a = side < 0 ? wide : W - wide, b = side < 0 ? -8 : W + 8, out = side < 0 ? 1 : -1;
  const slope = (outer - inner) / 2 / wide, far = 8 * slope;
  for (const [color, width, gap] of [['#05070b', 4, 2], ['#9aa3b0', 1, 4.5]]) {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath();
    ctx.moveTo(b, mid - outer / 2 - far - gap); ctx.lineTo(a + out * gap, top - gap); ctx.lineTo(a + out * gap, top + inner + gap); ctx.lineTo(b, mid + outer / 2 + far + gap); ctx.stroke();
  }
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
  fill(shade(Y(1), Y(1.3), ['#1a1c21', '#060709']), () => { ctx.moveTo(X(-.14), Y(.98)); ctx.lineTo(X(.14), Y(.98)); ctx.lineTo(X(.2), Y(1.26)); ctx.lineTo(X(-.2), Y(1.26)); });
  /* 背もたれの外殻: 肩が丸く、腰に向かって少し細くなる */
  fill(shade(Y(.2), Y(1.05), ['#1d1f25', '#0a0b0e']), () => {
    ctx.moveTo(X(-.37), Y(1.04)); ctx.bezierCurveTo(X(-.42), Y(.7), X(-.45), Y(.42), X(-.36), Y(.28));
    ctx.bezierCurveTo(X(-.24), Y(.18), X(.24), Y(.18), X(.36), Y(.28)); ctx.bezierCurveTo(X(.45), Y(.42), X(.42), Y(.7), X(.37), Y(1.04)); });
  line('rgba(215,225,240,.45)', Math.max(1, s * .016), () => { ctx.moveTo(X(-.34), Y(.29)); ctx.bezierCurveTo(X(-.22), Y(.2), X(.22), Y(.2), X(.34), Y(.29)); });
  /* 縫い目 */
  for (const k of [-.23, .23]) line('rgba(255,255,255,.13)', Math.max(1, s * .014), () => { ctx.moveTo(X(k), Y(.3)); ctx.quadraticCurveTo(X(k * 1.18), Y(.62), X(k), Y(.66)); });
  /* 頭の部分: 左右の張り出しと中央のクッション */
  fill(shade(Y(0), Y(.3), ['#30333b', '#14161b']), () => {
    ctx.moveTo(X(-.27), Y(.27)); ctx.bezierCurveTo(X(-.34), Y(.06), X(-.24), Y(-.01), X(-.15), Y(.03));
    ctx.quadraticCurveTo(X(0), Y(-.02), X(.15), Y(.03)); ctx.bezierCurveTo(X(.24), Y(-.01), X(.34), Y(.06), X(.27), Y(.27)); ctx.quadraticCurveTo(X(0), Y(.21), X(-.27), Y(.27)); });
  for (const k of [-.15, .15]) line('rgba(255,255,255,.12)', Math.max(1, s * .012), () => { ctx.moveTo(X(k), Y(.05)); ctx.lineTo(X(k * 1.08), Y(.22)); });
  /* 背面の下側は樹脂のカバー。4D系はここに風と水の噴き出し口がある */
  fill(shade(Y(.66), Y(1.06), ['#15171c', '#08090c']), () => { ctx.roundRect(X(-.34), Y(.68), s * .68, s * .38, [s * .1, s * .1, s * .04, s * .04]); });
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
  shape([[0, floor], [W, floor], [W, H], [0, H]], shade(floor, H, ['#2b303c', '#3a404e']));
  shape([[0, floor], [W, floor], [W, floor + 2], [0, floor + 2]], '#4a5162');
}
/* 画質の違い(明るさ・コントラスト)はスクリーンの映像だけに重ねる。座席や壁の色は方式で変えない */
function tone(fmt, src, crop, x, y, w, h) {
  ctx.save();
  if (fmt.look === 'dim') { ctx.fillStyle = 'rgba(70,74,84,.16)'; ctx.fillRect(x, y, w, h); }
  else if (fmt.look) {
    ctx.globalCompositeOperation = fmt.look === 'deep' ? 'soft-light' : 'screen'; ctx.globalAlpha = fmt.look === 'deep' ? .75 : .2;
    ctx.drawImage(src, ...crop, x, y, w, h);
  }
  ctx.restore();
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
    tone(fmt, src, frontCrop(fmt, fmt.ratio), x, y, sw, sh);
    if (fmt.sides) { wing(src, -1, W, x, y, sh, sh * 1.4); wing(src, 1, W, x, y, sh, sh * 1.4); }
  } else shape([[x, y], [x + sw, y], [x + sw, y + sh], [x, y + sh]], '#12466e');
  frameScreen(x, y, sw, sh);
  const moving = is4D(), far = W * .095;
  for (const cx of [W * .28, W * .72]) unit(cx, floor + W * (fmt.sides ? .095 : .045), far, moving);
  unit(W / 2, floor + W * (fmt.sides ? .24 : .19), W * .2, moving);
}

/* ---------- スピーカーの立体図 ---------- */
const TURN = .55;
function drawSpeakers(fmt, levels) {
  const rect = spk.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
  if (!rect.width || !rect.height) return;
  if (spk.width !== Math.round(rect.width * dpr) || spk.height !== Math.round(rect.height * dpr)) { spk.width = Math.round(rect.width * dpr); spk.height = Math.round(rect.height * dpr); }
  const W = rect.width, H = rect.height, c = sctx;
  c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
  const cy = Math.cos(TURN), sy = Math.sin(TURN), cp = Math.cos(.5), sp = Math.sin(.5);
  /* 部屋の中心を軸に回し、斜め上うしろから見下ろす */
  const at = ([x, y, z]) => {
    const xr = x * cy - z * sy, zr = x * sy + z * cy, yc = y - 4;
    const depth = 34 - zr * cp - yc * sp, f = Math.min(W, H * 1.45) * 1.36 / depth;
    return [W / 2 + xr * f, H * .5 - (yc * cp - zr * sp) * f, depth, f];
  };
  const path = (pts, fill, stroke, width) => {
    c.beginPath(); pts.map(at).forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
    if (fill) { c.closePath(); c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = width || 1; c.stroke(); }
  };
  const X = 7.2, T = 9.2;
  path([[-X, 0, -8], [X, 0, -8], [X, 0, 8], [-X, 0, 8]], '#20252f', '#3c4452');
  for (const [x, z] of [[-X, -8], [X, -8], [X, 8], [-X, 8]]) path([[x, 0, z], [x, T, z]], null, 'rgba(160,172,190,.35)');
  path([[-X, T, -8], [X, T, -8], [X, T, 8], [-X, T, 8], [-X, T, -8]], null, 'rgba(160,172,190,.35)');
  const half = fmt.ratio < 2 ? 5.4 : 5.8, tall = Math.min(8, half * 2 / fmt.ratio), low = 1;
  path([[-half, low, -8], [half, low, -8], [half, low + tall, -8], [-half, low + tall, -8]], '#2f6f9e', '#cfe6ff', 1.5);
  for (let z = -2; z <= 5; z += 1.7) for (let x = -4; x <= 4; x += 1.6) path([[x - .5, .35, z], [x + .5, .35, z], [x + .5, .35, z + .7], [x - .5, .35, z + .7]], '#0b0c10', '#4a5261');
  const items = fmt.sp.map((s, i) => {
    const p = at(s);
    return { d: p[2], f: () => {
      const r = Math.max(3, p[3] * .3), on = levels[i], top = s[1] > 8;
      if (s[2] > -7) path([[s[0], 0, s[2]], s], null, top ? 'rgba(199,155,255,.45)' : 'rgba(174,185,200,.35)');
      if (on > .25 && run) {
        path([s, EAR], null, 'rgba(255,205,90,' + (.35 + on * .5).toFixed(2) + ')', 2);
        const beat = ((performance.now() - run.t0) / 500) % 1;
        for (const d of [0, .5]) { const q = (beat + d) % 1; c.strokeStyle = 'rgba(255,220,140,' + ((1 - q) * on).toFixed(2) + ')'; c.lineWidth = 2; c.beginPath(); c.arc(p[0], p[1], r * (1.6 + q * 4), 0, 7); c.stroke(); }
      }
      if (on > .1) { const g = c.createRadialGradient(p[0], p[1], 0, p[0], p[1], r * (2 + on * 4)); g.addColorStop(0, 'rgba(255,205,90,' + Math.min(1, on + .3).toFixed(2) + ')'); g.addColorStop(1, 'rgba(255,205,90,0)'); c.fillStyle = g; c.beginPath(); c.arc(p[0], p[1], r * (2 + on * 4), 0, 7); c.fill(); }
      c.fillStyle = on > .25 ? '#ffe2a0' : top ? '#c79bff' : '#dfe6f0';
      c.beginPath(); c.roundRect(p[0] - r * .75, p[1] - r, r * 1.5, r * 2, r * .35); c.fill();
      c.fillStyle = '#1b1e26'; c.beginPath(); c.arc(p[0], p[1] + r * .25, r * .42, 0, 7); c.fill();
    } };
  });
  items.sort((a, b) => b.d - a.d).forEach(it => it.f());
  const me = at(EAR);
  c.fillStyle = '#ffd45c'; c.beginPath(); c.arc(me[0], me[1], 4, 0, 7); c.fill();
  c.font = '700 11px system-ui'; c.textAlign = 'center';
  c.fillText('あなたの席', me[0], me[1] + 15);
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
/* その方式で実際に音が出る高さ */
function heardHeight(fmt, p) {
  if (fmt.mode === 'object') return p[1];
  return mix(fmt, p).reduce((sum, g, i) => sum + g * g * fmt.sp[i][1], 0);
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
  if (run) { k = Math.min(1, (now - run.t0) / (SEC * 1000)); pos = SPOTS[step(k)]; }
  const near = nearFit(fmt), fw = W * near.sw, fh = fw / fmt.ratio, fx = (W - fw) / 2, fy = W * near.top;
  const src = image.naturalWidth ? (fmt.soft ? softened() : image) : null;
  if (wide) room(src, W, H, fmt);
  else {
    wall(W, H, H - W * near.bottom * .55);
    if (src) {
      ctx.drawImage(src, ...frontCrop(fmt, fw / fh), fx, fy, fw, fh);
      tone(fmt, src, frontCrop(fmt, fw / fh), fx, fy, fw, fh);
      if (fmt.sides) { wing(src, -1, W, fx, fy, fh, fh * 1.36); wing(src, 1, W, fx, fy, fh, fh * 1.36); }
    } else { ctx.fillStyle = '#12466e'; ctx.fillRect(fx, fy, fw, fh); }
    frameScreen(fx, fy, fw, fh);
  }
  const gains = pos ? mix(fmt, pos) : null;
  const levels = fmt.sp.map((s, i) => (gains ? gains[i] : 0));
  const lit = levels.filter(l => l > .25).length;
  drawSpeakers(fmt, levels);
  bar.hidden = is4D();
  box.dataset.speakers = String(fmt.sp.length); box.dataset.lit = String(lit);
  const overhead = fmt.sp.filter(s => s[1] > 8).length;
  const noCeiling = pos && pos[1] > 7.5 && heardHeight(F[run.v], pos) < 7;
  nowLabel.textContent = pos ? (run.label ? run.label + '｜' : '') + CAPTIONS[step(k)] + (noCeiling ? '→この方式は上から出ない' : '') : 'スピーカー ' + fmt.sp.length + '・天井 ' + overhead;
}
function tick() {
  frame = 0;
  const target = viewRatio(run ? run.v : v), moving = !still.matches && Math.abs(target - shown) >= .005;
  shown = moving ? lerp(shown, target, .18) : target;
  if (run && performance.now() - run.t0 >= SEC * 1000) { const next = run.next; finish(); if (next) next(); }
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
/* 声は最初に鳴らすときに読み込んで使い回す */
let voices = null;
const loadVoices = () => voices || (voices = Promise.all([1, 2, 3].map(i => fetch('assets/voice/koko' + i + '.mp3?v=1')
  .then(r => { if (!r.ok) throw new Error('voice'); return r.arrayBuffer(); })
  .then(data => new Promise((done, fail) => ctxA.decodeAudioData(data, done, fail))))).catch(() => { voices = null; return null; }));
/* 耳の位置から見た方向に音を置く。上は高音を持ち上げ、うしろはこもらせて違いを強調する */
function place(input, points, times) {
  const pan = node('createPanner', { panningModel: 'HRTF', rolloffFactor: 0 }), up = node('createBiquadFilter', { type: 'peaking', frequency: 8000, Q: .8 }), behind = node('createBiquadFilter', { type: 'lowpass' });
  points.forEach((p, i) => {
    const x = p[0] - EAR[0], y = p[1] - EAR[1], z = p[2] - EAR[2], len = Math.hypot(x, y, z) || 1;
    const set = i ? 'linearRampToValueAtTime' : 'setValueAtTime', at = times[i];
    if (pan.positionX) { pan.positionX[set](x / len * 2, at); pan.positionY[set](y / len * 2, at); pan.positionZ[set](z / len * 2, at); }
    else if (!i) pan.setPosition(x / len * 2, y / len * 2, z / len * 2);
    up.gain[set](Math.max(0, y / len) * 14, at);
    behind.frequency[set](z > 0 ? 18000 - (z / len) * 16600 : 18000, at);
  });
  input.connect(up).connect(behind).connect(pan);
  if (!ctxA.createStereoPanner) { pan.connect(master); return; }
  /* スマホのイヤホンでもわかるように、左右の振り分けを強める */
  const side = node('createStereoPanner');
  points.forEach((p, i) => {
    const x = p[0] - EAR[0], len = Math.hypot(x, p[1] - EAR[1], p[2] - EAR[2]) || 1;
    side.pan[i ? 'linearRampToValueAtTime' : 'setValueAtTime'](Math.max(-1, Math.min(1, x / len * 1.1)), times[i]);
  });
  pan.connect(side).connect(master);
}
function sound(idx, buffers) {
  const fmt = F[idx], start0 = ctxA.currentTime + .05;
  const comp = node('createDynamicsCompressor'), level = node('createGain', { gain: 1.1 });
  master = node('createGain'); master.connect(level).connect(comp).connect(ctxA.destination);
  const room = node('createConvolver'), wet = node('createGain', { gain: fmt.wet * .6 });
  room.buffer = noiseBuffer(fmt.tail, true); room.connect(wet).connect(master);
  live = [];
  SPOTS.forEach((spot, n) => {
    const t0 = start0 + n * SEC / 3 + .15, source = node('createBufferSource'), dry = node('createGain', { gain: 1 - fmt.wet * .6 });
    source.buffer = buffers[n]; source.connect(dry); source.connect(room);
    if (fmt.mode === 'object') place(dry, [spot], [t0]); /* 音の場所そのものから鳴らす */
    else mix(fmt, spot).forEach((g, i) => { if (g <= .08) return; const gain = node('createGain', { gain: g }); dry.connect(gain); place(gain, [fmt.sp[i]], [t0]); }); /* 決まった位置のスピーカーから鳴らす */
    source.start(t0); live.push(source);
  });
}
function hush() {
  live.forEach(s => { try { s.stop(); } catch (_) { /* 停止済み */ } }); live = [];
  if (master) { try { master.disconnect(); } catch (_) { /* 切断済み */ } master = null; }
}
function finish() {
  asked++; run = null; hush(); playBtn.innerHTML = ICON.play; playBtn.setAttribute('aria-label', '再生'); delete box.dataset.playing; wakeDraw();
}
let asked = 0;
function begin(idx, label, next, buffers) {
  run = { v: idx, t0: performance.now(), label, next };
  box.dataset.playing = '1'; playBtn.innerHTML = ICON.stop; playBtn.setAttribute('aria-label', '止める');
  if (buffers && soundOn()) sound(idx, buffers);
  wakeDraw();
}
/* 音を出すときは声の読み込みを待ってから、光と音を同時に始める */
function start(idx, label, next) {
  finish();
  const mine = ++asked;
  if (!ctxA || !soundOn()) { begin(idx, label, next, null); return; }
  loadVoices().then(buffers => { if (mine === asked) begin(idx, label, next, buffers); });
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
wideBtn.addEventListener('click', () => { wideChoice = !isWide(); wakeDraw(); });
stage.addEventListener('fxmotion', e => { motion = e.detail; if (isWide()) wakeDraw(); });
new MutationObserver(() => { const next = Number(stage.dataset.v); if (next !== v) { v = next; motion = { roll: 0, bob: 0 }; finish(); } wakeDraw(); }).observe(stage, { attributes: true, attributeFilter: ['data-v'] });
new MutationObserver(() => { imageAsked = false; loadImage(); wakeDraw(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
if ('IntersectionObserver' in window) new IntersectionObserver(e => { visible = e[0].isIntersecting; if (visible) wakeDraw(); }).observe(stage);
if ('ResizeObserver' in window) new ResizeObserver(wakeDraw).observe(box);
wakeDraw();
})();
