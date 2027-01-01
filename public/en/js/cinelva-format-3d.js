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
/* IMAXデジタルは専用の6チャンネル。正面は左・中央・右と画面の上の1つ、うしろは左右の隅に1つずつ(低音用の1チャンネルはない) */
const IMAX_REAR = k => [[k * 6.4, 4, 7.8]];
const S6 = [...single(0, [...LCR, [0, 7.4, -7.7]]), ...group(4, IMAX_REAR(-1)), ...group(5, IMAX_REAR(1))];
/* IMAXの12チャンネル: 6チャンネルに、横の壁の左右1つずつと、天井の4つを足す */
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
  { name: 'ScreenX', ratio: 2.39, sp: S71, mode: 'channel', sides: 1 },
  { name: 'ULTRA 4DX', chips: 1, ratio: 2.39, sp: S71, mode: 'channel', sides: 1 },
  { name: '轟音・爆音上映', look: 'dim', ratio: 2.39, sp: S71, mode: 'channel' },
  { name: 'ULTIRA', look: 'bright', ratio: 2.39, sp: S71, mode: 'channel', big: 1 },
  { name: 'プレミアシート', ratio: 2.39, sp: S71, mode: 'channel', premium: 1 },
  { name: 'フィルム上映', look: 'dim', soft: 1, ratio: 1.85, sp: S71, mode: 'channel', grain: 1 },
  { name: '応援上映・絶叫上映', ratio: 2.39, sp: S71, mode: 'channel', pens: 1 },
  { name: 'ライブビューイング', ratio: 2.39, sp: S71, mode: 'channel', live: 1 },
  { name: 'ScreenX with Dolby Atmos', ratio: 2.39, sp: ATMOS, mode: 'object', sides: 1 }
];
/* 音の迫力(弾ける光の大きさ)。通常を控えめに、音響を売りにする方式ほど大きく見せる */
[.5, 1, .75, 1, 1, .65, .65, .55, .65, 1.25, .8, .5, .5, .6, .7, 1].forEach((p, i) => { F[i].power = p; });
/* 客席の大きさと数は方式でそろえる。4DXとMX4Dは座席が大きく数が少ないので別にする */
[.74, .74, .62, .62, .62, 1, 1, .74, 1, .74, .74, .74, .74, .74, .74, .74].forEach((k, i) => { F[i].seat = k; });
const rowsOf = k => {
  const sizes = (k < .7 ? [.052, .062, .076, .094] : [.058, .074, .094]).map(n => n * k);
  let y = .022 + sizes[0] * .35;
  return sizes.map((s, i) => { if (i) y += sizes[i - 1] * 1.2; return { y, s }; });
};
const seatsHeight = k => { const last = rowsOf(k).at(-1); return last.y + last.s * 1.36; };
const lerp = (a, b, k) => a + (b - a) * k;
/* 動き回る効果音の位置。天井のある方式だけ、頭の上まで持ち上がる */
function flight(fmt, t) {
  const a = t * 1.25;
  return [4.2 * Math.sin(a), 3.4 + (overheadOf(fmt) ? 5.4 * Math.max(0, Math.sin(a)) : 0), 6.8 * Math.cos(a)];
}
/* 音の位置に近いスピーカーほど大きく鳴る(左右も上下も)。
 * Dolby Atmosは1台ずつ、ほかの方式は同じ組(右の壁の列など)がまとめて同じ大きさで鳴る */
function ensemble(fmt, t) {
  const pos = flight(fmt, t), near = fmt.sp.map(x => Math.exp(-((x[0] - pos[0]) ** 2 + (x[1] - pos[1]) ** 2 + (x[2] - pos[2]) ** 2) / 34));
  const top = Math.max(...near) || 1, loud = [];
  fmt.sp.forEach((x, i) => { loud[x[3]] = Math.max(loud[x[3]] || 0, near[i] / top); });
  return fmt.sp.map((x, i) => {
    /* 壁はいつも鳴っていて黄色く光る。近い側ほど大きくなる。天井は音が上にあるときに光る */
    const base = x[1] > 8 ? .06 : .36;
    return Math.min(1, base + (1 - base) * (fmt.mode === 'object' ? near[i] / top : loud[x[3]]) + .06 * Math.sin(t * 5 + i));
  });
}

