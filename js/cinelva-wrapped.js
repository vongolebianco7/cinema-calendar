/* My Cinelva "年間まとめ": a one-year summary of the viewer's own records, saved as an image.
   Everything is computed in the browser from records already stored on this device. Nothing is sent. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CinelvaWrapped = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const MIN_RATED_FOR_WORST = 3;

  const yearOf = row => (typeof row.watchedAt === 'string' && /^\d{4}/.test(row.watchedAt) ? row.watchedAt.slice(0, 4) : '');
  const rating = row => (typeof row.rating === 'number' && Number.isFinite(row.rating) && row.rating > 0 ? row.rating : 0);
  const text = value => (typeof value === 'string' ? value.trim() : '');

  // Most frequent name; ties go to the better average rating, then to the name, so the result is stable.
  function top(rows, namesOf, minCount) {
    const map = new Map();
    for (const row of rows) {
      for (const name of new Set(namesOf(row).map(text).filter(Boolean))) {
        const entry = map.get(name) || { name, count: 0, sum: 0, rated: 0 };
        entry.count += 1;
        if (rating(row)) { entry.sum += rating(row); entry.rated += 1; }
        map.set(name, entry);
      }
    }
    const list = [...map.values()].sort((a, b) =>
      b.count - a.count || (b.rated ? b.sum / b.rated : 0) - (a.rated ? a.sum / a.rated : 0) || a.name.localeCompare(b.name, 'ja'));
    return list[0] && list[0].count >= minCount ? { name: list[0].name, count: list[0].count } : null;
  }

  function years(rows) {
    return [...new Set(rows.map(yearOf).filter(Boolean))].sort((a, b) => b.localeCompare(a));
  }

  function build(allRows, year, options) {
    const genresOf = (options && options.genresOf) || (row => (Array.isArray(row.genres) ? row.genres.filter(g => typeof g === 'string') : []));
    const rows = allRows.filter(row => row && row.watched !== false && yearOf(row) === String(year));
    const withRuntime = rows.filter(row => Number(row.runtime) > 0);
    const minutes = withRuntime.reduce((sum, row) => sum + Number(row.runtime), 0);
    const rated = rows.filter(row => rating(row));
    const byRating = [...rated].sort((a, b) => rating(b) - rating(a) || String(b.watchedAt).localeCompare(String(a.watchedAt)));
    const best = byRating[0] || null;
    const worst = rated.length >= MIN_RATED_FOR_WORST ? byRating[byRating.length - 1] : null;
    return {
      year: String(year),
      total: rows.length,
      minutes,
      unknownRuntime: rows.length - withRuntime.length,
      director: top(rows, row => [row.director], 2),
      genre: top(rows, genresOf, 2),
      country: top(rows, row => (Array.isArray(row.countries) ? row.countries : []), 2),
      average: rated.length ? rated.reduce((sum, row) => sum + rating(row), 0) / rated.length : null,
      best: best && { title: text(best.title), rating: rating(best) },
      worst: worst && best && worst !== best && rating(worst) < rating(best) ? { title: text(worst.title), rating: rating(worst) } : null,
    };
  }

  function duration(minutes) {
    if (!minutes) return '';
    const hours = Math.round(minutes / 60);
    return hours >= 24 ? `約${hours}時間（${(hours / 24).toFixed(1)}日分）` : `約${Math.max(1, hours)}時間`;
  }

  // The lines shown on screen and drawn into the image come from one place, so they cannot drift apart.
  function lines(summary) {
    const out = [{ label: '観た映画', value: `${summary.total}本`, big: true }];
    if (summary.minutes) out.push({ label: '合計の上映時間', value: duration(summary.minutes), note: summary.unknownRuntime ? `上映時間が不明の${summary.unknownRuntime}本を除く` : '' });
    if (summary.director) out.push({ label: '一番観た監督', value: summary.director.name, note: `${summary.director.count}本` });
    if (summary.genre) out.push({ label: '一番観たジャンル', value: summary.genre.name, note: `${summary.genre.count}本` });
    if (summary.country) out.push({ label: '一番観た国', value: summary.country.name, note: `${summary.country.count}本` });
    if (summary.best) out.push({ label: '今年のベスト', value: summary.best.title, note: `${summary.best.rating.toFixed(1)} / 5.0` });
    if (summary.worst) out.push({ label: '今年のワースト', value: summary.worst.title, note: `${summary.worst.rating.toFixed(1)} / 5.0` });
    if (summary.average != null) out.push({ label: '平均評価', value: summary.average.toFixed(1), note: '5点満点' });
    return out;
  }

  function fit(ctx, value, maxWidth) {
    if (ctx.measureText(value).width <= maxWidth) return value;
    let cut = value;
    while (cut.length > 1 && ctx.measureText(cut + '…').width > maxWidth) cut = cut.slice(0, -1);
    return cut + '…';
  }

  function draw(canvas, summary) {
    const ctx = canvas.getContext('2d'), width = canvas.width = 1080, items = lines(summary);
    const rowH = 150, top0 = 380, height = canvas.height = Math.max(1350, top0 + items.length * rowH + 190);
    ctx.fillStyle = '#0a0a0a'; ctx.fillRect(0, 0, width, height);
    const font = '-apple-system,BlinkMacSystemFont,"Hiragino Sans","Yu Gothic",sans-serif';
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    ctx.fillStyle = '#9a9a9a'; ctx.font = `600 34px ${font}`; ctx.fillText('MY YEAR IN FILM', 80, 130);
    ctx.fillStyle = '#f5f5f5'; ctx.font = `800 96px ${font}`; ctx.fillText(`${summary.year}年の映画`, 80, 240);
    items.forEach((item, index) => {
      const y = top0 + index * rowH;
      ctx.fillStyle = '#2a2a2a'; ctx.fillRect(80, y - 40, width - 160, 2);
      ctx.fillStyle = '#9a9a9a'; ctx.font = `600 28px ${font}`; ctx.fillText(item.label, 80, y + 4);
      ctx.fillStyle = '#f5f5f5'; ctx.font = `800 ${item.big ? 76 : 52}px ${font}`;
      ctx.fillText(fit(ctx, item.value, width - 160 - (item.note ? 250 : 0)), 80, y + (item.big ? 84 : 70));
      if (item.note) { ctx.fillStyle = '#9a9a9a'; ctx.font = `600 28px ${font}`; ctx.textAlign = 'right'; ctx.fillText(fit(ctx, item.note, 330), width - 80, y + (item.big ? 84 : 70)); ctx.textAlign = 'left'; }
    });
    ctx.fillStyle = '#9a9a9a'; ctx.font = `700 32px ${font}`; ctx.fillText('Cinelva  cinelva.app', 80, height - 70);
  }

  function countExport() {
    try {
      if (navigator.doNotTrack === '1' || location.hostname !== 'cinelva.app') return;
      fetch('/_m/wrapped-export', { method: 'HEAD', cache: 'no-store', keepalive: true, credentials: 'omit' }).catch(() => {});
    } catch (e) { /* counting must never affect saving */ }
  }

  const CSS = '.wrapped{display:grid;gap:14px}.wrappedBar{display:flex;gap:10px;flex-wrap:wrap;align-items:center}.wrappedBar select,.wrappedBar button{font:inherit;min-height:44px;border-radius:10px;padding:0 14px}.wrappedCard{border:1px solid var(--line,#292929);border-radius:14px;background:var(--panel,#141414);padding:6px 18px}.wrappedRow{padding:14px 0;border-top:1px solid var(--line,#292929)}.wrappedRow:first-child{border-top:0}.wrappedLabel{font-size:13px;color:var(--muted,#999)}.wrappedValue{font-size:22px;font-weight:800;line-height:1.4;overflow-wrap:anywhere}.wrappedRow.big .wrappedValue{font-size:40px}.wrappedNote{font-size:13px;color:var(--muted,#999)}.wrappedEmpty{color:var(--muted,#999);line-height:1.7}';

  function mount(container, rows, options) {
    if (!container) return;
    const doc = container.ownerDocument;
    if (!doc.getElementById('wrappedStyle')) {
      const style = doc.createElement('style'); style.id = 'wrappedStyle'; style.textContent = CSS; doc.head.append(style);
    }
    const watched = rows.filter(row => row && row.watched !== false);
    const available = years(watched);
    container.replaceChildren();
    const root = doc.createElement('div'); root.className = 'wrapped';
    container.append(root);
    if (!available.length) {
      const empty = doc.createElement('p'); empty.className = 'wrappedEmpty';
      empty.textContent = '鑑賞日のある記録がまだありません。映画を記録して鑑賞日を入れると、1年分のまとめができます。';
      root.append(empty); return;
    }
    const bar = doc.createElement('div'); bar.className = 'wrappedBar';
    const select = doc.createElement('select'); select.setAttribute('aria-label', '年');
    for (const year of available) { const option = doc.createElement('option'); option.value = year; option.textContent = `${year}年`; select.append(option); }
    const save = doc.createElement('button'); save.type = 'button'; save.textContent = '画像を保存・共有';
    bar.append(select, save);
    const card = doc.createElement('div'); card.className = 'wrappedCard';
    const message = doc.createElement('p'); message.className = 'wrappedNote'; message.setAttribute('role', 'status');
    root.append(bar, card, message);

    let summary = null;
    function render() {
      summary = build(watched, select.value, options);
      card.replaceChildren();
      for (const item of lines(summary)) {
        const row = doc.createElement('div'); row.className = 'wrappedRow' + (item.big ? ' big' : '');
        const label = doc.createElement('div'); label.className = 'wrappedLabel'; label.textContent = item.label;
        const value = doc.createElement('div'); value.className = 'wrappedValue'; value.textContent = item.value;
        row.append(label, value);
        if (item.note) { const note = doc.createElement('div'); note.className = 'wrappedNote'; note.textContent = item.note; row.append(note); }
        card.append(row);
      }
      const undated = watched.filter(row => !yearOf(row)).length;
      message.textContent = undated ? `鑑賞日が未設定の${undated}本は、年ごとのまとめに含まれません。` : '';
    }
    select.addEventListener('change', render);
    save.addEventListener('click', async () => {
      if (!summary) return;
      const canvas = doc.createElement('canvas');
      draw(canvas, summary);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      if (!blob) { message.textContent = '画像を作れませんでした。もう一度お試しください。'; return; }
      const file = new File([blob], `cinelva-${summary.year}.png`, { type: 'image/png' });
      try {
        if (navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
          await navigator.share({ files: [file], title: `${summary.year}年の映画` });
          countExport(); message.textContent = '共有メニューから保存・投稿できます。'; return;
        }
        const url = URL.createObjectURL(file), a = doc.createElement('a');
        a.href = url; a.download = file.name; doc.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        countExport(); message.textContent = '画像を保存しました。';
      } catch (error) {
        if (!error || error.name !== 'AbortError') message.textContent = '保存できませんでした。もう一度お試しください。';
      }
    });
    render();
  }

  return { build, lines, years, duration, draw, mount };
});
