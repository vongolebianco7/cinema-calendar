/* 上映方式ガイドのスクリーン表示とスピーカーの立体図。描画はCanvas、音は鳴らさない。
 * 方式ごとの違いは分かりやすいよう強調している。 */
(() => {
'use strict';
const root = document.getElementById('ratioSlider');
if (!root) return;
const stage = root.querySelector('.ratioStage'), presets = root.querySelector('.ratioPresets');

/* ---------- スピーカーと音の位置 (x: 左右, y: 高さ, z: 奥行き。-z がスクリーン。4つ目は鳴り方の組) ---------- */
/* 配置は方式の違いを見せる略図で、台数は劇場ごとに違う。チャンネル方式は同じ組がそろって鳴り、Atmosは1台ずつ鳴る */
const EAR = [0, 2.4, 1.5];
const group = (ch, list) => list.map(p => [...p, ch]);
const single = (from, list) => list.map((p, i) => [...p, from + i]);
const LCR = [[-3.6, 3, -7.7], [0, 3, -7.7], [3.6, 3, -7.7]];
const side = x => [[x, 3.5, -2.5], [x, 3.7, .8], [x, 3.9, 4.1]];
const rear = k => [[k * 4.6, 4, 7.8], [k * 1.8, 4, 7.8]];
const S71 = [...single(0, LCR), ...group(3, side(-6.8)), ...group(4, side(6.8)), ...group(5, rear(-1)), ...group(6, rear(1))];
const S6 = [...single(0, [...LCR, [0, 7.4, -7.7]]), ...group(4, rear(-1)), ...group(5, rear(1))];
const S12 = [...S6, ...single(6, [[-6.8, 4.4, 1], [6.8, 4.4, 1], [-2.8, 8.8, -2], [2.8, 8.8, -2], [-2.8, 8.8, 3.5], [2.8, 8.8, 3.5]])];
const ATMOS = single(0, [...LCR,
  ...[-6.8, 6.8].flatMap(x => [-3, -.5, 2, 4.5].map(z => [x, 3.8, z])),
  ...[-4.4, -1.6, 1.6, 4.4].map(x => [x, 4, 7.8]),
  ...[-3, 3].flatMap(x => [-4.5, -1.5, 1.5, 4.5].map(z => [x, 8.8, z]))]);
const overheadOf = fmt => fmt.sp.some(s => s[1] > 8);
/* 番号は画角ボタンの data-v と同じ。ratio はスクリーンの横÷縦。枠はこの形そのままで、黒い余白は作らない */
const F = [
  { name: '通常上映', look: 'dim', ratio: 2.39, sp: S71, mode: 'channel' },
  { name: 'Dolby Cinema', look: 'deep', ratio: 2.39, sp: ATMOS, mode: 'object' },
  { name: 'IMAX(デジタル)', soft: 1, ratio: 1.9, sp: S6, mode: 'channel' },
  { name: 'IMAXレーザー', look: 'bright', ratio: 1.9, sp: S12, mode: 'channel' },
  { name: 'IMAX GT', look: 'bright', ratio: 1.43, sp: S12, mode: 'channel' },
  { name: '4DX', chips: 1, ratio: 2.39, sp: S71, mode: 'channel' },
  { name: 'MX4D', chips: 1, ratio: 2.39, sp: S71, mode: 'channel' },
  { name: 'ScreenX', ratio: 2.39, sp: S71, mode: 'channel', sides: 1 }
];
const lerp = (a, b, k) => a + (b - a) * k;
/* 動き回る効果音の位置。天井のある方式だけ、頭の上まで持ち上がる */
function flight(fmt, t) {
  const a = t * 1.25;
  return [4.2 * Math.sin(a), 3.4 + (overheadOf(fmt) ? 5.4 * Math.max(0, Math.sin(a)) : 0), 6.8 * Math.cos(a)];
}
/* 全部のスピーカーが役割を分けて同時に鳴り、そこに部屋を回る効果音が重なる。同じ組は同じ音量になる */
function ensemble(fmt, t) {
  const mover = mix(fmt, flight(fmt, t)), loud = [];
  fmt.sp.forEach((s, i) => {
    const ch = s[3], front = s[2] < -7;
    const own = (front ? .3 : .16) + (front ? .2 : .14) * Math.sin(t * (front ? 5.2 : 2.4) + ch * 1.9);
    loud[ch] = Math.max(loud[ch] || 0, Math.min(1, Math.max(0, own + mover[i] * 1.1)));
  });
  return fmt.sp.map(s => loud[s[3]]);
}

/* ---------- 画面 ---------- */
const box = document.createElement('div');
box.className = 'f3dBox';
box.innerHTML = '<canvas class="f3d" role="img" aria-label="上映方式ごとのスクリーンの形"></canvas>' +

stage.prepend(box);
/* 4D演出の切り替えは客席の上に重ねる */
const fx = document.getElementById('fxChips');
if (fx) stage.append(fx);
const room3d = document.createElement('div');
room3d.className = 'spkWin';
room3d.innerHTML = '<div class="spkHead"><p class="f3dSound" id="fmtSound"></p><p class="f3dNow" aria-live="polite"></p></div><canvas class="spkCanvas" role="img" aria-label="劇場を斜めうしろから見たスピーカーの配置と音の動き"></canvas>';
/* 方式のボタンは左に小さくまとめ、右に立体図を置く */
const top = document.createElement('div');
top.className = 'f3dTop';
presets.before(top);
top.append(presets, room3d);
if (root.dataset.sound) room3d.querySelector('.f3dSound').textContent = root.dataset.sound;
const spk = room3d.querySelector('.spkCanvas'), sctx = spk.getContext('2d');
const canvas = box.querySelector('canvas'), ctx = canvas.getContext('2d'), nowLabel = room3d.querySelector('.f3dNow');
/* ---------- 状態 ---------- */
let v = Number(stage.dataset.v || 4), visible = true, frame = 0;
/* 画面の境目が画像の端に見えないよう、スクリーンのまわりに壁・天井・床を少しだけ描く。長さは横幅を1とした値 */
let shown = 0;
/* 客席は常に表示する。客席は低くまとめて、スクリーンを主役にする */
let motion = { roll: 0, bob: 0 };
const is4D = () => v === 5 || v === 6;
/* 画面はほぼ横幅いっぱい。ScreenXだけは左右の壁に広がる分をあける */
const WIDE_SEATS = .37; /* 座席はスクリーンの下の枠にかからない位置(4D系が傾いても当たらない) */
const wideFit = fmt => (fmt.sides ? { sw: .54, top: .1 } : { sw: .93, top: .085 });
const wideHeight = fmt => wideFit(fmt).top + wideFit(fmt).sw / fmt.ratio + WIDE_SEATS + (fmt.sides ? .04 : 0) + (fmt.chips ? .12 : 0); /* 横幅を1とした高さ */
const viewRatio = idx => 1 / wideHeight(F[idx]);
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
    const small = document.createElement('canvas'); small.width = 600; small.height = Math.round(600 * image.naturalHeight / image.naturalWidth);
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
function chair(cx, y, s, is4d, guest) {
  const X = k => cx + s * k, Y = k => y + s * k;
  if (guest) head(cx, y, s, guest);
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
  /* スクリーンの光が頭と肩の上に当たり、革に縦のつやが出る */
  line('rgba(150,205,255,.85)', Math.max(1, s * .022), () => { ctx.moveTo(X(-.25), Y(.06)); ctx.quadraticCurveTo(X(-.18), Y(.01), X(-.12), Y(.035)); ctx.quadraticCurveTo(X(0), Y(-.012), X(.12), Y(.035)); ctx.quadraticCurveTo(X(.18), Y(.01), X(.25), Y(.06)); });
  const gloss = ctx.createLinearGradient(X(-.36), 0, X(.36), 0);
  for (const [k, a] of [[0, 0], [.24, .13], [.45, 0], [.76, .06], [1, 0]]) gloss.addColorStop(k, 'rgba(190,210,240,' + a + ')');
  fill(gloss, () => ctx.roundRect(X(-.36), Y(.3), s * .72, s * .36, s * .08));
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
/* 座っている観客の後ろ頭。下半分は背もたれに隠れる。guest の番号で髪型を少し変える */
function head(cx, y, s, guest) {
  const tilt = (guest % 3 - 1) * s * .03, x = cx + tilt, r = s * (guest % 2 ? .22 : .2), top = y - s * .09;
  const hair = ['#5a4030', '#3d3a40', '#6b4a2e'][guest % 3];
  /* 耳と首を少し見せて、人の後ろ姿だと分かるようにする */
  for (const k of [-1, 1]) fill('#80604c', () => ctx.ellipse(x + k * r * .98, top + r * .25, r * .17, r * .27, 0, 0, 7));
  fill('#6a4d3d', () => ctx.roundRect(x - r * .4, top + r * .5, r * .8, r * 1.1, r * .2));
  if (guest % 4 === 0) fill(hair, () => ctx.arc(x, top - r * 1.05, r * .45, 0, 7));
  fill(hair, () => ctx.ellipse(x, top, r, r * 1.08, tilt / s, 0, 7));
  if (guest % 4 === 2) fill(hair, () => ctx.roundRect(x - r * 1.15, top - r * .1, r * 2.3, r * 1.7, r * .7));
  line('rgba(175,220,255,.95)', Math.max(1, s * .028), () => { ctx.ellipse(x, top, r * .92, r, tilt / s, Math.PI * 1.1, Math.PI * 1.9); });
}
/* 4D系は4席がひとつの台に乗り、台ごと傾いたり跳ねたりする */
function unit(cx, y, s, moving, guests = []) {
  const gap = s * 1.04, base = y + s * 1.36, half = gap * 2 + s * .04;
  if (moving) { /* 台の下の支柱は床に固定 */
    fill(shade(base - s * .14, base + s * .06, ['#3b414d', '#12151a']), () => ctx.roundRect(cx - s * .42, base - s * .14, s * .84, s * .2, s * .04));
  }
  ctx.save();
  if (moving) { ctx.translate(cx, base + motion.bob * s * .22); ctx.rotate(motion.roll * .11); ctx.translate(-cx, -base); }
  for (let i = 0; i < 4; i++) chair(cx + (i - 1.5) * gap, y, s, moving, guests[i]);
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
  seats(W, H, floor + W * (fmt.sides ? .04 : 0), is4D());
}
/* 自分は前から3列目。前の2列に観客が座り、自分の列は左右の席が手前にのぞく。
 * 段床は奥(スクリーン側)が低く、段の縁と中央の通路に足元灯を置く */
function seats(W, H, floor, moving) {
  const rows = [{ y: .04, s: .082 }, { y: .12, s: .12 }, { y: .24, s: .2 }];
  const aisle = W * .03; /* 中央通路の半分の幅 */
  rows.forEach((row, i) => {
    const top = floor + W * (row.y + row.s * 1.12);
    shape([[0, top], [W, top], [W, H], [0, H]], shade(top, top + W * .12, [['#282d38', '#2d323e', '#333946'][i], '#181b23']));
    ctx.fillStyle = ['#3a404e', '#454c5b', '#515969'][i]; ctx.fillRect(0, top, W, Math.max(2, W * .007));
    for (const side of [-1, 1]) {
      const x = W / 2 + side * aisle;
      glow(x, top + W * .004, W * .018, 'rgba(255,196,90,.85)', 'rgba(255,196,90,0)');
      block(x - W * .004, top, W * .008, W * .006, W * .002, '#ffd88a');
    }
  });
  /* 前の2列。数字は観客の髪型で、0は空席 */
  const audience = [[[0, 3, 0, 2], [5, 0, 4, 0]], [[0, 6, 0], [1, 0, 7]]];
  [0, 1].forEach(r => {
    const s = W * rows[r].s, y = floor + W * rows[r].y, pitch = s * 1.04;
    [-1, 1].forEach((side, block4) => {
      const guests = audience[r][block4], n = moving ? 4 : guests.length;
      const cx = W / 2 + side * (aisle + W * .006 + pitch * n / 2);
      if (moving) unit(cx, y, s, true, guests);
      else guests.forEach((guest, i) => chair(cx + (i - (n - 1) / 2) * pitch, y, s, false, guest));
    });
  });
  /* 自分の列(3列目): 中央の自分の席は描かず、両隣の背もたれが手前にのぞく */
  const mine = rows[2];
  for (const x of [.1, .9]) chair(W * x, floor + W * mine.y, W * mine.s, moving, 0);
}

/* ---------- スピーカーの立体図 ---------- */
const TURN = .55;
function drawSpeakers(fmt, levels, playing) {
  const rect = spk.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
  if (!rect.width || !rect.height) return;
  if (spk.width !== Math.round(rect.width * dpr) || spk.height !== Math.round(rect.height * dpr)) { spk.width = Math.round(rect.width * dpr); spk.height = Math.round(rect.height * dpr); }
  const W = rect.width, H = rect.height, c = sctx;
  c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
  const cy = Math.cos(TURN), sy = Math.sin(TURN), cp = Math.cos(.5), sp = Math.sin(.5);
  /* 部屋の中心を軸に回し、斜め上うしろから見下ろす */
  const at = ([x, y, z]) => {
    const xr = x * cy - z * sy, zr = x * sy + z * cy, yc = y - 4;
    const depth = 34 - zr * cp - yc * sp, f = Math.min(W * 1.02, H * 1.45) * 1.3 / depth;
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
  const ceil = overheadOf(fmt);
  path([[-X, T, -8], [X, T, -8], [X, T, 8], [-X, T, 8], [-X, T, -8]], null, ceil ? 'rgba(111,240,255,.75)' : 'rgba(160,172,190,.35)');
  if (ceil) path([[-X, T, -8], [X, T, -8], [X, T, 8], [-X, T, 8]], 'rgba(111,240,255,.13)');
  const half = fmt.ratio < 2 ? 5.4 : 5.8, tall = Math.min(8, half * 2 / fmt.ratio), low = 1;
  path([[-half, low, -8], [half, low, -8], [half, low + tall, -8], [-half, low + tall, -8]], '#2f6f9e', '#cfe6ff', 1.5);
  for (let z = -2; z <= 5; z += 1.7) for (let x = -4; x <= 4; x += 1.6) path([[x - .5, .35, z], [x + .5, .35, z], [x + .5, .35, z + .7], [x - .5, .35, z + .7]], '#0b0c10', '#4a5261');
  const items = fmt.sp.map((s, i) => {
    const p = at(s);
    return { d: p[2], f: () => {
      const r = Math.max(3, p[3] * .3), on = levels[i], top = s[1] > 8;
      if (s[2] > -7) path([[s[0], 0, s[2]], s], null, top ? 'rgba(111,240,255,.4)' : 'rgba(174,185,200,.3)');
      if (on > .55 && playing) {
        path([s, EAR], null, (top ? 'rgba(111,240,255,' : 'rgba(255,205,90,') + (on * .55).toFixed(2) + ')', 1);
        const q = (performance.now() / 800 + i * .17) % 1;
        c.strokeStyle = (top ? 'rgba(160,245,255,' : 'rgba(255,220,140,') + ((1 - q) * on).toFixed(2) + ')'; c.lineWidth = 1.5; c.beginPath(); c.arc(p[0], p[1], r * (1.4 + q * 2.6), 0, 7); c.stroke();
      }
      if (on > .1) { const g = c.createRadialGradient(p[0], p[1], 0, p[0], p[1], r * (1.4 + on * 2)); const tint = top ? 'rgba(111,240,255,' : 'rgba(255,205,90,'; g.addColorStop(0, tint + Math.min(1, on + .3).toFixed(2) + ')'); g.addColorStop(1, tint + '0)'); c.fillStyle = g; c.beginPath(); c.arc(p[0], p[1], r * (1.4 + on * 2), 0, 7); c.fill(); }
      c.fillStyle = top ? (on > .25 ? '#e6fdff' : '#6fd3e0') : on > .25 ? '#ffe2a0' : '#8b95a6';
      c.beginPath(); c.roundRect(p[0] - r * .75, p[1] - r, r * 1.5, r * 2, r * .35); c.fill();
      c.fillStyle = '#1b1e26'; c.beginPath(); c.arc(p[0], p[1] + r * .25, r * .42, 0, 7); c.fill();
    } };
  });
  items.sort((a, b) => b.d - a.d).forEach(it => it.f());
  const me = at(EAR);
  c.fillStyle = '#ffd45c'; c.beginPath(); c.arc(me[0], me[1], 4, 0, 7); c.fill();
  c.font = '700 11px system-ui'; c.textAlign = 'center';
  c.fillText('あなたの席', me[0], me[1] + 15);
  if (ceil) { const p = at([-X, T, -8]); c.fillStyle = '#8ff3ff'; c.textAlign = 'left'; c.fillText('天井', Math.max(4, p[0] - 4), p[1] - 6); }
  if (playing) comet(fmt, at, path);
}

/* 動く音は尾を引く光の玉で表し、床への点線と影で高さが分かるようにする */
function comet(fmt, at, path) {
  const c = sctx, now = performance.now() / 1000, here = flight(fmt, now), p = at(here);
  path([[here[0], 0, here[2]], here], null, 'rgba(255,255,255,.55)', 1);
  const foot = at([here[0], 0, here[2]]);
  c.fillStyle = 'rgba(255,255,255,.3)'; c.beginPath(); c.ellipse(foot[0], foot[1], 9, 4, 0, 0, 7); c.fill();
  for (let i = 14; i >= 0; i--) {
    const q = at(flight(fmt, now - i * .07));
    c.fillStyle = 'rgba(255,255,255,' + (i ? (.5 * (1 - i / 15)).toFixed(2) : '1') + ')';
    c.beginPath(); c.arc(q[0], q[1], i ? 4.5 * (1 - i / 18) : 6, 0, 7); c.fill();
  }
  c.strokeStyle = overheadOf(fmt) && here[1] > 5 ? '#6ff0ff' : '#ffd45c'; c.lineWidth = 2; c.beginPath(); c.arc(p[0], p[1], 9, 0, 7); c.stroke();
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
function draw() {
  const fmt = F[v];
  if (!shown) shown = viewRatio(v);
  stage.dataset.wide = '1';
  stage.style.aspectRatio = String(shown);
  const rect = box.getBoundingClientRect(), dpr = Math.min(3, window.devicePixelRatio || 1);
  if (!rect.width || !rect.height) return;
  if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) { canvas.width = Math.round(rect.width * dpr); canvas.height = Math.round(rect.height * dpr); }
  const W = rect.width, H = rect.height; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.imageSmoothingQuality = 'high';
  loadImage();
  const now = performance.now();
  room(image.naturalWidth ? (fmt.soft ? softened() : image) : null, W, H, fmt);
  const playing = !still.matches;
  const levels = playing ? ensemble(fmt, performance.now() / 1000) : fmt.sp.map(() => 0);
  const lit = levels.filter(l => l > .25).length;
  drawSpeakers(fmt, levels, playing);
  box.dataset.speakers = String(fmt.sp.length); box.dataset.lit = String(lit);
  const note = overheadOf(fmt) ? '天井からも鳴る' : '正面と壁から鳴る';
  if (nowLabel.textContent !== note) nowLabel.textContent = note;
  nowLabel.dataset.ceiling = overheadOf(fmt) ? '1' : '';
}
function tick() {
  frame = 0;
  const target = viewRatio(v), moving = !still.matches && Math.abs(target - shown) >= .005;
  shown = moving ? lerp(shown, target, .18) : target;
  draw();
  if (visible && !frame && (!still.matches || moving)) frame = requestAnimationFrame(tick);
}
const wakeDraw = () => { if (!frame) frame = requestAnimationFrame(tick); };

/* ---------- 操作 ---------- */
stage.addEventListener('fxmotion', e => { motion = e.detail; wakeDraw(); });
new MutationObserver(() => { const next = Number(stage.dataset.v); if (next !== v) { v = next; motion = { roll: 0, bob: 0 }; } wakeDraw(); }).observe(stage, { attributes: true, attributeFilter: ['data-v'] });
new MutationObserver(() => { imageAsked = false; loadImage(); wakeDraw(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
if ('IntersectionObserver' in window) new IntersectionObserver(e => { visible = e[0].isIntersecting; if (visible) wakeDraw(); }).observe(stage);
if ('ResizeObserver' in window) new ResizeObserver(wakeDraw).observe(box);
wakeDraw();
})();
