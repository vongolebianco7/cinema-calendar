/* Cinelva 上映方式ガイド: 上映中・診断・劇場/座席・料金・用語・共有画像。
 * 純粋ロジック(診断・分類・料金計算)はNodeからテストできるようにUMDで公開する。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.CinelvaFormatGuide = api;
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => api.mount());
    else api.mount();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const FORMAT_NAMES = { standard: '通常上映', imax: 'IMAX', dolby_cinema: 'Dolby Cinema', motion: '4DX / MX4D', screenx: 'ScreenX' };

  /* ---------- ③ 方式えらび診断 ---------- */
  const QUIZ = [
    { id: 'genre', q: 'どんな作品？', options: [
      ['action', 'アクション・SF大作'], ['anime', 'アニメ'], ['horror', 'ホラー・スリラー'], ['music', '音楽・ライブ'], ['drama', 'ドラマ・静かな作品']] },
    { id: 'want', q: 'いちばん欲しいのは？', options: [
      ['screen', '大きな画面'], ['picture', '映像の美しさ（黒・色）'], ['sound', '音の迫力'], ['body', '体ごと体験'], ['budget', '追加料金を抑えたい']] },
    { id: 'imax', q: 'IMAX向けに撮影された作品？', options: [
      ['yes', 'はい（Filmed for IMAX など）'], ['no', 'いいえ・わからない']] },
    { id: 'sick', q: '乗り物酔いしやすい？', options: [['no', 'しない'], ['yes', 'しやすい']] }
  ];

  function diagnose(a) {
    a = a || {};
    const s = { standard: 2, imax: 0, dolby_cinema: 2, motion: 1, screenx: 1 };
    const why = { standard: [], imax: [], dolby_cinema: [], motion: [], screenx: [] };
    const excluded = {};
    const add = (k, n, reason) => { s[k] += n; if (reason) why[k].push(reason); };
    const g = a.genre, w = a.want;
    if (g === 'action') { add('imax', 2, 'スケールの大きい場面が映える'); add('motion', 2, '乗り物や戦闘に座席の動きが合う'); add('dolby_cinema', 1); add('screenx', 1); }
    if (g === 'anime') { add('dolby_cinema', 2, '色の鮮やかさと黒の締まりが活きる'); add('standard', 1); }
    if (g === 'horror') { add('dolby_cinema', 3, '暗い場面の黒と、背後から迫る音が怖さを増す'); add('motion', 1); }
    if (g === 'music') { add('dolby_cinema', 2, '立体音響で会場にいるような音'); add('screenx', 2, '左右に広がる映像でライブ会場の一体感'); add('imax', 1); }
    if (g === 'drama') { add('standard', 3, '演出を足さずに物語へ集中できる'); add('dolby_cinema', 1, '暗部の階調が丁寧に出る'); }
    if (w === 'screen') { add('imax', 3, '視界いっぱいの画面'); add('screenx', 1); }
    if (w === 'picture') add('dolby_cinema', 3, '深い黒と高いコントラスト');
    if (w === 'sound') { add('dolby_cinema', 2, 'Dolby Atmosの立体音響'); add('imax', 1, '12chの力強い音'); }
    if (w === 'body') { add('motion', 3, '座席の動きと風・水などの効果'); add('screenx', 1); }
    if (w === 'budget') { add('standard', 4, '追加料金なし'); s.motion -= 2; s.imax -= 1; s.dolby_cinema -= 1; s.screenx -= 1; }
    if (a.imax === 'yes') add('imax', 3, 'IMAXで撮影された分、上下に広い画面で観られる');
    else { excluded.imax = 'IMAX向けの撮影でない作品は、IMAXでも画面の範囲は通常上映と同じ（拡大上映）なのでおすすめしません。'; }
    if (g === 'anime') excluded.motion = 'アニメに4DX・MX4Dはおすすめしません。描かれた動きと座席の揺れが噛み合いにくいためです。';
    if (a.sick === 'yes') {
      excluded.motion = excluded.motion || '乗り物酔いしやすい人には4DX・MX4Dは向きません。';
      s.screenx -= 2; why.screenx.push('左右の映像の動きで酔いやすいので注意');
    }
    const ranked = Object.keys(s).filter(k => !excluded[k])
      .map(k => ({ key: k, name: FORMAT_NAMES[k], points: s[k], reasons: why[k] }))
      .sort((x, y) => y.points - x.points || ['dolby_cinema', 'imax', 'screenx', 'motion', 'standard'].indexOf(x.key) - ['dolby_cinema', 'imax', 'screenx', 'motion', 'standard'].indexOf(y.key));
    return { best: ranked[0], ranked, excluded };
  }

  /* ---------- ① 上映中の作品を方式別に分ける ---------- */
  function classifyNowPlaying(movies, db, V7) {
    const groups = { imaxWorth: [], imaxUpscaled: [], imaxUnknown: [], dolby: [], body: [] };
    for (const m of movies || []) {
      if (!m || !m.title) continue;
      const e = V7.evidenceFor(m, db);
      const rows = V7.scoreMovie(m, db);
      const best = V7.pickBest(rows) || rows[0];
      const imaxShot = ['imax_film', 'imax_certified_digital'].includes(e.imax_camera) || e.filmed_for_imax === true;
      const expanded = e.imax_expanded_ratio !== undefined && e.imax_expanded_ratio !== 'unknown' && e.imax_expanded_ratio !== 'none' && e.imax_expanded_ratio !== null;
      const chips = [];
      if (e.imax_camera === 'imax_film') chips.push('IMAXフィルムカメラ撮影');
      else if (e.imax_camera === 'imax_certified_digital') chips.push('IMAX認証カメラ撮影');
      else if (e.filmed_for_imax === true) chips.push('Filmed for IMAX');
      if (expanded) chips.push(e.imax_expanded_ratio === 'full' ? '全編が拡張画角' : '拡張画角のシーンあり');
      if (e.imax_dmr_only === true) chips.push('通常画面の拡大上映');
      if (e.dolby_vision_master === true) chips.push('Dolby Vision');
      if (e.dolby_atmos_mix === true) chips.push('Dolby Atmos');
      if (e.dolby_cinema_release === true) chips.push('Dolby Cinema上映あり');
      if (e.official_4dx === true) chips.push('4DX版');
      if (e.official_mx4d === true) chips.push('MX4D版');
      if (e.official_screenx === true) chips.push('ScreenX版');
      if (e.official_imax_release === true && !chips.some(c => /IMAX|拡張|拡大/.test(c))) chips.push('IMAX上映あり');
      const item = { movie: m, best, chips, evidence: e };
      if (imaxShot || expanded) groups.imaxWorth.push(item);
      else if (e.official_imax_release === true && e.imax_dmr_only === true) groups.imaxUpscaled.push(item);
      else if (e.official_imax_release === true) groups.imaxUnknown.push(item);
      if (e.dolby_vision_master === true || e.dolby_atmos_mix === true || e.dolby_cinema_release === true) groups.dolby.push(item);
      if (e.official_4dx === true || e.official_mx4d === true || e.official_screenx === true) groups.body.push(item);
    }
    const byPop = (x, y) => (Number(y.movie.popularity) || 0) - (Number(x.movie.popularity) || 0);
    Object.values(groups).forEach(list => list.sort(byPop));
    return groups;
  }

  /* ---------- ④ 料金 ---------- */
  // 主要チェーンの公式料金案内（2026年12月確認）をもとにした追加料金の幅。劇場・作品で変わる。
  const SURCHARGES = [
    { key: 'imax', name: 'IMAX', min: 500, max: 800, note: 'IMAX GTの劇場は+800円' },
    { key: 'dolby_cinema', name: 'Dolby Cinema', min: 600, max: 700, note: '' },
    { key: 'screenx', name: 'ScreenX', min: 600, max: 700, note: '' },
    { key: '4dx', name: '4DX', min: 1000, max: 1200, note: 'ULTRA 4DXは+1,500円前後' },
    { key: 'mx4d', name: 'MX4D', min: 1100, max: 1300, note: '' },
    { key: 'atmos', name: 'Dolby Atmos（音響のみ）', min: 100, max: 200, note: '追加料金なしの劇場もあり' },
    { key: '3d', name: '3D', min: 300, max: 500, note: 'メガネ持参で200円引きの劇場あり' }
  ];
  const BASE_PRICES = [
    { id: 'general', label: '一般', min: 2000, max: 2200 },
    { id: 'service', label: 'サービスデー（水曜など）', min: 1300, max: 1400 },
    { id: 'late', label: 'レイトショー', min: 1500, max: 1600 },
    { id: 'ponta', label: 'Pontaパス割', min: 1100, max: 1400 }
  ];
  function priceRange(baseId, surchargeKey) {
    const b = BASE_PRICES.find(x => x.id === baseId) || BASE_PRICES[0];
    const s = SURCHARGES.find(x => x.key === surchargeKey) || { min: 0, max: 0 };
    return { min: b.min + s.min, max: b.max + s.max };
  }
  const PRICE_SOURCES = [
    { label: '109シネマズ 料金案内（公式PDF）', url: 'https://109cinemas.net/images/theater/20260528/20260528price_all.pdf' },
    { label: 'TOHOシネマズ 川崎 料金（公式）', url: 'https://www.tohotheater.jp/theater/010/price.html' }
  ];

  /* ---------- ② 劇場・座席 ---------- */
  const IMAX_TYPES = [
    { format: 'IMAX GT', name: 'IMAX GT（レーザーGT）', ratio: '最大1.43:1', text: 'IMAXカメラ撮影の作品なら、上下がいちばん広い画面で観られます。スクリーンも国内最大級。' },
    { format: 'IMAXレーザー', name: 'IMAXレーザー', ratio: '最大1.90:1', text: '明るく高精細なレーザー映写。拡張画角の作品は上下が広がります。' },
    { format: 'IMAX', name: 'IMAX（映写方式の記載なし）', ratio: '最大1.90:1', text: '公式情報で映写方式まで確認できていない劇場です。レーザーの場合もあります。' }
  ];
  const SEATS = [
    { key: 'imax', name: 'IMAX', rows: [0.45, 0.8], cols: [0.2, 0.8], text: '中央よりやや後ろ。画面が上下いっぱいに視界を覆う位置です。GTは前方だと見上げ続けて首が疲れます。' },
    { key: 'dolby_cinema', name: 'Dolby Cinema', rows: [0.4, 0.75], cols: [0.25, 0.75], text: '客席の真ん中あたり。音の聞こえ方がいちばん整う位置です。' },
    { key: 'motion', name: '4DX / MX4D', rows: [0.35, 0.8], cols: [0.2, 0.8], text: '揺れや効果はどの席も同じなので、画面全体が見える中央付近に。飲み物はふた付きがおすすめ。' },
    { key: 'screenx', name: 'ScreenX', rows: [0.6, 1], cols: [0.3, 0.7], text: '後方の中央。左右の壁の映像まで視界に入ります。前方や端の席では側面が見えにくくなります。' },
    { key: 'standard', name: '通常上映', rows: [0.5, 0.85], cols: [0.25, 0.75], text: '中央からやや後ろ。画面全体が首を動かさずに収まる位置です。' }
  ];

  /* ---------- ⑤ 用語 ---------- */
  const GLOSSARY = [
    ['拡大上映（IMAX DMR）', '通常の画面サイズで作られた作品を、IMAX用に明るさや音を調整して上映すること。見える範囲は通常上映と同じです。Cinelvaではこの場合のIMAXに点数をつけません。'],
    ['Filmed for IMAX', 'IMAXカメラやIMAX認証カメラで撮影し、IMAXの画面に合わせて作られた作品につく表記。上下に広い画面で観られます。'],
    ['拡張画角', 'IMAXでだけ上下が広がる画面比率のこと。1.90:1（IMAXレーザーなど）と、1.43:1（IMAX GT）があります。'],
    ['IMAX GT', 'IMAXの中でいちばん大きいスクリーンと最大1.43:1の画面比率を持つ劇場。国内ではグランドシネマサンシャイン池袋と109シネマズ大阪エキスポシティ。'],
    ['IMAXレーザー', 'レーザー光源で映写するIMAX。明るく、黒も締まります。画面比率は最大1.90:1。'],
    ['Dolby Vision', 'Dolbyの映像技術。深い黒と高いコントラスト、広い色域で表現します。'],
    ['Dolby Atmos', '頭上を含む空間の中で、音を「位置」として動かす立体音響。Atmosだけ導入したスクリーンもあります。'],
    ['Dolby Cinema', 'Dolby VisionとDolby Atmosに、専用の内装・座席設計を組み合わせた劇場。'],
    ['4DX', '座席の動きに、風・水・香り・フラッシュなどの効果を重ねる体感型上映。'],
    ['ULTRA 4DX', '4DXとScreenXを組み合わせた上映。座席が動き、左右の壁にも映像が広がります。'],
    ['MX4D', 'TOHOシネマズなどにある体感型上映。座席の細かい動きと、座席まわりの風・水などの効果が中心です。'],
    ['D-BOX', 'イオンシネマなどにある、座席の動きだけの体感シート。同じスクリーンの一部の席に設置されています。'],
    ['ScreenX', '正面に加えて左右の壁にも映像を映す、最大270°のパノラマ上映。'],
    ['TCX', 'TOHOシネマズ独自の大型スクリーン。壁から壁まで広がる画面です。'],
    ['ULTIRA', 'イオンシネマ独自の大型スクリーン方式。天井まで広がる画面と立体音響が特徴。'],
    ['BESTIA', 'シネマサンシャイン独自のプレミアムシアター。レーザー映写と立体音響を組み合わせています。'],
    ['轟音シアター', 'TOHOシネマズの一部劇場にある、低音を強化した音響のスクリーン。'],
    ['シネマスコープ（2.39:1）', '横長の画面比率。大作映画の多くがこの比率で、IMAXの拡張画角と比べる基準になります。'],
    ['ビスタ（1.85:1）', 'シネマスコープより縦が広い画面比率。邦画やアニメに多い比率です。'],
    ['3D', '専用メガネで立体的に見せる上映。追加料金とメガネ代がかかる劇場があります。'],
    ['HFR（ハイフレームレート）', '1秒あたりのコマ数を通常の24より増やした上映（48や60など）。動きが滑らかに見えます。']
  ];

  /* ---------- browser ---------- */
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const yen = n => n.toLocaleString('ja-JP') + '円';
  const fetchJson = url => fetch(url).then(r => (r.ok ? r.json() : null)).catch(() => null);
  let dbPromise = null;
  function loadDb() {
    if (!dbPromise) dbPromise = Promise.all([fetchJson('data/screening_format_evidence.json'), fetchJson('data/screening_live_formats.json')])
      .then(([d, l]) => { const db = d || { default: {}, films: {}, title_fixtures: {} }; if (l) db.live_formats = l; return db; });
    return dbPromise;
  }
  const detailHref = m => 'search.html?' + new URLSearchParams({ ...(m.tmdbId || m.id ? { id: String(m.tmdbId || m.id) } : {}), search: m.title || '' });

  function filmCard(item) {
    const m = item.movie, b = item.best, stars = globalThis.ScreeningModelV7 ? globalThis.ScreeningModelV7.stars(b.score) : '';
    return '<a class="fgFilm" href="' + esc(detailHref(m)) + '">' +
      (m.poster ? '<img class="fgFilmPoster" src="' + esc(m.poster) + '" alt="" loading="lazy" decoding="async">' : '<span class="fgFilmPoster fgNoPoster">NO IMAGE</span>') +
      '<span class="fgFilmBody"><b>' + esc(m.title) + '</b>' +
      '<span class="fgFilmBest">おすすめ：<strong>' + esc(b.name) + '</strong> <span class="fgStars">' + esc(stars) + '</span></span>' +
      (item.chips.length ? '<span class="fgChips">' + item.chips.map(c => '<span class="fgChip' + (/拡大上映/.test(c) ? ' fgChipWarn' : '') + '">' + esc(c) + '</span>').join('') + '</span>' : '') +
      '</span></a>';
  }
  function groupHtml(title, lead, list, empty, keepEmpty) {
    if (!list.length && !keepEmpty) return '';
    return '<div class="fgGroup"><h3>' + esc(title) + ' <span class="fgCount">' + list.length + '作品</span></h3><p class="fgLead">' + esc(lead) + '</p>' +
      (list.length ? '<div class="fgFilms">' + list.map(filmCard).join('') + '</div>' : '<p class="fgEmpty">' + esc(empty) + '</p>') + '</div>';
  }

  async function renderNow(host) {
    host.innerHTML = '<p class="fgLead">読み込み中…</p>';
    const [np, db] = await Promise.all([fetchJson('data/now_playing.json'), loadDb()]);
    const V7 = globalThis.ScreeningModelV7;
    if (!np || !V7) { host.innerHTML = '<p class="fgEmpty">上映中の作品を読み込めませんでした。時間をおいてお試しください。</p>'; return; }
    const g = classifyNowPlaying(np.movies || [], db, V7);
    const when = String(np.generated_at || '').slice(0, 10).replaceAll('-', '/');
    host.innerHTML =
      groupHtml('IMAXで観る価値あり', 'IMAX向けの撮影や、上下に広がる画面を公式情報で確認できた作品です。', g.imaxWorth, '今は確認できた作品がありません。', true) +
      groupHtml('IMAX上映中だけど、画面は通常と同じ', '通常の画面を大きく映す拡大上映だと確認できた作品です。音と明るさは良くなりますが、見える範囲は通常上映と変わりません。', g.imaxUpscaled, '今は確認できた作品がありません。') +
      groupHtml('IMAX上映中・IMAX撮影は未確認', 'IMAX向けの撮影も、上下に広がる画面も確認できていない作品です。多くは拡大上映なので、IMAXを選ぶ前に公式情報を確かめるのがおすすめです。', g.imaxUnknown, '今は該当する作品がありません。') +
      groupHtml('Dolbyで観たい作品', 'Dolby VisionやDolby Atmosで作られたことを確認できた作品です。', g.dolby, '今は確認できた作品がありません。') +
      groupHtml('体感版がある作品', '4DX・MX4D・ScreenXの上映を劇場公式スケジュールで確認できた作品です。', g.body, '今は確認できた作品がありません。') +
      (when ? '<p class="fgUpdated">上映中リスト：' + esc(when) + '更新</p>' : '');
  }

  function renderQuiz(host) {
    const ans = {};
    host.innerHTML = QUIZ.map(q => '<fieldset class="fgQ" data-q="' + q.id + '"><legend>' + esc(q.q) + '</legend><div class="fgOpts">' +
      q.options.map(([v, l]) => '<button type="button" class="fgOpt" data-v="' + v + '" aria-pressed="false">' + esc(l) + '</button>').join('') + '</div></fieldset>').join('') +
      '<div class="fgQuizResult" id="fgQuizResult" aria-live="polite"><p class="fgLead">4つ選ぶと、おすすめの上映方式が出ます。</p></div>';
    const out = host.querySelector('#fgQuizResult');
    host.querySelectorAll('.fgQ').forEach(fs => fs.addEventListener('click', ev => {
      const btn = ev.target.closest('.fgOpt'); if (!btn) return;
      ans[fs.dataset.q] = btn.dataset.v;
      fs.querySelectorAll('.fgOpt').forEach(b => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      if (QUIZ.every(q => ans[q.id])) {
        const r = diagnose(ans), b = r.best, rest = r.ranked.slice(1, 3);
        const tab = { imax: 'aspect', dolby_cinema: 'visual', motion: 'special', screenx: 'special' }[b.key];
        out.innerHTML = '<div class="fgBest"><span class="fgBestLabel">あなたへのおすすめ</span><b>' + esc(b.name) + '</b>' +
          '<p>' + esc(b.reasons.length ? b.reasons.join('。') + '。' : '好みにいちばん合う方式です。') + '</p>' +
          (tab ? '<button type="button" class="fgGo" data-go="' + tab + '">' + esc(b.name) + 'の違いを見る →</button>' : '') + '</div>' +
          (rest.length ? '<p class="fgLead">次点：' + rest.map(x => esc(x.name)).join('、') + '</p>' : '') +
          Object.values(r.excluded).map(t => '<p class="fgWarn">' + esc(t) + '</p>').join('') +
          '<p class="fgLead">観たい作品が決まっているなら、<button type="button" class="fgInline" data-go="recommend">「おすすめ」タブ</button>で作品ごとに判定できます。</p>';
        out.querySelectorAll('[data-go]').forEach(el => el.addEventListener('click', () => globalThis.switchExperienceTab && globalThis.switchExperienceTab(el.dataset.go, true)));
      }
    }));
  }

  function seatMap(seat) {
    const R = 8, C = 12; let cells = '';
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
      const rr = (r + 0.5) / R, cc = (c + 0.5) / C;
      const on = rr >= seat.rows[0] && rr <= seat.rows[1] && cc >= seat.cols[0] && cc <= seat.cols[1];
      cells += '<i class="' + (on ? 'on' : '') + '"></i>';
    }
    return '<div class="fgSeatMap" role="img" aria-label="' + esc(seat.name) + 'のおすすめ座席の範囲"><div class="fgScreen' + (seat.key === 'screenx' ? ' wide' : '') + '">SCREEN</div><div class="fgSeats">' + cells + '</div></div>';
  }

  async function renderTheater(host) {
    const tf = await fetchJson('data/theater_formats.json');
    const screens = (tf && tf.screens) || [];
    const count = f => new Set(screens.filter(s => s.format === f).map(s => s.theater)).size;
    const fmtLinks = [['IMAX', 'IMAX'], ['Dolby Cinema', 'Dolby Cinema'], ['Dolby Atmos', 'Dolby Atmos'], ['4DX', '4DX'], ['MX4D', 'MX4D'], ['ScreenX', 'SCREENX']];
    const imaxCount = count('IMAX') + count('IMAXレーザー') + count('IMAX GT');
    host.innerHTML =
      '<h3 class="fgH3">IMAXにも種類がある</h3><p class="fgLead">同じIMAXでも、劇場の設備によって観られる画面の広さが違います。IMAX撮影の作品ほど差が出ます。</p>' +
      '<div class="fgTypes">' + IMAX_TYPES.map(t => '<article class="fgType"><div class="fgTypeHead"><b>' + esc(t.name) + '</b><span>' + esc(t.ratio) + '</span></div><p>' + esc(t.text) + '</p>' +
        '<a class="fgMore" href="theaters.html?format=' + encodeURIComponent(t.format) + '">' + count(t.format) + '館を見る →</a></article>').join('') + '</div>' +
      '<h3 class="fgH3">方式ごとの映画館</h3><div class="fgFmtLinks">' + fmtLinks.map(([label, f]) => {
        const n = f === 'IMAX' ? imaxCount : count(f);
        return '<a href="theaters.html?format=' + encodeURIComponent(f) + '"><b>' + esc(label) + '</b><span>' + n + '館</span></a>';
      }).join('') + '</div>' +
      '<h3 class="fgH3">どの席がいい？</h3><p class="fgLead">明るい部分がおすすめの範囲の目安です。劇場の形で多少変わります。</p>' +
      '<div class="fgSeatGrid">' + SEATS.map(s => '<article class="fgSeat"><b>' + esc(s.name) + '</b>' + seatMap(s) + '<p>' + esc(s.text) + '</p></article>').join('') + '</div>';
  }

  function renderPrice(host) {
    host.innerHTML =
      '<h3 class="fgH3">追加料金の目安</h3><p class="fgLead">主要な映画館チェーンの料金案内（2026年12月確認）をもとにした幅です。劇場や作品によって変わります。</p>' +
      '<div class="fgPriceList">' + SURCHARGES.map(s => '<div class="fgPrice"><b>' + esc(s.name) + '</b><strong>+' + yen(s.min) + (s.max !== s.min ? '〜' + yen(s.max) : '') + '</strong>' + (s.note ? '<span>' + esc(s.note) + '</span>' : '') + '</div>').join('') + '</div>' +
      '<h3 class="fgH3">合計いくら？</h3><p class="fgLead">追加料金は割引料金にもそのまま上乗せされます。サービスデーなら、特殊上映でも一般料金とほぼ同じ金額で観られます。</p>' +
      '<div class="fgCalc"><label>料金<select id="fgBase">' + BASE_PRICES.map(b => '<option value="' + b.id + '">' + esc(b.label) + '</option>').join('') + '</select></label>' +
      '<label>上映方式<select id="fgFmt">' + SURCHARGES.map(s => '<option value="' + s.key + '">' + esc(s.name) + '</option>').join('') + '</select></label>' +
      '<div class="fgTotal" id="fgTotal" aria-live="polite"></div></div>' +
      '<p class="fgLead">招待券や一部の割引は特殊上映に使えない劇場があります。</p>' +
      '<div class="fgLinks"><a class="fgMore" href="theaters.html#discounts">劇場ごとの割引を見る →</a>' +
      PRICE_SOURCES.map(s => '<a class="fgSrc" href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.label) + ' ↗</a>').join('') + '</div>';
    const base = host.querySelector('#fgBase'), fmt = host.querySelector('#fgFmt'), total = host.querySelector('#fgTotal');
    const update = () => { const r = priceRange(base.value, fmt.value), b = BASE_PRICES.find(x => x.id === base.value);
      total.innerHTML = '<span>' + esc(b.label) + '（' + yen(b.min) + (b.max !== b.min ? '〜' + yen(b.max) : '') + '）＋追加料金</span><strong>' + yen(r.min) + (r.max !== r.min ? '〜' + yen(r.max) : '') + '</strong>'; };
    base.addEventListener('change', update); fmt.addEventListener('change', update); update();
  }

  function renderGlossary(host) {
    host.innerHTML = '<input class="fgFilter" id="fgFilter" type="search" placeholder="用語をさがす（例：GT、Atmos）" aria-label="用語をさがす">' +
      '<dl class="fgTerms">' + GLOSSARY.map(([t, d]) => '<div class="fgTerm" data-text="' + esc((t + ' ' + d).toLowerCase()) + '"><dt>' + esc(t) + '</dt><dd>' + esc(d) + '</dd></div>').join('') + '</dl>' +
      '<p class="fgEmpty" id="fgNoTerm" hidden>該当する用語がありません。</p>';
    const input = host.querySelector('#fgFilter'), items = [...host.querySelectorAll('.fgTerm')], none = host.querySelector('#fgNoTerm');
    input.addEventListener('input', () => { const q = input.value.trim().toLowerCase(); let n = 0;
      items.forEach(el => { const on = !q || el.dataset.text.includes(q); el.hidden = !on; if (on) n++; }); none.hidden = n > 0; });
  }

  /* ---------- ⑥ 判定結果の整理と共有画像 ---------- */
  function wrapLines(ctx, text, maxWidth) {
    const lines = []; let line = '';
    for (const ch of String(text)) { if (ctx.measureText(line + ch).width > maxWidth && line) { lines.push(line); line = ch; } else line += ch; }
    if (line) lines.push(line); return lines;
  }
  function loadImage(url) {
    return new Promise(resolve => { if (!url) return resolve(null); const img = new Image(); const t = setTimeout(() => resolve(null), 6000);
      img.crossOrigin = 'anonymous'; img.onload = () => { clearTimeout(t); resolve(img); }; img.onerror = () => { clearTimeout(t); resolve(null); }; img.src = url; });
  }
  async function shareCanvas(data) {
    const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const ctx = cv.getContext('2d');
    const font = '"Hiragino Sans","Yu Gothic",-apple-system,sans-serif';
    ctx.fillStyle = '#0b0d10'; ctx.fillRect(0, 0, W, H);
    const poster = await loadImage(data.poster);
    let y = 90;
    if (poster) { const ph = 560, pw = Math.round(ph * poster.width / poster.height); ctx.drawImage(poster, (W - pw) / 2, y, pw, ph); y += ph + 60; } else y = 420;
    ctx.textAlign = 'center'; ctx.fillStyle = '#f4efe5'; ctx.font = '800 56px ' + font;
    wrapLines(ctx, data.title, W - 160).slice(0, 2).forEach(l => { ctx.fillText(l, W / 2, y); y += 70; });
    y += 20; ctx.fillStyle = '#cdbfa9'; ctx.font = '700 34px ' + font; ctx.fillText('この映画は', W / 2, y); y += 84;
    ctx.fillStyle = '#ffffff'; ctx.font = '800 76px ' + font; ctx.fillText(data.format + 'で観るべき', W / 2, y); y += 80;
    ctx.fillStyle = '#e5b64d'; ctx.font = '700 60px ' + font; ctx.fillText(data.stars, W / 2, y); y += 70;
    ctx.fillStyle = '#b8bec6'; ctx.font = '500 32px ' + font;
    wrapLines(ctx, data.reason, W - 200).slice(0, 3).forEach(l => { ctx.fillText(l, W / 2, y); y += 46; });
    ctx.fillStyle = '#8b9099'; ctx.font = '700 30px ' + font; ctx.fillText('Cinelva 上映方式ガイド', W / 2, H - 60);
    return cv;
  }
  async function shareRecommendation(btn) {
    const out = document.getElementById('formatResult'); if (!out) return;
    const data = {
      title: (out.querySelector('.decisionNote b') || {}).textContent || '',
      format: (out.querySelector('.formatBestHead b') || {}).textContent || '',
      stars: (out.querySelector('.formatBestHead strong') || {}).textContent || '',
      reason: (out.querySelector('.formatBestReason') || {}).textContent || '',
      poster: (document.querySelector('#formatSelectedMovie img') || {}).src || ''
    };
    btn.disabled = true; const label = btn.textContent; btn.textContent = '画像を作成中…';
    try {
      const cv = await shareCanvas(data);
      let blob = null; try { blob = await new Promise(r => cv.toBlob(r, 'image/png')); } catch (_) { blob = null; }
      if (!blob) { data.poster = ''; blob = await new Promise(r => shareCanvas(data).then(c => c.toBlob(r, 'image/png'))); }
      const name = ('cinelva-' + data.title + '-' + data.format).replace(/[\\/:*?"<>|\s]/g, '-').slice(0, 80) + '.png';
      const file = typeof File === 'function' ? new File([blob], name, { type: 'image/png' }) : null;
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], text: data.title + 'は' + data.format + 'で観るべき #Cinelva' }); } catch (_) { /* キャンセル */ }
      } else {
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      }
    } finally { btn.disabled = false; btn.textContent = label; }
  }
  function enhanceResult(out) {
    if (!out.querySelector('.formatBest') || out.querySelector('.fgShare')) return;
    // 長い注釈は「判定のしくみ」にまとめ、本文と同じ大きさで読めるようにする。
    const notes = [...out.querySelectorAll(':scope > .decisionNote')].filter(n => /^※/.test(n.textContent.trim()));
    notes.forEach(n => {
      const d = document.createElement('details'); d.className = 'fgHow';
      d.innerHTML = '<summary>判定のしくみ</summary><p>星は、作品の特徴と上映方式の相性を示す目安です。公式に確認できた上映や仕様は「確認できた根拠」に分けて出しています。</p><p>IMAXは、IMAX向けの撮影か、上下に広がる画面を確認できた作品だけ採点します。通常の画面を大きく映すだけの拡大上映は点数なしです。</p><p>上映の有無や時間は劇場公式でご確認ください。</p>';
      n.replaceWith(d);
    });
    const best = out.querySelector('.formatBest');
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'fgShare'; btn.textContent = 'この判定を画像で共有';
    btn.addEventListener('click', () => shareRecommendation(btn));
    best.append(btn);
  }

  /* ---------- mount ---------- */
  const RENDERERS = { now: ['fgNow', renderNow], quiz: ['fgQuiz', renderQuiz], theater: ['fgTheater', renderTheater], price: ['fgPrice', renderPrice], glossary: ['fgGlossary', renderGlossary] };
  const done = new Set();
  function ensure(key) {
    const r = RENDERERS[key]; if (!r || done.has(key)) return; const host = document.getElementById(r[0]); if (!host) return;
    done.add(key); Promise.resolve(r[1](host)).catch(() => { host.innerHTML = '<p class="fgEmpty">読み込めませんでした。時間をおいてお試しください。</p>'; });
  }
  // 海中シーンの静止画に、光のゆらぎ・泡・漂う粒子を重ねて動かす（CSSは assets/format-guide.css）。
  function addSeaMotion() {
    document.querySelectorAll('.ratioViewport, .qScreen').forEach(el => {
      if (el.querySelector('.seaFx')) return;
      const fx = document.createElement('span'); fx.className = 'seaFx'; fx.setAttribute('aria-hidden', 'true');
      fx.innerHTML = '<i class="seaGlow"></i><i class="seaRays"></i><i class="seaSnow"></i><i class="seaFish f1"></i><i class="seaFish f2"></i><i class="seaFish f3"></i><i class="seaBubbles"></i>';
      el.append(fx);
    });
  }
  function mount() {
    if (typeof document === 'undefined' || !document.querySelector('.expTabs')) return;
    addSeaMotion();
    const prev = globalThis.switchExperienceTab;
    if (typeof prev === 'function' && !prev.__fg) {
      const wrapped = (key, scroll) => { prev(key, scroll); ensure(key); }; wrapped.__fg = true; globalThis.switchExperienceTab = wrapped;
    }
    document.querySelectorAll('[data-exp-tab]').forEach(t => t.addEventListener('click', () => ensure(t.dataset.expTab)));
    document.querySelectorAll('[data-exp-panel]').forEach(p => { if (!p.hidden) ensure(p.dataset.expPanel); });
    document.addEventListener('click', ev => { const el = ev.target.closest && ev.target.closest('[data-fg-go]'); if (el && globalThis.switchExperienceTab) globalThis.switchExperienceTab(el.dataset.fgGo, true); });
    const out = document.getElementById('formatResult');
    if (out && typeof MutationObserver === 'function') new MutationObserver(() => enhanceResult(out)).observe(out, { childList: true });
  }

  return { QUIZ, diagnose, classifyNowPlaying, SURCHARGES, BASE_PRICES, priceRange, IMAX_TYPES, SEATS, GLOSSARY, mount };
});