/* ---------- 画面 ---------- */
const box = document.createElement('div');
box.className = 'f3dBox';
box.innerHTML = '<canvas class="f3d" role="img" aria-label="上映方式ごとのスクリーンの形"></canvas>';
stage.prepend(box);
/* 4D演出の切り替えは客席の上に重ねる */
const fx = document.getElementById('fxChips');
if (fx) stage.append(fx);
/* IMAXは「本来の画角」と「拡大上映(額縁)」を大きな画面で切り替えて比べる */
let blow = false;
const dmr = document.createElement('div');
dmr.className = 'fxChips dmrChips'; dmr.id = 'imax-upscale'; dmr.setAttribute('role', 'group'); dmr.setAttribute('aria-label', 'IMAXの上映のしかた');
dmr.innerHTML = '<button type="button" data-blow="0">IMAX本来の画角</button><button type="button" data-blow="1">拡大上映（額縁）</button>';
stage.append(dmr);
const isImax = i => i === 2 || i === 3;
function setBlow(on) {
  blow = on; dmr.hidden = !isImax(v);
  dmr.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.blow === '1') === blow)));
  explain(v); wakeDraw();
}
dmr.addEventListener('click', e => { const b = e.target.closest('button'); if (b) setBlow(b.dataset.blow === '1'); });
window.showUpscale = () => { window.showFormat?.(2); v = 2; setBlow(true); stage.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
const room3d = document.createElement('div');
room3d.className = 'spkWin';
room3d.innerHTML = '<div class="spkHead"><p class="spkTitle"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 9q2.2 3 0 6M18.6 6.5q4.2 5.5 0 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><b>音響</b><span class="spkWave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span></p><p class="f3dSound" id="fmtSound"></p><p class="f3dNow" aria-live="polite"></p><p class="spkKey"><span><i class="ball"></i>音の位置</span><span><i class="box"></i>壁から出る音</span><span class="keyTop"><i class="box top"></i>天井から出る音</span></p></div><div class="spkBox"><canvas class="spkCanvas" role="img" aria-label="劇場を斜めうしろから見たスピーカーの配置と音の動き"></canvas></div>';
/* 左から、主な方式、組み合わせ・特殊上映、音の立体図 */
const top = document.createElement('div');
top.className = 'f3dTop';
presets.before(top);
top.append(presets, ...root.querySelectorAll('.ratioCombos'), room3d);
if (root.dataset.sound) room3d.querySelector('.f3dSound').textContent = root.dataset.sound;
const spk = room3d.querySelector('.spkCanvas'), sctx = spk.getContext('2d');
const canvas = box.querySelector('canvas'), screenCtx = canvas.getContext('2d'), nowLabel = room3d.querySelector('.f3dNow');
/* 客席は別の画像に描いておくことがあるので、描き先は切り替えられる */
let ctx = screenCtx, stands = null;
/* ---------- 方式の解説(番号は画角ボタンの data-v と同じ) ---------- */
/* 解説は映像(体感)と音響を1行ずつ */
const GUIDE = [
  [['映像', '劇場の標準スクリーン'], ['音響', '壁に並んだスピーカーで包む']],
  [['映像', '黒が深く明暗の差が大きい'], ['音響', 'Dolby Atmos、スピーカーを1つずつ鳴らし分ける']],
  [['映像', '2K2台、画角は最大1.90:1'], ['音響', '専用スピーカーの6チャンネル']],
  [['映像', '4Kレーザーで精細・明るい'], ['音響', '12チャンネル。横と天井が増える']],
  [['映像', '4Kレーザー2台の大型画面'], ['音響', '多くは12チャンネルで頭上まで使う']],
  [['体感', '座席の動きと風・水・香り'], ['座席', '4席が台ごと動き、前の席から水が出る']],
  [['体感', '座席の動きと風・霧・香り'], ['座席', 'ひじ掛けから水と風が出る']],
  [['映像', '左右の壁まで映る(一部の場面)'], ['音響', '音の設備は劇場によって違う']],
  [['体感', '座席の動きと左右の壁の映像'], ['音響', '音は劇場の設備で鳴る']],
  [['音響', '低音を強くして、体に響く'], ['映像', '画面は通常の上映と同じ']],
  [['映像', '壁いっぱいの大型スクリーン'], ['音響', '高音から低音を分けて鳴らす4ウェイ']],
  [['座席', '広くて仕切りのある特別席'], ['料金', '追加料金。席の種類は劇場で違う']],
  [['映像', '温かい色味とやわらかい映像'], ['上映', 'イベントや特集が中心']],
  [['観客', '声援・ペンライトOKの回'], ['音響', 'みんなで盛り上がる前提']],
  [['映像', 'コンサートや舞台の生中継'], ['観客', '配信ではなく劇場で一緒に観る']],
  [['映像', '左右の壁まで映る(一部の場面)'], ['音響', 'Dolby Atmos、スピーカーを1つずつ鳴らし分ける']]
];
const note = document.createElement('dl');
note.className = 'fmtGuide';
stage.after(note);
function explain(i) {
  const rows = blow && isImax(i) ? [['映像', '通常の絵を拡大、上下は黒い縁'], GUIDE[i][1]] : GUIDE[i];
  note.replaceChildren(...rows.map(([term, ...lines]) => {
    const row = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = term;
    dd.append(...lines.map(text => { const line = document.createElement('span'); line.textContent = text; return line; }));
    row.append(dt, dd); return row;
  }));
}

/* ---------- 状態 ---------- */
[2, 3].forEach(i => { F[i].blow = 1; });
let v = Number(stage.dataset.v || 4), visible = true, frame = 0;
/* 画面の境目が画像の端に見えないよう、スクリーンのまわりに壁・天井・床を少しだけ描く。長さは横幅を1とした値 */
let shown = 0;
/* 客席は常に表示する。客席は低くまとめて、スクリーンを主役にする */
let motion = { roll: 0, bob: 0 };
const is4D = () => v === 5 || v === 6 || v === 8;
/* 画面はほぼ横幅いっぱい。ScreenXだけは左右の壁に広がる分をあける */
const wideFit = fmt => (fmt.sides ? { sw: .58, top: .11 } : fmt.big ? { sw: .99, top: .07 } : { sw: .93, top: .085 });
const wideHeight = fmt => wideFit(fmt).top + wideFit(fmt).sw / fmt.ratio + seatsHeight(fmt.seat) + (fmt.sides ? -.012 : 0) + (fmt.chips || fmt.blow ? .12 : 0); /* 横幅を1とした高さ */
/* 方式を切り替えてもページが上下に動かないよう、枠の高さはいちばん背の高い方式にそろえる */
const viewRatio = () => 1 / Math.max(...F.map(wideHeight));
/* 端末で「動きを減らす」がオンのときは止めておき、「動きを再生」を押した人にだけ動かす。
 * Windowsでアニメーション効果を切っているPCもこれに当たるので、止まった理由と再生手段を画面に出す */
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
const still = { get matches() { return calm.matches && root.dataset.motion !== 'on'; } };
/* Windowsは「アニメーション効果」のオフが節電やリモート接続のためのことも多く、止まった絵は故障に見える。
 * 最初から再生し、「動きを止める」ボタンを出しておく。ほかの端末は設定どおり止めておく */
if (calm.matches && !root.dataset.motion && /Windows/.test(navigator.userAgent)) root.dataset.motion = 'on';
const play = document.createElement('button');
play.type = 'button'; play.className = 'motionPlay';
function syncPlay() { play.hidden = !calm.matches; play.textContent = still.matches ? '▶ 動きを再生' : '動きを止める'; }
play.addEventListener('click', () => { root.dataset.motion = still.matches ? 'on' : 'off'; syncPlay(); wakeDraw(); });
calm.addEventListener?.('change', () => { syncPlay(); wakeDraw(); });
stage.append(play); syncPlay();
const image = new Image();
let imageAsked = false;
function loadImage() {
  if (imageAsked) return;
  const m = getComputedStyle(document.documentElement).getPropertyValue('--aspect-base').match(/url\(["']?(.*?)["']?\)\s*$/);
  if (!m) return;
  imageAsked = true; image.onload = () => { small = film = env = plate = null; draw(); }; image.src = m[1];
}

/* スクリーンの映像は1枚の画像から毎回描き起こす: ゆっくり寄るカメラ、水の揺らぎ、差し込む光、泡、横切る魚 */
let film = null, plate = null, env = null;
/* 1コマの時刻。コマの中では全部同じ時刻で描き、動きのむらをなくす */
let clock = performance.now();
/* 映像は、画面に映る範囲だけを、画面の画素ちょうどの大きさで作る。縮め直さないので鮮明なまま軽い。
 * view は元の画像の上での範囲 [左, 上, 幅, 高さ]、filmScale は元の画像1画素あたりの大きさ */
let filmScale = 1, view = [0, 0, 1, 1];
function sizeFilm(fmt, shownWidth) {
  const crop = cover(fmt.ratio);
  filmScale = Math.min(1.5, shownWidth / crop[2]);
  view = fmt.sides ? [0, 0, image.naturalWidth, image.naturalHeight] : crop; /* ScreenXの壁は上下の景色も使う */
}
/* 元の画像の座標で書いた切り抜きを、作った映像の上の座標に直す */
const cut = (src, [x, y, w, h]) => {
  if (!src.view) return [x, y, w, h];
  const [vx, vy, vw, vh] = src.view, kx = src.width / vw, ky = src.height / vh;
  return [(x - vx) * kx, (y - vy) * ky, w * kx, h * ky];
};
/* クジラ・ダイバー・カメは画像から切り抜いた別レイヤー。[左, 上] は元の画像上の位置 */
const CAST = { whale: [368, 2], diver: [513, 468], turtle: [1235, 446] };
const layers = {};
for (const key of [...Object.keys(CAST).flatMap(n => [n, n + '-bg']), 'fish', 'fg-left', 'fg-right']) {
  layers[key] = new Image(); layers[key].src = '/assets/scene/' + key + '.webp?v=20261213b';
}
/* 画像から切り抜いた魚。[左, 幅, 高さ]。右向き */
const FISH = [[0, 110, 62], [114, 94, 50], [212, 92, 52], [406, 88, 44]];
/* 群れ: [高さ, 速さ, 向き, 大きさ, 匹数, 出るタイミング] */
const SCHOOLS = [[.30, .045, 1, .9, 7, 0], [.47, .06, -1, .6, 9, .45], [.22, .035, -1, .45, 8, .7], [.66, .085, 1, 1.5, 3, .25]];
/* 尾を振る動きは32コマ分を一度だけ描いておき、毎回は1匹1枚で済ませる */
const BEATS = 32, PAD = 6;
let shoal = null;
function fishSprites() {
  shoal = FISH.map(([sx, fw, fh]) => {
    const sheet = document.createElement('canvas'); sheet.width = (fw + 4) * BEATS; sheet.height = fh + PAD * 2;
    const c = sheet.getContext('2d');
    /* 尾に向かうほど大きく振る */
    for (let b = 0; b < BEATS; b++) for (let at = 0; at < fw; at += 2) {
      const size = Math.min(3, fw - at);
      c.drawImage(layers.fish, sx + at, 0, size, fh, b * (fw + 4) + 2 + at, PAD + Math.sin(b / BEATS * Math.PI * 2 + at * .05) * 5 * (1 - at / fw) ** 2, size, fh);
    }
    return sheet;
  });
}
function schools(c, t, w, h) {
  if (!shoal) fishSprites();
  SCHOOLS.forEach(([level, speed, dir, size, count, start], g) => {
    for (let i = 0; i < count; i++) {
      const k = ((t * speed + start + (i * .37 % 1) * .22) % 1.5) - .25;
      const x = w * (dir > 0 ? k : 1 - k), y = h * (level + ((i * .618 % 1) - .5) * .12) + Math.sin(t * 1.4 + i * 2 + g) * h * .008;
      const kind = (i + g) % FISH.length, [, fw, fh] = FISH[kind], scale = size * (.75 + (i * .53 % 1) * .45);
      if (x < -fw * scale || x > w + fw * scale) continue;
      const beat = Math.floor((t * 9 + i) / (Math.PI * 2) * BEATS) % BEATS;
      c.save(); c.translate(x, y); c.scale(dir * scale, scale); c.rotate(Math.sin(t * 1.4 + i * 2 + g) * .07);
      c.drawImage(shoal[kind], beat * (fw + 4), 0, fw + 4, fh + PAD * 2, -fw / 2 - 2, -fh / 2 - PAD, fw + 4, fh + PAD * 2);
      c.restore();
    }
  });
}
/* 水面の光が海底にゆらめく模様と、泡の粒は一度だけ作る */
let caustic = null, bubble = null;
function textures() {
  caustic = document.createElement('canvas'); caustic.width = caustic.height = 192;
  const cc = caustic.getContext('2d'), px = cc.createImageData(192, 192), k = Math.PI * 2 / 192;
  for (let y = 0; y < 192; y++) for (let x = 0; x < 192; x++) {
    const v = Math.abs(Math.sin(k * (2 * x + y) + 2 * Math.sin(k * 2 * y)) + Math.sin(k * (x - 3 * y) + 2 * Math.sin(k * 3 * x))) / 2;
    const i = (y * 192 + x) * 4; px.data[i] = 170; px.data[i + 1] = 235; px.data[i + 2] = 255; px.data[i + 3] = 255 * (1 - v) ** 7;
  }
  cc.putImageData(px, 0, 0);
  bubble = document.createElement('canvas'); bubble.width = bubble.height = 48;
  const bc = bubble.getContext('2d'), body = bc.createRadialGradient(24, 24, 6, 24, 24, 23);
  for (const [at, color] of [[0, 'rgba(180,230,255,.04)'], [.72, 'rgba(180,230,255,.16)'], [.93, 'rgba(235,250,255,.8)'], [1, 'rgba(235,250,255,0)']]) body.addColorStop(at, color);
  bc.fillStyle = body; bc.fillRect(0, 0, 48, 48);
  const glint = bc.createRadialGradient(17, 15, 0, 17, 15, 8);
  glint.addColorStop(0, 'rgba(255,255,255,.95)'); glint.addColorStop(1, 'rgba(255,255,255,0)');
  bc.fillStyle = glint; bc.fillRect(0, 0, 48, 48);
}
/* 手前のサンゴは奥より速く近づき、奥行きが出る */
function foreground(c, t, w, h, zoom) {
  const near = 1 + (zoom - 1) * 1.1 + .006 * Math.sin(t * .9), l = layers['fg-left'], r = layers['fg-right'];
  c.drawImage(l, -w * .004 * Math.sin(t * .8), h - l.naturalHeight * near, l.naturalWidth * near, l.naturalHeight * near);
  c.drawImage(r, w - r.naturalWidth * near + w * .004 * Math.sin(t * .7), h - r.naturalHeight * near, r.naturalWidth * near, r.naturalHeight * near);
}
const ready = () => Object.values(layers).every(i => i.complete && i.naturalWidth);
/* 切り抜いた跡を背景で埋めた下地を1回だけ作る */
function backdrop() {
  if (!ready()) return image;
  if (!plate || plate.scale !== filmScale) {
    /* 最初に一度だけきれいに縮めておき、毎回の描画はほぼ等倍で済ませる */
    const k = Math.min(1, filmScale * 1.14);
    plate = document.createElement('canvas'); plate.scale = filmScale; plate.width = Math.round(image.naturalWidth * k); plate.height = Math.round(image.naturalHeight * k);
    const c = plate.getContext('2d', { alpha: false }); c.imageSmoothingQuality = 'high';
    c.scale(plate.width / image.naturalWidth, plate.height / image.naturalHeight); c.drawImage(image, 0, 0);
    for (const [name, [x, y]] of Object.entries(CAST)) c.drawImage(layers[name + '-bg'], x, y);
  }
  return plate;
}
/* 生き物を細い帯に分けてずらし、体をくねらせる。vertical は縦の帯(左右にのびる体)、そうでなければ横の帯 */
function swim(c, img, x, y, vertical, bend) {
  const w = img.naturalWidth, h = img.naturalHeight, long = vertical ? w : h, step = 20;
  /* 帯ごとに傾けて隣とつなげるので、太い帯でも段差が出ない */
  for (let at = 0; at < long; at += step) {
    const full = Math.min(step, long - at), size = Math.min(step + 1, long - at), d = bend(at / long), slope = (bend((at + full) / long) - d) / full;
    c.save();
    if (vertical) { c.transform(1, slope, 0, 1, x + at, y + d); c.drawImage(img, at, 0, size, h, 0, 0, size, h); }
    else { c.transform(1, 0, slope, 1, x + d, y + at); c.drawImage(img, 0, at, w, size, 0, 0, w, size); }
    c.restore();
  }
}
function cast(c, t) {
  /* クジラは頭(左)を安定させ、尾に向かうほど大きく上下に打つ */
  const [wx, wy] = CAST.whale;
  swim(c, layers.whale, wx + 26 * Math.sin(t * .33), wy + 9 * Math.sin(t * .6), true,
    u => 34 * Math.max(0, u - .4) ** 2 / .36 * Math.sin(t * 1.5 - u * 2.6) + 7 * Math.max(0, .3 - u) * Math.sin(t * 1.5));
  /* ダイバーはフィンを蹴りながら少しずつ前後する */
  const [dx, dy] = CAST.diver;
  swim(c, layers.diver, dx + 30 * Math.sin(t * .41), dy + 14 * Math.sin(t * .83), false,
    u => 16 * Math.max(0, u - .42) / .58 * Math.sin(t * 4.2 - u * 5));
  /* カメは体を傾けて泳ぎ、手足をかく */
  const [tx, ty] = CAST.turtle, img = layers.turtle;
  c.save(); c.translate(tx + img.naturalWidth / 2 - 70 + 75 * Math.sin(t * .21), ty + img.naturalHeight / 2 + 16 * Math.sin(t * .5));
  c.rotate(.07 * Math.sin(t * 1.3));
  swim(c, img, -img.naturalWidth / 2, -img.naturalHeight / 2, false, u => 11 * Math.max(0, u - .45) / .55 * Math.sin(t * 2.6));
  c.restore();
}
function scene(t) {
  const w = image.naturalWidth, h = image.naturalHeight;
  if (still.matches || !w) return image;
  const [vx, vy, vw, vh] = view, fw = Math.round(vw * filmScale), fh = Math.round(vh * filmScale);
  if (!film) film = document.createElement('canvas');
  if (film.width !== fw || film.height !== fh) { film.width = fw; film.height = fh; }
  const c = film.getContext('2d', { alpha: false });
  c.setTransform(fw / vw, 0, 0, fh / vh, -vx * fw / vw, -vy * fh / vh);
  film.view = view;
  c.imageSmoothingQuality = 'medium';
  const zoom = 1.08 + .055 * Math.sin(t * .2), dw = w * zoom, dh = h * zoom;
  const ox = (w - dw) / 2 + w * .012 * Math.sin(t * .17), oy = (h - dh) / 2 + h * .01 * Math.sin(t * .29);
  const band = 14, base = backdrop();
  const px = base.width / w, py = base.height / h;
  for (let y = Math.floor(vy / band) * band; y < vy + vh; y += band) {
    const sway = Math.sin(t * 1.7 + y * .016) * w * .0017 + Math.sin(t * .9 + y * .007) * w * .0012;
    c.drawImage(base, 0, (y - oy) / zoom * py, w * px, (band + 1) / zoom * py, ox + sway, y, dw, band + 1);
  }
  if (F[v].sides) { /* 生き物を描く前の景色を、左右の壁用に取っておく */
    if (!env) env = document.createElement('canvas');
    if (env.width !== fw || env.height !== fh) { env.width = fw; env.height = fh; }
    env.view = view;
    env.getContext('2d', { alpha: false }).drawImage(film, 0, 0);
  }
  /* 泡と生き物はカメラの寄りに合わせて置く */
  c.save(); c.translate(ox, oy); c.scale(zoom, zoom);
  if (base !== image) cast(c, t);
  c.save(); c.globalCompositeOperation = 'screen';
  for (let i = 0; i < 6; i++) {
    const x = w * (.3 + i * .09 + .03 * Math.sin(t * .5 + i * 2)), a = .07 + .09 * Math.max(0, Math.sin(t * .8 + i * 1.7));
    const g = c.createLinearGradient(0, 0, 0, h * .8);
    g.addColorStop(0, 'rgba(190,235,255,' + a.toFixed(3) + ')'); g.addColorStop(1, 'rgba(190,235,255,0)');
    c.fillStyle = g; c.beginPath(); c.moveTo(x - w * .012, 0); c.lineTo(x + w * .018, 0); c.lineTo(x + w * (.09 + i * .012), h * .8); c.lineTo(x + w * .02, h * .8); c.fill();
  }
  c.restore();
  if (!caustic) textures();
  if (base !== image) schools(c, t, w, h);
  /* ダイバーの呼吸の泡 */
  const lead = base !== image ? 30 * Math.sin(t * .41) : 0;
  for (let i = 0; i < 34; i++) {
    const k = (t * (.13 + (i % 4) * .012) + i * .137) % 1, r = w * (.0028 + (i * 7 % 5) * .0016) * (.55 + k);
    c.globalAlpha = Math.min(1, (1 - k) * 1.6);
    c.drawImage(bubble, w * .46 + lead + Math.sin(t * 2.3 + i) * w * .014 * (k + .2) + (i % 5) * w * .003 - r, h * (.49 - k * .45) - r, r * 2, r * 2 * (1 + .12 * Math.sin(t * 7 + i)));
  }
  /* 水中をただよう細かな粒 */
  c.fillStyle = '#d8f3ff';
  for (let layer = 0; layer < 3; layer++) {
    const depth = .3 + layer * .35, size = w * .0011 * (1 + depth);
    c.globalAlpha = .18 + depth * .3; c.beginPath();
    for (let i = layer; i < 90; i += 3) {
      const x = ((i * .6180339 + t * .006 * depth) % 1) * w, y = ((i * .7548776 + t * .004 * depth + .01 * Math.sin(t + i)) % 1) * h;
      c.moveTo(x + size, y); c.arc(x, y, size, 0, 7);
    }
    c.fill();
  }
  c.globalAlpha = 1;
  /* 海底とサンゴに水面の光が揺れる */
  c.save(); c.globalCompositeOperation = 'overlay';
  for (const [speed, size, alpha] of [[14, 1.7, .5], [-10, 2.4, .35]]) {
    const step = 192 * size;
    c.globalAlpha = alpha;
    for (let x = -step + ((t * speed) % step + step) % step - step; x < w; x += step) for (let y = h * .66; y < h; y += step * .55) c.drawImage(caustic, x, y, step, step * .55);
  }
  c.restore();
  if (base !== image) foreground(c, t, w, h, zoom);
  c.restore();
  c.globalAlpha = 1;
  return film;
}
/* IMAXデジタルとレーザーは画角が同じで解像度だけが違うので、デジタルは粗くした映像を映す */
let small = null;
function softened(frame) {
  const w = Math.round(600 * view[2] / image.naturalWidth), h = Math.round(w * view[3] / view[2]);
  if (!small) small = document.createElement('canvas');
  if (small.width !== w || small.height !== h) { small.width = w; small.height = h; }
  const c = small.getContext('2d', { alpha: false }); c.imageSmoothingQuality = 'medium';
  c.drawImage(frame, ...cut(frame, view), 0, 0, w, h); small.view = view;
  return small;
}
function cover(ratio) {
  const iw = image.naturalWidth, ih = image.naturalHeight;
  return iw / ih > ratio ? [(iw - ih * ratio) / 2, 0, ih * ratio, ih] : [0, (ih - iw / ratio) / 2, iw, iw / ratio];
}
/* ScreenXは正面に通常と同じ画角を映し、左右の壁にはその外へ続く景色を広げる。
 * 景色は生き物を除いた背景を折り返して作るので、クジラやダイバーが二重に映ることはない */
/* ScreenXの左右の壁が、手前側で正面の何倍の高さに見えるか */
const WALL = 1.75;
const SIDE = .3;
function frontCrop(fmt, ratio) { return cover(ratio); }
/* ScreenXの左右の壁。外側ほど背が高い台形を、縦の帯に分けて貼る。wide は壁の幅、top と inner は正面の位置、outer は外側の高さ */
function wing(src, side, W, wide, top, inner, outer) {
  const scenery = env || src, [sx, sy, sw, sh] = cover(F[v].ratio), ih = image.naturalHeight, n = 40, mid = top + inner / 2;
  const edge = side < 0 ? wide : W - wide, far = side < 0 ? 0 : W;
  /* 帯の段差が出ないよう、壁の台形で切り抜いてから貼る。正面との境目はぴったり重ねる */
  ctx.save(); ctx.beginPath();
  ctx.moveTo(edge - side * .5, top); ctx.lineTo(far, mid - outer / 2); ctx.lineTo(far, mid + outer / 2); ctx.lineTo(edge - side * .5, top + inner); ctx.closePath(); ctx.clip();
  /* 壁は手前に向かってくる面。奥は細かく、手前ほど大きく見える遠近で貼る */
  const near = u => inner / (1 - u * (1 - inner / outer)), place = u => (near(u) - inner) / (outer - inner);
  for (let i = 0; i < n; i++) {
    const u0 = i / n, u1 = (i + 1) / n, k = (u0 + u1) / 2, h = near(u1) + 2, w = (place(u1) - place(u0)) * wide, x = side < 0 ? wide - place(u1) * wide : W - wide + place(u0) * wide;
    /* 正面に近い側は正面の端の景色から続き、外側ほど上下にも広がる */
    const step = sw * SIDE / n, from = side < 0 ? sx + step * i : sx + sw - step * (i + 1), tall = sh + (ih - sh) * k, high = sy * (1 - k);
    ctx.save(); ctx.translate(x + w / 2, 0); ctx.scale(-1, 1);
    ctx.drawImage(scenery, ...cut(scenery, [from, high, step, tall]), -w / 2 - .5, mid - h / 2, w + 1, h);
    ctx.restore();
  }
  /* 角の陰影と、手前ほど少し暗くする奥行き */
  const g = ctx.createLinearGradient(edge, 0, far, 0);
  for (const [at, a] of [[0, .55], [.16, .12], [.6, 0], [1, .12]]) g.addColorStop(at, 'rgba(0,6,14,' + a + ')');
  ctx.fillStyle = g; ctx.fillRect(Math.min(edge, far) - 1, 0, wide + 2, mid + outer / 2);
  ctx.restore();
}
/* 3面をまとめて囲む細い縁。面の間には枠を入れない */
function frameWrap(W, x, y, w, h, outer) {
  const mid = y + h / 2;
  ctx.strokeStyle = '#05070b'; ctx.lineWidth = 3; ctx.lineJoin = 'round';
  for (const k of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(0, mid + k * (outer / 2 + 1.5)); ctx.lineTo(x, mid + k * (h / 2 + 1.5)); ctx.lineTo(x + w, mid + k * (h / 2 + 1.5)); ctx.lineTo(W, mid + k * (outer / 2 + 1.5)); ctx.stroke();
  }
  /* 映像の光が手前の床に落ちる */
  const spill = ctx.createLinearGradient(0, y + h, 0, y + h + W * .1);
  spill.addColorStop(0, 'rgba(70,170,235,.3)'); spill.addColorStop(1, 'rgba(70,170,235,0)');
  shape([[x, y + h + 3], [x + w, y + h + 3], [W, mid + outer / 2 + 3], [W, y + h + W * .1], [0, y + h + W * .1], [0, mid + outer / 2 + 3]], spill);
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
  fill(shade(Y(.2), Y(1.05), wine ? ['#7a2a3c', '#2c0d16'] : ['#1d1f25', '#0a0b0e']), () => {
    ctx.moveTo(X(-.37), Y(1.04)); ctx.bezierCurveTo(X(-.42), Y(.7), X(-.45), Y(.42), X(-.36), Y(.28));
    ctx.bezierCurveTo(X(-.24), Y(.18), X(.24), Y(.18), X(.36), Y(.28)); ctx.bezierCurveTo(X(.45), Y(.42), X(.42), Y(.7), X(.37), Y(1.04)); });
  line('rgba(215,225,240,.16)', Math.max(1, s * .016), () => { ctx.moveTo(X(-.34), Y(.29)); ctx.bezierCurveTo(X(-.22), Y(.2), X(.22), Y(.2), X(.34), Y(.29)); });
  /* 縫い目 */
  for (const k of [-.23, .23]) line('rgba(255,255,255,.13)', Math.max(1, s * .014), () => { ctx.moveTo(X(k), Y(.3)); ctx.quadraticCurveTo(X(k * 1.18), Y(.62), X(k), Y(.66)); });
  /* 頭の部分: 左右の張り出しと中央のクッション */
  fill(shade(Y(0), Y(.3), wine ? ['#9a3a50', '#3e1220'] : ['#30333b', '#14161b']), () => {
    ctx.moveTo(X(-.27), Y(.27)); ctx.bezierCurveTo(X(-.34), Y(.06), X(-.24), Y(-.01), X(-.15), Y(.03));
    ctx.quadraticCurveTo(X(0), Y(-.02), X(.15), Y(.03)); ctx.bezierCurveTo(X(.24), Y(-.01), X(.34), Y(.06), X(.27), Y(.27)); ctx.quadraticCurveTo(X(0), Y(.21), X(-.27), Y(.27)); });
  for (const k of [-.15, .15]) line('rgba(255,255,255,.12)', Math.max(1, s * .012), () => { ctx.moveTo(X(k), Y(.05)); ctx.lineTo(X(k * 1.08), Y(.22)); });
  /* 革に縦のつやが出る */
  const gloss = ctx.createLinearGradient(X(-.36), 0, X(.36), 0);
  for (const [k, a] of [[0, 0], [.24, .13], [.45, 0], [.76, .06], [1, 0]]) gloss.addColorStop(k, 'rgba(190,210,240,' + a + ')');
  fill(gloss, () => ctx.roundRect(X(-.36), Y(.3), s * .72, s * .36, s * .08));
  /* 背面の下側は樹脂のカバー。4D系はここに風と水の噴き出し口がある */
  fill(shade(Y(.66), Y(1.06), wine ? ['#4a1824', '#1c070d'] : ['#15171c', '#08090c']), () => { ctx.roundRect(X(-.34), Y(.68), s * .68, s * .38, [s * .1, s * .1, s * .04, s * .04]); });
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
  const tilt = (guest % 3 - 1) * s * .03, x = cx + tilt, r = s * (guest % 2 ? .22 : .2), top = y - s * .09, black = '#050507';
  for (const k of [-1, 1]) fill(black, () => ctx.ellipse(x + k * r * .98, top + r * .25, r * .17, r * .27, 0, 0, 7));
  fill(black, () => ctx.roundRect(x - r * .4, top + r * .5, r * .8, r * 1.1, r * .2));
  if (guest % 4 === 0) fill(black, () => ctx.arc(x, top - r * 1.05, r * .45, 0, 7));
  fill(black, () => ctx.ellipse(x, top, r, r * 1.08, tilt / s, 0, 7));
  if (guest % 4 === 2) fill(black, () => ctx.roundRect(x - r * 1.15, top - r * .1, r * 2.3, r * 1.7, r * .7));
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
/* 画角の表示: スクリーンの幅を示す細い線の中央に、その形の小さな図と数字を置く */
function aspectTag(W, x, y, w, ratio) {
  const text = ratio.toFixed(2) + ' : 1', high = 20, mid = y - 16, iconH = 9, iconW = iconH * ratio;
  ctx.save();
  ctx.font = '600 12px system-ui'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  const wide = iconW + ctx.measureText(text).width + 27, left = W / 2 - wide / 2;
  ctx.lineWidth = 1;
  for (const [from, to] of [[x, left - 7], [x + w, left + wide + 7]]) {
    const g = ctx.createLinearGradient(from, 0, to, 0);
    g.addColorStop(0, 'rgba(214,224,240,.55)'); g.addColorStop(1, 'rgba(214,224,240,.12)');
    ctx.strokeStyle = g; ctx.beginPath(); ctx.moveTo(from, mid); ctx.lineTo(to, mid); ctx.stroke();
    ctx.strokeStyle = 'rgba(214,224,240,.55)'; ctx.beginPath(); ctx.moveTo(from, mid - 4); ctx.lineTo(from, mid + 4); ctx.stroke();
  }
  ctx.beginPath(); ctx.roundRect(left, mid - high / 2, wide, high, high / 2);
  ctx.fillStyle = 'rgba(10,12,18,.88)'; ctx.fill(); ctx.strokeStyle = 'rgba(214,224,240,.28)'; ctx.stroke();
  ctx.strokeStyle = '#8fd0ff'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.roundRect(left + 10, mid - iconH / 2, iconW, iconH, 1.5); ctx.stroke();
  ctx.fillStyle = '#eef3fb'; ctx.fillText(text, left + 17 + iconW, mid + .5);
  ctx.restore();
}
/* 画質の違い(明るさ・コントラスト)はスクリーンの映像だけに重ねる。座席や壁の色は方式で変えない */
function tone(fmt, src, crop, x, y, w, h) {
  ctx.save();
  if (fmt.look === 'dim') { ctx.fillStyle = 'rgba(70,74,84,.16)'; ctx.fillRect(x, y, w, h); }
  else if (fmt.look) {
    ctx.globalCompositeOperation = fmt.look === 'deep' ? 'soft-light' : 'screen'; ctx.globalAlpha = fmt.look === 'deep' ? .75 : .2;
    ctx.drawImage(src, ...cut(src, crop), x, y, w, h);
  }
  ctx.restore();
}
/* 黒い縁と細い枠で、壁からスクリーンを区切る */
function frameScreen(x, y, w, h) {
  ctx.strokeStyle = '#05070b'; ctx.lineWidth = 4; ctx.strokeRect(x - 2, y - 2, w + 4, h + 4);
  ctx.strokeStyle = '#9aa3b0'; ctx.lineWidth = 1; ctx.strokeRect(x - 4.5, y - 4.5, w + 9, h + 9);
}
/* 引きの視点: 壁と床、スクリーン、2列の座席 */
let painted = '';
function room(src, W, H, fmt) {
  const fit = wideFit(fmt), snap = n => Math.round(n * canvas.width / W) * W / canvas.width, /* 画素の境目に合わせ、にじませない */
    sw = snap(W * fit.sw), sh = snap(sw / fmt.ratio), x = snap((W - sw) / 2), y = snap(W * fit.top + Math.max(0, H - W * wideHeight(fmt)) / 2), floor = y + sh; /* 余った高さは上下に分ける */
  /* 壁も座席も動かない方式では、2コマ目からスクリーンの中だけを描き直す */
  const key = [canvas.width, canvas.height, v, blow, !!src, !!(src && src.view), shown].join(), only = key === painted;
  painted = fmt.sides || fmt.pens || is4D() ? '' : key;
  if (only) { ctx.save(); ctx.beginPath(); ctx.rect(x, y, sw, sh); ctx.clip(); }
  else { ctx.clearRect(0, 0, W, H); wall(W, H, floor + W * .012); }
  if (src) {
    const crop = frontCrop(fmt, fmt.ratio), band = sw / 2.39, edge = y + (sh - band) / 2;
    if (fmt.blow && blow) {
      /* 本来の画角の上下を切り落とした絵だけが映り、残りは黒 */
      const strip = crop[2] / 2.39, part = [crop[0], crop[1] + (crop[3] - strip) / 2, crop[2], strip];
      shape([[x, y], [x + sw, y], [x + sw, y + sh], [x, y + sh]], '#000');
      ctx.drawImage(src, ...cut(src, part), x, edge, sw, band);
      tone(fmt, src, part, x, edge, sw, band);
    } else {
      ctx.drawImage(src, ...cut(src, crop), x, y, sw, sh);
      tone(fmt, src, crop, x, y, sw, sh);
    }
    if (fmt.sides) { wing(src, -1, W, x, y, sh, sh * WALL); wing(src, 1, W, x, y, sh, sh * WALL); }
  } else shape([[x, y], [x + sw, y], [x + sw, y + sh], [x, y + sh]], '#12466e');
  if (fmt.live) liveStage(x, y, sw, sh);
  if (fmt.grain) filmGrain(x, y, sw, sh);
  if (fmt.sides) frameWrap(W, x, y, sw, sh, sh * WALL); else if (!only) frameScreen(x, y, sw, sh);
  if (!only) aspectTag(W, x, y, sw, fmt.ratio);
  /* ScreenXは映像に囲まれるので、客席をスクリーンのすぐ前まで寄せる */
  const ground = floor - W * (fmt.sides ? .012 : 0);
  stage.dataset.floor = (ground / H).toFixed(3); /* 4D演出は客席の高さに合わせる */
  /* 列ごとの位置(高さはHに、座席の大きさはWに対する割合)。演出を全部の列に出す */
  stage.dataset.rows = rowsOf(fmt.seat).map(r => ((ground + W * r.y) / H).toFixed(3) + ':' + r.s.toFixed(3)).join();
  ctx.save();
  if (fmt.sides) {
    /* 床と階段は左右の壁の下端より手前だけ。壁の映像にかぶせない */
    const low = y + sh / 2 + sh * WALL / 2;
    ctx.beginPath(); ctx.moveTo(0, low + 4); ctx.lineTo(x, floor + 4); ctx.lineTo(x + sw, floor + 4); ctx.lineTo(W, low + 4); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.clip();
  }
  if (is4D()) seats(W, H, ground, true, fmt.seat); else stillSeats(W, H, ground, fmt.seat, fmt.sides ? fit.sw : 1.1, fmt.premium || 0);
  ctx.restore();
  if (fmt.pens) penLights(W, ground, fmt.seat);
  if (only) ctx.restore();
}
/* ライブビューイング: スクリーンはステージ。暗い舞台に動くスポットライトと「LIVE」の印 */
function liveStage(x, y, w, h) {
  const t = clock / 1000;
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#0b0d17'); g.addColorStop(1, '#1b1630'); ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  ctx.globalCompositeOperation = 'screen';
  [['rgba(255,120,170,.5)', 0], ['rgba(120,190,255,.5)', 2.1], ['rgba(255,220,120,.45)', 4.2]].forEach(([c, ph], i) => {
    const sx = x + w * (.2 + .3 * i), tx = x + w * (.5 + .28 * Math.sin(t * .9 + ph));
    const b = ctx.createLinearGradient(0, y, 0, y + h); b.addColorStop(0, c); b.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = b; ctx.beginPath(); ctx.moveTo(sx - w * .015, y); ctx.lineTo(sx + w * .015, y); ctx.lineTo(tx + w * .09, y + h); ctx.lineTo(tx - w * .09, y + h); ctx.fill();
  });
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fillRect(x, y + h * .78, w, h * .22);
  ctx.beginPath(); ctx.roundRect(x + w * .035, y + h * .07, Math.max(34, w * .12), Math.max(15, h * .12), 4); ctx.fillStyle = '#e53950'; ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = '700 ' + Math.max(9, h * .075) + 'px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('LIVE', x + w * .035 + Math.max(34, w * .12) / 2, y + h * .07 + Math.max(15, h * .12) / 2 + .5);
  ctx.restore();
}
function filmGrain(x, y, w, h) {
  /* フィルム上映: 他の画面よりほんの少し温かい色味にするだけ */
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.fillStyle = 'rgba(255,200,130,.025)'; ctx.fillRect(x, y, w, h);
  ctx.restore();
}
/* 応援上映: 客席のあちこちで色とりどりのペンライトが揺れる */
function penLights(W, ground, size) {
  const t = clock / 1000, cols = ['#ff4d6d', '#4dd2ff', '#ffd23f', '#7dff6a', '#c77dff'], rows = rowsOf(size);
  rows.forEach((row, ri) => {
    const n = 7 + ri * 2, yy = ground + W * (row.y - row.s * .2);
    for (let i = 0; i < n; i++) {
      const bx = W * (.1 + .8 * (i + .5 * (ri % 2)) / n), sway = Math.sin(t * 3 + i * 1.7 + ri) * W * .012 * (still.matches ? 0 : 1);
      const px = bx + sway, c = cols[(i + ri) % cols.length];
      glow(px, yy - row.s * 1.1, W * .028, c, 'rgba(0,0,0,0)');
      ctx.strokeStyle = c; ctx.lineWidth = Math.max(1.5, W * .006); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(px - sway * .6, yy); ctx.lineTo(px, yy - row.s * 1.1); ctx.stroke();
    }
  });
}
/* 自分は前から3列目。前の2列は端から端まで観客が並び、列は画面の外まで続く。
 * 段床は奥(スクリーン側)が低く、段の縁と左右の通路に足元灯を置く */
/* プレミアシートは席の数と並びを変えず、革の色だけ変える(一部の席だけ) */
let wine = false;
function seats(W, H, floor, moving, size, span = 1, premium = 0) {
  wine = false;
  const rows = rowsOf(size), aisles = [.13, .87];
  rows.forEach((row, i) => {
    const top = floor + W * (row.y + row.s * 1.12);
    shape([[0, top], [W, top], [W, H], [0, H]], shade(top, top + W * .12, [['#202530', '#232832', '#2b303b', '#333946'].slice(-rows.length)[i], '#181b23']));
    ctx.fillStyle = ['#2a303c', '#323845', '#414857', '#515969'].slice(-rows.length)[i]; ctx.fillRect(0, top, W, Math.max(2, W * .007));
    for (const k of aisles) {
      glow(W * k, top + W * .004, W * .018, 'rgba(255,196,90,.85)', 'rgba(255,196,90,0)');
      block(W * k - W * .004, top, W * .008, W * .006, W * .002, '#ffd88a');
    }
  });
  /* 観客の有無と髪型は席の番号で決める(0は空席) */
  const guest = n => ((n * 7 + 3) % 10 < 7 ? 1 + (n * 5) % 7 : 0);
  rows.forEach((row, r) => {
    const s = W * row.s, y = floor + W * row.y, pitch = s * 1.04;
    if (moving) {
      const wide = pitch * 4 + s * .3, units = Math.ceil(W / 2 / wide);
      for (let u = -units; u <= units; u++) unit(W / 2 + u * wide, y, s, true, [0, 1, 2, 3].map(i => guest(r * 60 + (u + 6) * 4 + i)));
      return;
    }
    const half = Math.ceil(W / 2 / pitch);
    for (let i = -half; i <= half; i++) {
      const cx = W / 2 + (i + (r ? .5 : 0)) * pitch;
      if (aisles.some(k => Math.abs(cx - W * k) < pitch * .5) || /* ScreenXは手前の列だけ左右に1席ずつ広げる */
          Math.abs(cx - W / 2) > W * span / 2 - pitch * .5 + (span < 1 && r === rows.length - 1 ? pitch : 0)) continue;
      /* プレミアシートは手前の1列の、通路にはさまれた内側だけ(下で左右対称にまとめて描く)。通路の外側は通常席 */
      if (premium && r === rows.length - 1 && cx > W * aisles[0] && cx < W * aisles[1]) continue;
      chair(cx, y, s, false, guest(r * 60 + i + half));
    }
    if (premium && r === rows.length - 1) {
      /* 通路の内側いっぱいに、同じ大きさの大きな席をn席。左右対称で、席のあいだと通路ぎわに仕切りを置く */
      const L = W * aisles[0] + pitch * .5, R = W * aisles[1] - pitch * .5, n = Math.max(2, Math.round((R - L) / (s * 2.1))), slot = (R - L) / n, big = Math.min(1.45, slot / (s * 1.6));
      for (let j = 0; j < n; j++) { wine = true; chair(L + slot * (j + .5), y - s * .06, s * big, false, guest(r * 60 + j * 3 + 1)); wine = false; }
      for (let j = 0; j <= n; j++) {
        const px = L + slot * j;
        fill(shade(y, y + s * 1.3, ['#5a4a60', '#1c1522']), () => ctx.roundRect(px - s * .1, y - s * .1, s * .2, s * 1.3, s * .06));
        line('rgba(255,225,235,.35)', Math.max(1, s * .02), () => { ctx.moveTo(px, y - s * .06); ctx.lineTo(px, y + s * 1.1); });
      }
    }
  });
}
/* 動かない客席は一度だけ描いて使い回す(映像を毎回描き直すぶん、ここは軽くする) */
function stillSeats(W, H, floor, size, span, premium = 0) {
  const dpr = canvas.width / W, key = [canvas.width, canvas.height, Math.round(floor), size, span, premium].join();
  if (!stands || stands.key !== key) {
    const layer = document.createElement('canvas'); layer.width = canvas.width; layer.height = canvas.height;
    ctx = layer.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    seats(W, H, floor, false, size, span, premium);
    ctx = screenCtx; stands = { key, layer };
  }
  ctx.drawImage(stands.layer, 0, 0, W, H);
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
    const depth = 34 - zr * cp - yc * sp, f = Math.min(W * 1.02, H * 1.45) * 1.18 / depth;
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
  /* 鳴っている面: 壁は黄色、天井は水色。その面のスピーカーが大きく鳴るほど濃くする */
  const loudest = on => Math.max(0, ...fmt.sp.map((x, i) => (on(x) ? levels[i] : 0))), wall = x => x[1] <= 8;
  const face = (pts, tint, level, k = 1) => path(pts, 'rgba(' + tint + ',' + ((.05 + .34 * level * level) * k).toFixed(2) + ')', 'rgba(' + tint + ',' + ((.2 + .6 * level) * k).toFixed(2) + ')', 1.2);
  face([[-X, 0, -8], [-X, T, -8], [-X, T, 8], [-X, 0, 8]], '255,205,90', loudest(x => wall(x) && x[0] < -5));
  face([[X, 0, -8], [X, T, -8], [X, T, 8], [X, 0, 8]], '255,205,90', loudest(x => wall(x) && x[0] > 5));
  face([[-X, 0, -8], [X, 0, -8], [X, T, -8], [-X, T, -8]], '255,205,90', loudest(x => wall(x) && x[2] < -7), .7);
  face([[-X, 0, 8], [X, 0, 8], [X, T, 8], [-X, T, 8]], '255,205,90', loudest(x => wall(x) && x[2] > 6), .5);
  if (ceil) face([[-X, T, -8], [X, T, -8], [X, T, 8], [-X, T, 8]], '111,240,255', loudest(x => !wall(x)));
  const half = fmt.ratio < 2 ? 5.4 : 5.8, tall = Math.min(8, half * 2 / fmt.ratio), low = 1;
  path([[-half, low, -8], [half, low, -8], [half, low + tall, -8], [-half, low + tall, -8]], '#2f6f9e', '#cfe6ff', 1.5);
  for (let z = -2; z <= 5; z += 1.7) for (let x = -4; x <= 4; x += 1.6) path([[x - .5, .35, z], [x + .5, .35, z], [x + .5, .35, z + .7], [x - .5, .35, z + .7]], '#0b0c10', '#4a5261');
  /* 数秒ごとに大きな音が鳴り、床に衝撃の輪が広がって各スピーカーから光が弾ける */
  const beat = (clock / 1000 % 2.8) / 2.8, hit = playing && beat < .42 ? (1 - beat / .42) * fmt.power : 0;
  if (hit) {
    for (let ring = 0; ring < 3; ring++) {
      const grow = beat / .42 - ring * .17;
      if (grow <= 0) continue;
      const pts = Array.from({ length: 28 }, (_, i) => { const a = i / 28 * Math.PI * 2; return [Math.max(-X, Math.min(X, Math.cos(a) * 12 * grow)), .1, Math.max(-8, Math.min(8, -8 + Math.abs(Math.sin(a)) * 16 * grow))]; });
      path([...pts, pts[0]], null, 'rgba(255,190,90,' + (hit * (1 - grow * .7)).toFixed(2) + ')', 1 + 4 * hit);
    }
    const p = at([0, low + tall / 2, -8]), g = c.createRadialGradient(p[0], p[1], 0, p[0], p[1], W * .5 * (.4 + beat * 2));
    g.addColorStop(0, 'rgba(255,245,215,' + (hit * .7).toFixed(2) + ')'); g.addColorStop(1, 'rgba(255,170,60,0)');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  }
  const items = fmt.sp.map((s, i) => {
    const p = at(s);
    return { d: p[2], f: () => {
      const r = Math.max(3, p[3] * .3) * (.6 + levels[i] * .85), on = Math.min(1, levels[i] * (1 + hit * .5)), top = s[1] > 8;
      if (s[2] > -7) path([[s[0], 0, s[2]], s], null, top ? 'rgba(111,240,255,.4)' : 'rgba(174,185,200,.3)');
      if (levels[i] > .5 && playing) {
        /* 鳴っているスピーカーと音の位置を線で結ぶ */
        path([s, flight(fmt, clock / 1000)], null, (top ? 'rgba(111,240,255,' : 'rgba(255,205,90,') + on.toFixed(2) + ')', 2);
        const q = (clock / 800 + i * .17) % 1;
        c.strokeStyle = (top ? 'rgba(160,245,255,' : 'rgba(255,220,140,') + ((1 - q) * on).toFixed(2) + ')'; c.lineWidth = 1.5; c.beginPath(); c.arc(p[0], p[1], r * (1.4 + q * 2.6), 0, 7); c.stroke();
      }
      if (on > .1) { const g = c.createRadialGradient(p[0], p[1], 0, p[0], p[1], r * (1.4 + on * 2)); const tint = top ? 'rgba(111,240,255,' : 'rgba(255,205,90,'; g.addColorStop(0, tint + Math.min(1, on + .3).toFixed(2) + ')'); g.addColorStop(1, tint + '0)'); c.fillStyle = g; c.beginPath(); c.arc(p[0], p[1], r * (1.4 + on * 2), 0, 7); c.fill(); }
      /* 全部のスピーカーから光が弾け、音の位置に近いものほど強い */
      if (hit > .15 && levels[i] > .25) burst(p[0], p[1], r * (2.6 + beat * 10), hit * levels[i], top, i);
      c.fillStyle = top ? (on > .25 ? '#e6fdff' : '#6fd3e0') : on > .25 ? '#ffe2a0' : '#8b95a6';
      c.beginPath(); c.roundRect(p[0] - r * .75, p[1] - r, r * 1.5, r * 2, r * .35); c.fill();
      c.fillStyle = '#1b1e26'; c.beginPath(); c.arc(p[0], p[1] + r * .25, r * .42, 0, 7); c.fill();
    } };
  });
  items.sort((a, b) => b.d - a.d).forEach(it => it.f());
  if (ceil) { const p = at([-X, T, -8]); c.fillStyle = '#8ff3ff'; c.textAlign = 'left'; c.fillText('天井', Math.max(4, p[0] - 4), p[1] - 6); }
  { const p = at([-X, 0, 8]); c.fillStyle = '#ffd98a'; c.textAlign = 'left'; c.fillText('壁', Math.max(4, p[0] - 14), p[1] - 2); }
  if (playing) comet(fmt, at, path);
  /* あなたの席はスピーカー(黄・水色)と違う落ち着いた赤みの色で、いちばん上に描く */
  const me = at(EAR);
  c.fillStyle = '#e8877a'; c.strokeStyle = '#1a0f10'; c.lineWidth = 3;
  c.beginPath(); c.arc(me[0], me[1], 3.5, 0, 7); c.stroke(); c.fill();
  c.font = '700 9.5px system-ui'; c.textAlign = 'center'; c.lineJoin = 'round'; c.lineWidth = 3;
  c.strokeText('あなたの席', me[0], me[1] + 13); c.fillText('あなたの席', me[0], me[1] + 13);
}

/* 弾ける光: 放射状の筋と火花 */
function burst(x, y, size, power, top, seed) {
  const c = sctx, tint = top ? 'rgba(160,248,255,' : 'rgba(255,214,120,';
  c.save(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
  const core = c.createRadialGradient(x, y, 0, x, y, size * .7);
  core.addColorStop(0, 'rgba(255,255,255,' + power.toFixed(2) + ')'); core.addColorStop(1, tint + '0)');
  c.fillStyle = core; c.beginPath(); c.arc(x, y, size * .7, 0, 7); c.fill();
  for (let k = 0; k < 7; k++) {
    const a = k * .898 + seed * 1.7, out = size * (.75 + ((k * 3 + seed) % 5) * .14);
    c.strokeStyle = tint + (power * .9).toFixed(2) + ')'; c.lineWidth = 1 + power * 2.6;
    c.beginPath(); c.moveTo(x + Math.cos(a) * out * .45, y + Math.sin(a) * out * .45); c.lineTo(x + Math.cos(a) * out, y + Math.sin(a) * out); c.stroke();
    c.fillStyle = 'rgba(255,255,255,' + power.toFixed(2) + ')'; c.beginPath(); c.arc(x + Math.cos(a + .4) * out * 1.3, y + Math.sin(a + .4) * out * 1.3, .5 + power * 1.3, 0, 7); c.fill();
  }
  c.restore();
}
/* 動く音は尾を引く光の玉で表し、床への点線と影で高さが分かるようにする */
function comet(fmt, at, path) {
  const c = sctx, now = clock / 1000, here = flight(fmt, now), p = at(here);
  path([[here[0], 0, here[2]], here], null, 'rgba(255,255,255,.55)', 1);
  const foot = at([here[0], 0, here[2]]);
  c.fillStyle = 'rgba(255,255,255,.3)'; c.beginPath(); c.ellipse(foot[0], foot[1], 9, 4, 0, 0, 7); c.fill();
  for (let i = 14; i >= 0; i--) {
    const q = at(flight(fmt, now - i * .07));
    c.fillStyle = 'rgba(255,255,255,' + (i ? (.5 * (1 - i / 15)).toFixed(2) : '1') + ')';
    if (!i) { c.save(); c.fillStyle = 'rgba(8,10,16,.75)'; c.beginPath(); c.arc(q[0], q[1], 13, 0, 7); c.fill(); c.shadowColor = '#fff'; c.shadowBlur = 14; c.fillStyle = '#fff'; }
    c.beginPath(); c.arc(q[0], q[1], i ? 5.5 * (1 - i / 18) : 7.5, 0, 7); c.fill();
    if (!i) c.restore();
  }
  c.strokeStyle = overheadOf(fmt) && here[1] > 5 ? '#6ff0ff' : '#ffd45c'; c.lineWidth = 2; c.beginPath(); c.arc(p[0], p[1], 12, 0, 7); c.stroke();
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
  const rect = box.getBoundingClientRect(), dpr = Math.min(dprCap, window.devicePixelRatio || 1); /* 基本は3倍で細かく。1コマが重い端末だけ下で2倍に落とす */
  if (!rect.width || !rect.height) return;
  if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) { canvas.width = Math.round(rect.width * dpr); canvas.height = Math.round(rect.height * dpr); }
  const W = rect.width, H = rect.height; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingQuality = 'high';
  loadImage();
  let src = null;
  if (image.naturalWidth) {
    sizeFilm(fmt, Math.round(W * wideFit(fmt).sw * dpr)); src = scene(clock / 1000); if (fmt.soft) src = softened(src);
  }
  room(src, W, H, fmt);
  const playing = !still.matches;
  const levels = playing ? ensemble(fmt, clock / 1000) : fmt.sp.map(() => 0);
  const lit = levels.filter(l => l > .25).length;
  drawSpeakers(fmt, levels, playing);
  box.dataset.speakers = String(fmt.sp.length); box.dataset.lit = String(lit);
  const note = overheadOf(fmt) ? '壁と天井から鳴る' : '壁から鳴る';
  if (nowLabel.textContent !== note) nowLabel.textContent = note;
  nowLabel.dataset.ceiling = overheadOf(fmt) ? '1' : '';
  /* 水色の凡例は天井のある方式だけ */
  room3d.querySelector('.keyTop').hidden = !overheadOf(fmt);
}
/* 実際に画面が進んだ間隔で重さを測り、重いときは3倍の画面を2倍で描く。コマを間引くと動きがかくつくので、間引かない。
 * 命令を出す時間だけでは、そのあとの塗りの重さが分からない。下げるのは3倍の画面だけで、2倍は下回らない */
const SLOW = 24, WINDOW = 40;
let dprCap = 3, last = 0, gaps = [], settle = 30, before = 0;
function pace(gap) {
  if (gap > 250) { gaps = []; return; } /* 別のタブから戻ったときなど */
  if (settle > 0) { settle--; return; } /* 画像の読み込みや切り替えの直後は数えない */
  gaps.push(gap);
  if (gaps.length < WINDOW) return;
  const middle = gaps.sort((a, b) => a - b)[WINDOW >> 1]; gaps = [];
  if (before) { if (middle > before * .85) dprCap = 3; before = 0; settle = Infinity; } /* 下げても速くならないなら、細かさを戻す */
  else if (middle > SLOW && (window.devicePixelRatio || 1) > 2) { before = middle; dprCap = 2; settle = 15; }
}
function tick(now) {
  frame = 0;
  /* 120Hzなどの画面でも、描くのは毎秒60〜70回まで */
  if (last && now - last < 9) { frame = requestAnimationFrame(tick); return; }
  if (last) pace(now - last);
  last = now; clock = now;
  const target = viewRatio(v);
  if (!shown) shown = target; /* 0から近づけると、最初の数十コマが横幅の5倍の高さになり、PCでは固まる */
  const moving = !still.matches && Math.abs(target - shown) >= .005;
  shown = moving ? lerp(shown, target, .18) : target;
  draw();
  if (visible && !frame && (!still.matches || moving)) frame = requestAnimationFrame(tick); else last = 0;
}
const wakeDraw = () => { if (!frame) frame = requestAnimationFrame(tick); };

/* ---------- 操作 ---------- */
stage.addEventListener('fxmotion', e => { motion = e.detail; wakeDraw(); });
new MutationObserver(() => { const next = Number(stage.dataset.v); if (next !== v) { v = next; motion = { roll: 0, bob: 0 }; setBlow(false); } wakeDraw(); }).observe(stage, { attributes: true, attributeFilter: ['data-v'] });
new MutationObserver(() => { imageAsked = false; loadImage(); wakeDraw(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
if ('IntersectionObserver' in window) new IntersectionObserver(e => { visible = e[e.length - 1].isIntersecting; if (visible) wakeDraw(); }).observe(stage);
if ('ResizeObserver' in window) new ResizeObserver(wakeDraw).observe(box);
setBlow(false);
if ((new URLSearchParams(location.search).get('tab') || location.hash.slice(1)) === 'imax-upscale') addEventListener('load', () => window.showUpscale());
addEventListener('hashchange', () => { if (location.hash === '#imax-upscale') window.showUpscale(); });
wakeDraw();
})();
