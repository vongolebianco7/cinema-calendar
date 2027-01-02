/* Every recorded film on one image: the posters fill a wall whose columns grow with the number of films. */
(root => {
  'use strict';
  const WIDTH = 2400, MARGIN = 80, HEAD = 250, FOOT = 130, WIDEST = 620;
  /* A tidy 4:5 image while the posters stay readable; after that the image grows taller, up to what iPhone can draw (16.7 million pixels). */
  const READABLE = 180, TIDY = 3000, TALLEST = 6900;
  function layout(count) {
    const at = columns => {
      const gap = columns > 10 ? 12 : 20, w = Math.min(WIDEST, (WIDTH - 2 * MARGIN - (columns - 1) * gap) / columns), h = w * 1.5;
      const rows = Math.ceil(count / columns);
      return { columns, rows, gap, w, h, width: WIDTH, height: Math.ceil(HEAD + rows * (h + gap) - gap + FOOT) };
    };
    let columns = Math.max(1, Math.min(count, 3));
    while (columns < 120 && at(columns).height > (at(columns).w >= READABLE ? TIDY : TALLEST)) columns++;
    /* Slightly narrower posters are fine when they fill the last row better. */
    const full = c => (count % c || c) / c;
    if (count > 3) for (const c of [1, 2, 3].map(more => columns + more)) if (c <= count && c <= columns * 1.35 && full(c) > full(columns) + 0.15) columns = c;
    const plan = at(columns);
    /* A last row that is not full sits in the middle. */
    plan.cell = index => {
      const row = Math.floor(index / plan.columns), inRow = row === plan.rows - 1 ? count - row * plan.columns : plan.columns;
      const left = (WIDTH - inRow * plan.w - (inRow - 1) * plan.gap) / 2;
      return { x: left + (index % plan.columns) * (plan.w + plan.gap), y: HEAD + row * (plan.h + plan.gap) };
    };
    return plan;
  }
  const posterSize = (url, width) => String(url || '').replace(/(image\.tmdb\.org\/t\/p\/)(w\d+|original)\//, `$1${width <= 185 ? 'w185' : width <= 342 ? 'w342' : 'w500'}/`);
  if (typeof module === 'object' && module.exports) module.exports = { layout, posterSize };
  if (typeof document === 'undefined') return;

  const $ = id => document.getElementById(id);
  const records = root.CinelvaLibraryRecords;
  const canvas = $('art'), ctx = canvas.getContext('2d');
  const appleMobile = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  let renderToken = 0, ready = null, imageUrl = '';
  const note = text => { $('status').textContent = text; };
  const watched = () => records.all().filter(item => item.watched !== false);
  const yearOf = item => (/^\d{4}/.exec(item.watchedAt || '') || [''])[0];
  function selected() {
    const period = $('period').value, day = item => String(item.watchedAt || '');
    const newest = (a, b) => day(b).localeCompare(day(a)) || String(a.title).localeCompare(String(b.title), 'ja');
    return watched().filter(item => period === 'all' || yearOf(item) === period)
      .sort($('imageSort').value === 'rating' ? (a, b) => (b.rating ?? -1) - (a.rating ?? -1) || newest(a, b) : newest);
  }
  function loadImage(url) {
    return new Promise(resolve => {
      if (!url) return resolve(null);
      const image = new Image(), timer = setTimeout(() => { image.onload = image.onerror = null; image.src = ''; resolve(null); }, 12000);
      const finish = value => { clearTimeout(timer); resolve(value); };
      image.crossOrigin = 'anonymous'; image.onload = () => finish(image); image.onerror = () => finish(null); image.src = url;
    });
  }
  async function posterImage(movie, width) {
    const identity = root.CinelvaMovieIdentity, first = posterSize(identity?.posterFor?.(movie) || movie.poster, width);
    const image = await loadImage(first) || (first && await loadImage(first + '?retry=1'));
    if (image) return image;
    const found = await identity?.fetchOne?.(movie).catch(() => null), other = posterSize(found?.poster, width);
    return other && other !== first ? loadImage(other) : null;
  }
  function titleCard(movie, x, y, w, h) {
    const size = Math.max(14, Math.min(44, w / 8)), lines = [''];
    ctx.fillStyle = '#23262b'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#f2f2f2'; ctx.font = `600 ${size}px system-ui, sans-serif`; ctx.textAlign = 'center';
    for (const char of String(movie.title || '作品名未登録')) {
      if (lines.at(-1) && ctx.measureText(lines.at(-1) + char).width > w * 0.84) lines.push('');
      lines[lines.length - 1] += char;
    }
    const shown = lines.slice(0, Math.floor(h * 0.8 / (size * 1.35)));
    shown.forEach((line, i) => ctx.fillText(line, x + w / 2, y + h / 2 + (i - (shown.length - 1) / 2) * size * 1.35 + size * 0.35));
    ctx.textAlign = 'left';
  }
  function drawPoster(image, x, y, w, h) {
    const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight), sw = w / scale, sh = h / scale;
    ctx.drawImage(image, (image.naturalWidth - sw) / 2, (image.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
  }
  function drawFrame(count, plan) {
    const period = $('period').value;
    canvas.width = plan.width; canvas.height = plan.height;
    ctx.fillStyle = '#0c0d10'; ctx.fillRect(0, 0, plan.width, plan.height);
    ctx.imageSmoothingQuality = 'high'; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    ctx.fillStyle = '#f5f2ed'; ctx.font = '600 84px system-ui, sans-serif'; ctx.fillText(period === 'all' ? '鑑賞記録' : `${period}年の鑑賞記録`, MARGIN, 160);
    ctx.textAlign = 'right'; ctx.fillStyle = '#d9bd7f'; ctx.font = '600 84px system-ui, sans-serif'; ctx.fillText(`${count}本`, plan.width - MARGIN, 160);
    ctx.textAlign = 'left'; ctx.font = '40px Georgia, serif'; ctx.fillText('Cinelva', MARGIN, plan.height - 50);
    ctx.textAlign = 'right'; ctx.fillStyle = '#9a9ca3'; ctx.font = '28px system-ui, sans-serif'; ctx.fillText('cinelva.app · Posters: TMDB', plan.width - MARGIN, plan.height - 50);
    ctx.textAlign = 'left';
  }
  function setReady(blob) {
    ready = blob; $('save').disabled = $('share').disabled = !blob;
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    imageUrl = blob ? URL.createObjectURL(blob) : '';
    if (blob) { $('download').href = $('savePreview').src = imageUrl; $('download').download = fileName(); }
  }
  const fileName = () => `cinelva-records-${$('period').value}.jpg`;
  /* X takes photos up to 5 MB, so a very large wall is compressed a little more. */
  async function encode() {
    let blob = null;
    for (const quality of [0.9, 0.8, 0.7]) {
      blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
      if (!blob || blob.size < 5e6) break;
    }
    return blob;
  }
  async function render() {
    const token = ++renderToken; setReady(null);
    const list = selected(), plan = layout(list.length);
    $('summary').textContent = list.length ? `${list.length}本` : '鑑賞記録がありません';
    canvas.hidden = !list.length;
    if (!list.length) { note('作品を記録すると、ここで1枚の画像にできます。'); return; }
    drawFrame(list.length, plan);
    let next = 0, done = 0, missing = 0;
    const work = async () => {
      while (next < list.length) {
        const index = next++, movie = list[index], image = await posterImage(movie, plan.w);
        if (token !== renderToken) return;
        const { x, y } = plan.cell(index);
        if (image) drawPoster(image, x, y, plan.w, plan.h); else { missing++; titleCard(movie, x, y, plan.w, plan.h); }
        note(`ポスターを並べています… ${++done} / ${list.length}`);
      }
    };
    await Promise.all(Array.from({ length: 8 }, work));
    if (token !== renderToken) return;
    const blob = await encode();
    if (token !== renderToken) return;
    if (!blob) { note('画像を作成できませんでした。ページを開き直してお試しください。'); return; }
    setReady(blob);
    note(missing ? `全${list.length}本を載せました。ポスターがない${missing}本は題名を表示しています。` : `全${list.length}本を載せました。`);
  }
  /* The file is ready before the tap: iPhone opens the share sheet only right after one. */
  async function shareFile() {
    const file = new File([ready], fileName(), { type: 'image/jpeg' });
    if (!navigator.canShare?.({ files: [file] })) return false;
    try { await navigator.share({ files: [file] }); } catch (error) { if (error.name !== 'AbortError') return false; }
    return true;
  }
  $('save').onclick = async () => {
    if (!ready) return;
    if (appleMobile) { if (!await shareFile()) $('saveDialog').showModal(); return; }
    const link = document.createElement('a'); link.href = imageUrl; link.download = fileName(); link.click();
    note('画像を保存しました。「フォト」や「Files」アプリのダウンロードで見られます。');
  };
  $('share').onclick = async () => { if (ready && !await shareFile()) $('saveDialog').showModal(); };
  $('closeDialog').onclick = () => $('saveDialog').close();
  $('period').onchange = $('imageSort').onchange = render;
  try {
    for (const year of [...new Set(watched().map(yearOf).filter(Boolean))].sort().reverse()) {
      const option = document.createElement('option'); option.value = year; option.textContent = `${year}年`; $('period').append(option);
    }
    render();
  } catch (error) { note(`鑑賞記録を利用できません：${error.message}`); }
})(globalThis);
