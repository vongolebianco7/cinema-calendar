(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.CinelvaPosterQuiz = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const POINTS_PER_POSTER = 10;
  const REVEAL_STEPS = 9;
  const WRONG_PENALTY = 3;
  // Each question opens the poster in a different way.
  const MODES = ['mosaic', 'zoom', 'tiles'];
  const MODE_LABELS = { mosaic: 'モザイク', zoom: 'ズーム', tiles: 'タイル' };
  const MOSAIC_COLUMNS = [14, 19, 25, 32, 40, 50, 62, 76, 92, 110];
  const ZOOM_SCALES = [4.5, 3.5, 2.8, 2.3, 2, 1.75, 1.55, 1.4, 1.27, 1.15];
  const TILE_COLUMNS = 4;
  const TILE_ROWS = 5;
  const REVEAL = { mosaic: MOSAIC_COLUMNS, zoom: ZOOM_SCALES, columns: TILE_COLUMNS, rows: TILE_ROWS };
  // Oni opens the same poster the same three ways, but shows about a third as much at every hint.
  const ONI_REVEAL = { mosaic: [7, 9, 11, 14, 17, 21, 26, 32, 40, 50], zoom: [7, 6, 5.2, 4.5, 4, 3.5, 3.1, 2.7, 2.4, 2.1], columns: 6, rows: 8 };

  function pickQuestions(candidates, count, random) {
    const source = (Array.isArray(candidates) ? candidates : []).filter(movie =>
      movie && typeof movie.title === 'string' && movie.title.trim() &&
      typeof movie.poster === 'string' && /^https:\/\/image\.tmdb\.org\/t\/p\/w\d+\//.test(movie.poster)
    );
    const size = Math.max(0, Math.min(source.length, Math.floor(Number(count) || 0)));
    const shuffled = source.slice();
    const rand = typeof random === 'function' ? random : Math.random;
    for (let i = shuffled.length - 1; i > 0; i--) {
      const value = Number(rand());
      const index = Math.min(i, Math.max(0, Math.floor((Number.isFinite(value) ? value : 0) * (i + 1))));
      [shuffled[i], shuffled[index]] = [shuffled[index], shuffled[i]];
    }
    return shuffled.slice(0, size);
  }

  function normalizeTitle(value) {
    return String(value || '').normalize('NFKC').toLocaleLowerCase()
      .replace(/[\s\p{P}\p{S}]+/gu, '');
  }

  const TITLE_ALIASES = new Map([
    [278, ['The Shawshank Redemption']],
    [85, ['インディ・ジョーンズ／レイダース／失われたアーク', 'インディ・ジョーンズ 失われたアーク', 'インディ・ジョーンズ 聖櫃', 'Indiana Jones and the Raiders of the Lost Ark']],
    [129, ['Spirited Away']],
    [157336, ['Interstellar']],
    [361743, ['Top Gun: Maverick']],
    [238, ['The Godfather']],
    [496243, ['Parasite']],
    [771, ['Home Alone']],
    [597, ['Titanic']],
    [105, ['Back to the Future']],
    [601, ['E.T.', 'ET', 'イーティー', 'E.T. The Extra-Terrestrial']]
  ]);

  // Katakana readings, so a title written in Latin letters can be typed in Japanese.
  const TITLE_READINGS = [
    [149, ["アキラ"]],
    [165, ["バックトゥザフューチャーパート2"]],
    [196, ["バックトゥザフューチャーパート3"]],
    [9323, ["ゴースト・イン・ザ・シェル", "こうかくきどうたい"]],
    [14092, ["ゴースト・イン・ザ・シェル2.0"]],
    [10494, ["パーフェクトブルー"]],
    [18491, ["エヴァンゲリオン エアー まごころを君に"]],
    [34433, ["ドラゴンボールゼット"]],
    [39107, ["ドラゴンボールゼット"]],
    [36095, ["キュア"]],
    [73, ["アメリカンヒストリーエックス"]],
    [1904, ["サユリ"]],
    [20982, ["ナルト疾風伝"]],
    [24, ["キルビル"]],
    [393, ["キルビル2"]],
    [9806, ["ミスターインクレディブル"]],
    [752, ["ブイフォーヴェンデッタ"]],
    [592350, ["僕のヒーローアカデミア ザ ムービー ヒーローズライジング"]],
    [505262, ["僕のヒーローアカデミア ザ ムービー 2人の英雄"]],
    [12444, ["ハリーポッターと死の秘宝パート1"]],
    [12445, ["ハリーポッターと死の秘宝パート2"]],
    [263115, ["ローガン"]],
    [127585, ["エックスメン フューチャー&パスト"]],
    [49538, ["エックスメン ファーストジェネレーション"]],
    [152601, ["ハー 世界でひとつの彼女"]],
    [359724, ["フォードバーサスフェラーリ"]],
    [976893, ["パーフェクトデイズ"]],
    [438631, ["デューン砂の惑星"]],
    [693134, ["デューン砂の惑星パート2"]],
    [414906, ["ザ・バットマン"]],
    [399566, ["ゴジラバーサスコング"]],
    [447365, ["ガーディアンズオブギャラクシー ボリューム3"]],
    [615457, ["ミスターノーバディ"]],
    [675353, ["ソニックザムービー ソニックvsナックルズ"]],
    [575264, ["ミッションインポッシブル デッドレコニング パートワン"]],
    [36657, ["エックスメン"]],
    [36658, ["エックスメン2"]],
    [577922, ["テネット"]],
    [116745, ["ライフ"]],
    [65, ["エイトマイル"]],
    [28178, ["ハチ"]],
    [334543, ["ライオン"]],
    [431, ["キューブ"]],
    [8329, ["レック"]],
    [489999, ["サーチ"]],
    [167, ["ケーパックス"]],
    [820, ["ジェイエフケー"]],
    [579974, ["アールアールアール"]],
    [315846, ["うみまちダイアリー"]],
    [62320, ["ホーム"]],
    [783675, ["ザ ファースト スラムダンク"]],
    [16007, ["デスノート"]],
    [16140, ["デスノート ザ ラスト ネーム"]],
    [5910, ["ハナビ"]],
    [2440, ["ジェイエスエー"]],
    [568012, ["ワンピース スタンピード"]],
    [56832, ["ガンツ"]],
    [420426, ["ブリーチ"]],
    [823, ["じんろう"]],
    [29657, ["ナナ"]],
    [51550, ["ヒーロー"]],
    [956, ["ミッションインポッシブル3", "エムアイスリー"]],
  ];
  for (const [id, readings] of TITLE_READINGS) TITLE_ALIASES.set(id, [...(TITLE_ALIASES.get(id) || []), ...readings]);

  // Looser key used only for suggestions: katakana→hiragana, long-vowel mark dropped.
  function looseKey(value) {
    return normalizeTitle(value)
      .replace(/[\u30a1-\u30f6]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60))
      .replace(/ー/g, '');
  }

  function editDistance(a, b, limit) {
    if (Math.abs(a.length - b.length) > limit) return limit + 1;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const row = [i];
      let min = i;
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], prev[j - 2] + 1);
        min = Math.min(min, row[j]);
      }
      if (min > limit) return limit + 1;
      prev = row;
    }
    return prev[b.length];
  }

  // 0 = no match; higher is better. Tolerates typos once the query is long enough.
  function matchRank(query, title) {
    const t = looseKey(title);
    if (!t || !query) return 0;
    if (t === query) return 100;
    if (t.startsWith(query)) return 80;
    if (t.includes(query)) return 60;
    if (query.length >= 3) {
      const limit = query.length >= 7 ? 2 : 1;
      for (let len = query.length - 1; len <= query.length + 1; len++) {
        for (let i = 0; i + len <= t.length; i++) {
          if (editDistance(query, t.slice(i, i + len), limit) <= limit) return 40;
        }
      }
    }
    return 0;
  }

  function matchesAnswer(answer, movie) {
    const normalized = normalizeTitle(answer);
    if (!movie || normalized === '') return false;
    const aliases = TITLE_ALIASES.get(Number(movie.tmdbId)) || [];
    return [movie.title, ...aliases].some(title => normalizeTitle(title) === normalized);
  }

  // A picked suggestion is judged by TMDB ID, so a different spelling of the same film still counts.
  function isCorrectChoice(choice, movie) {
    if (!choice || !movie) return false;
    if (choice.id && Number(choice.id) === Number(movie.tmdbId)) return true;
    return matchesAnswer(choice.title, movie);
  }

  // Suggestions come from the quiz films plus data/poster-quiz-titles.json, one row per TMDB ID.
  function suggestionPool(candidates, list) {
    const pool = (Array.isArray(candidates) ? candidates : []).slice();
    const seen = new Set(pool.map(movie => Number(movie.tmdbId)));
    for (const row of Array.isArray(list?.titles) ? list.titles : []) {
      const [tmdbId, title, year, votes] = row;
      if (typeof title !== 'string' || !Number.isSafeInteger(tmdbId) || seen.has(tmdbId)) continue;
      seen.add(tmdbId);
      pool.push({ tmdbId, title, year, votes });
    }
    return pool;
  }

  function movieSuggestions(payload, query) {
    const normalizedQuery = looseKey(query);
    if (!normalizedQuery) return [];
    // "スターウォーズ 帝国の逆襲" should find a title that has other words in between.
    const words = String(query).split(/[\s・]+/).map(looseKey).filter(Boolean);
    const rows = [
      ...(Array.isArray(payload?.movies) ? payload.movies : []),
      ...(Array.isArray(payload?.external) ? payload.external : [])
    ];
    const matches = [];
    const seen = new Set();
    for (const movie of rows) {
      if (!movie || typeof movie.title !== 'string' || !movie.title.trim()) continue;
      const id = Number(movie.tmdbId || movie.id);
      const aliases = Number.isSafeInteger(id) ? TITLE_ALIASES.get(id) || [] : [];
      const originalTitle = String(movie.original_title || movie.originalTitle || '').trim();
      const rank = Math.max(...[movie.title, originalTitle, ...aliases].map(title => {
        const direct = matchRank(normalizedQuery, title);
        if (direct || words.length < 2) return direct;
        const key = looseKey(title);
        return words.every(word => key.includes(word)) ? 50 : 0;
      }));
      if (!rank) continue;
      const year = String(movie.year || movie.release_date || movie.date || '').slice(0, 4);
      const titleKey = normalizeTitle(movie.title.trim());
      const fallbackIdentity = Number.isSafeInteger(id) && id > 0 ? 'id:' + id : normalizeTitle(originalTitle);
      const key = titleKey + '|' + (year || fallbackIdentity);
      const originalKey = originalTitle ? normalizeTitle(originalTitle) + '|' + (year || fallbackIdentity) : '';
      if (seen.has(key) || (originalKey && seen.has(originalKey))) continue;
      seen.add(key);
      if (originalKey) seen.add(originalKey);
      matches.push({
        id: Number.isSafeInteger(id) && id > 0 ? id : null,
        title: movie.title.trim(),
        originalTitle,
        year,
        rank,
        votes: Number(movie.votes || movie.voteCount) || 0
      });
    }
    // Typo guesses are noise once something matches properly.
    const strong = matches.some(movie => movie.rank > 40);
    return matches.filter(movie => !strong || movie.rank > 40).sort((a, b) => b.rank - a.rank || b.votes - a.votes || a.title.length - b.title.length);
  }

  function scoreForAnswer(revealCount, wrongCount) {
    const reveals = Math.max(0, Math.min(REVEAL_STEPS, Math.floor(Number(revealCount) || 0)));
    const wrong = Math.max(0, Math.floor(Number(wrongCount) || 0));
    return Math.max(0, POINTS_PER_POSTER - reveals - wrong * WRONG_PENALTY);
  }

  // How loud the celebration is: by the points earned on one poster, or by the total out of the maximum.
  function scoreTier(points, max = POINTS_PER_POSTER) {
    const rate = max ? points / max : 0;
    return rate >= 0.9 ? 'perfect' : rate >= 0.7 ? 'great' : rate >= 0.4 ? 'good' : rate > 0 ? 'close' : 'miss';
  }
  const TIER_FILL = { perfect: '#ffd66b', great: '#e5b64d', good: '#a8844a', close: '#5f5138', miss: '#0b0b0c' };
  const TIER_INK = { perfect: '#1a1406', great: '#1a1406', good: '#14100a', close: '#f4f1ea', miss: '#6a6761' };

  // The verdict is the headline of the result and of the shared image.
  function verdictFor(score, maxScore) {
    const rate = maxScore ? score / maxScore : 0;
    // Eleven steps: full marks, then one for every ten points.
    const floors = [['SSS', 1], ['SS', 0.9], ['S', 0.8], ['A', 0.7], ['HEIST', 0.6], ['B', 0.5], ['PIRATE', 0.4], ['C', 0.3], ['D', 0.2], ['NEWHAND', 0.1]];
    return (floors.find(([, floor]) => rate >= floor) || ['E'])[0];
  }

  const RANK_NAMES = { SSS: '覚醒した救世主', HEIST: '金庫を狙う11人組', SS: 'ファミリーの首領', S: '光の剣の達人', A: '空飛ぶ車の発明者', B: '恐竜の島の生き残り', PIRATE: '呪われた海賊船のクルー', C: '銀スプレーの戦士', D: 'お化け退治の専門業者', NEWHAND: '湯屋で働き始めた新人', E: '9と3/4番線の前で迷子の人' };
  // The middle level is the original quiz: its films, verdicts, art and share picture stay as they were.
  const LEVELS = [{ id: 'easy', name: '初級' }, { id: 'mid', name: '中級' }, { id: 'hard', name: '上級' }, { id: 'oni', name: '鬼' }];
  const LEVEL_RANK_NAMES = {
    easy: { SSS: '音より速く飛ぶ伝説の教官', SS: '体が入れ替わった高校生', S: '遺跡の罠に慣れた考古学者', A: '減速できないバスの乗客', HEIST: '金の当たり券を引いた少年', B: '裸足で高層ビルを守る刑事', PIRATE: '雨のバス停で妹と待つ姉', C: '指輪を捨てに行く旅人', D: '無理難題を頼まれる新人秘書', NEWHAND: '黒服に着替えたばかりの捜査官', E: '家族旅行に置いていかれた末っ子' },
    hard: { SSS: '一人だけ無罪に手を挙げた陪審員', SS: '村を守るために雇われた侍', S: '寝台列車に乗り合わせた名探偵', HEIST: '鏡に話しかけるタクシー運転手', A: '生卵を飲んで走り込むボクサー', B: '隣人をのぞく足を折ったカメラマン', PIRATE: '古代ローマから来た風呂の設計技師', C: '同じ朝を繰り返す気象予報士', D: '物音を立てられない一家の父', NEWHAND: '白夜の祭りに招かれた旅行者', E: '昨夜の記憶がない花婿の友人' },
    oni: { SSS: '夢の中の夢でも迷わない男', SS: '牢屋から事件を解く美食家の博士', S: '刑務所で税金相談に乗る元銀行員', A: '見えないはずの人が見える少年', HEIST: '血が出てもドラムを叩く音大生', B: 'すぐ忘れるので体にメモする男', PIRATE: '冬のホテルで筆が進まない小説家', C: '沈む船で演奏を続ける楽団', D: 'トイレで電波を探す半地下の家族', NEWHAND: 'バレーボールが親友の遭難者', E: '人生が生中継だと知らない男' }
  };
  const ONI_KEY = 'cinelva_poster_quiz_oni';
  const ONI_UNLOCK_SCORE = 70;
  const HARD_NEW_FILMS = 6;

  function rankName(rank, level) {
    return (LEVEL_RANK_NAMES[level] || RANK_NAMES)[rank];
  }
  function rankArt(rank, level) {
    return 'assets/quiz/ranks/' + (LEVEL_RANK_NAMES[level] ? level + '-' : '') + rank.toLowerCase() + '.svg?v=13';
  }

  // Hard mixes six films from outside the 500 with four from it, leaving out the films everyone knows.
  function pickLevelQuestions(level, candidates, levels, count, random) {
    if (!levels || !LEVEL_RANK_NAMES[level]) return pickQuestions(candidates, count, random);
    const easy = new Set(levels.easy);
    if (level === 'easy') return pickQuestions(candidates.filter(movie => easy.has(movie.tmdbId)), count, random);
    if (level === 'oni') return pickQuestions(levels.oni_extra, count, random);
    const fresh = pickQuestions(levels.hard_extra, Math.min(count, HARD_NEW_FILMS), random);
    const known = pickQuestions(candidates.filter(movie => !easy.has(movie.tmdbId)), count - fresh.length, random);
    return pickQuestions(fresh.concat(known), count, random);
  }

  // The share picture breaks each name between phrases.
  const RANK_LINES = { SSS: ['覚醒した', '救世主'], HEIST: ['金庫を狙う', '11人組'], SS: ['ファミリーの', '首領'], S: ['光の剣の', '達人'], A: ['空飛ぶ車の', '発明者'], B: ['恐竜の島の', '生き残り'], PIRATE: ['呪われた海賊船の', 'クルー'], C: ['銀スプレーの', '戦士'], D: ['お化け退治の', '専門業者'], NEWHAND: ['湯屋で働き始めた', '新人'], E: ['9と3/4番線の前で', '迷子の人'] };

  // The share image has no posters, and names only the films that were answered correctly.
  // Keeps a whole title: one line, shrinking a little, otherwise two lines broken between phrases.
  function fitTitle(ctx, title, room, family) {
    const width = (value, size) => {
      ctx.font = '700 ' + size + 'px ' + family;
      return ctx.measureText(value).width;
    };
    for (let size = 36; size >= 31; size--) {
      if (width(title, size) <= room) return { lines: [title], size };
    }
    // Break after a separator or before an opening mark; subtitle marks rank above the dots inside a name.
    const breaks = [];
    for (let i = 1; i < title.length; i++) {
      const before = title[i - 1];
      const after = title[i];
      let rank = 0;
      if (/[／\/：:」』]/.test(before) || /[「『（(～〜]/.test(after) || (before === ' ' && /[-－―~]/.test(after))) rank = 3;
      else if (before === ' ') rank = /[-－―~]/.test(title[i - 2]) ? 0 : 2;
      else if (after === ' ') continue;
      else if (/[-－―~]/.test(after) && !/[ァ-ヶー]/.test(before)) rank = 2;
      else if (/[・、]/.test(before)) rank = 1;
      if (rank) breaks.push({ lines: [title.slice(0, i).trim(), title.slice(i).trim()], rank });
    }
    for (let size = 30; size >= 20; size--) {
      const fitting = breaks.map(item => ({ ...item, widest: Math.max(...item.lines.map(line => width(line, size))) }))
        .filter(item => item.widest <= room)
        .sort((a, b) => b.rank - a.rank || a.widest - b.widest);
      if (fitting.length) return { lines: fitting[0].lines, size };
    }
    let size = 30;
    while (size > 14 && width(title, size) > room) size--;
    return { lines: [title], size };
  }

  function drawShareCard(canvas, outcomes, score, maxScore, icon, art, level) {
    const W = canvas.width = 1080;
    const H = canvas.height = 1350;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    // The same stack as the page, so the picture reads like the result screen.
    const sans = '-apple-system, BlinkMacSystemFont, "Helvetica Neue", "Hiragino Sans", "Yu Gothic", sans-serif';
    const serif = 'Georgia, "Times New Roman", serif';
    const text = (value, x, y, size, color, weight, family) => {
      ctx.font = (weight || 700) + ' ' + size + 'px ' + (family || sans);
      ctx.fillStyle = color;
      ctx.fillText(value, x, y);
    };
    // Laid out like the result screen in the light theme: a plain page, the picture first, one centred column.
    ctx.fillStyle = '#f7f6f1';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const ink = '#242420';
    const muted = '#66645e';
    const accent = '#d9a93c';
    // A fine double rule in gold with stepped corners frames the page.
    const framed = (inset, step, width) => {
      const [l, t, r, b] = [inset, inset, W - inset, H - inset];
      ctx.beginPath();
      [[l + step, t], [r - step, t], [r - step, t + step], [r, t + step], [r, b - step], [r - step, b - step], [r - step, b],
        [l + step, b], [l + step, b - step], [l, b - step], [l, t + step], [l + step, t + step]]
        .forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.closePath();
      ctx.strokeStyle = '#b8945a';
      ctx.lineWidth = width;
      ctx.stroke();
    };
    framed(24, 30, 3);
    framed(36, 24, 1);
    const levelName = LEVEL_RANK_NAMES[level] ? LEVELS.find(item => item.id === level).name : '';
    text('映画ポスタークイズ' + (levelName ? ' ' + levelName : ''), W / 2, 108, 46, ink, 850);
    const rank = verdictFor(score, maxScore);
    if (art) ctx.drawImage(art, W / 2 - 190, 126, 380, 380);
    let nameSize = 50;
    ctx.font = '800 50px ' + sans;
    const nameWidth = ctx.measureText(rankName(rank, level)).width;
    if (nameWidth > 900) nameSize = Math.floor(50 * 900 / nameWidth);
    text(rankName(rank, level), W / 2, 574, nameSize, '#4a4945', 800);
    // The score in gold, what it is out of in black, centred as one line.
    const big = String(score).replace('-', '−');
    const tail = ' / ' + maxScore + ' 点';
    ctx.font = '850 112px ' + sans;
    const bigWidth = ctx.measureText(big).width;
    ctx.font = '850 44px ' + sans;
    const lineStart = (W - bigWidth - ctx.measureText(tail).width) / 2;
    ctx.textAlign = 'left';
    text(big, lineStart, 684, 112, accent, 850);
    text(tail, lineStart + bigWidth, 684, 44, ink, 850);
    ctx.textAlign = 'center';

    // One row per question, straight on the page.
    // The list is only as wide as its longest title needs, and sits in the middle.
    const widest = Math.max(...outcomes.map(item => {
      const { lines, size } = fitTitle(ctx, item?.title || '—', 720, sans);
      ctx.font = '700 ' + Math.round(size * (lines.length === 1 ? 0.75 : 0.7)) + 'px ' + sans;
      return Math.max(...lines.map(line => ctx.measureText(line).width));
    }));
    const band = Math.max(480, Math.ceil(widest) + 108);
    const bandLeft = Math.round((W - band) / 2);
    const rowTop = 728;
    const rowHeight = 50;
    outcomes.forEach((outcome, row) => {
      const item = outcome || { state: 'skip', points: 0 };
      const y = rowTop + 6 + row * rowHeight;
      const level = scoreTier(item.points);
      ctx.fillStyle = level === 'miss' ? '#eceae3' : TIER_FILL[level];
      ctx.fillRect(bandLeft, y, 80, rowHeight - 6);
      text(String(item.points), bandLeft + 40, y + 32, 26, level === 'miss' ? muted : TIER_INK[level], 800);
      ctx.textAlign = 'left';
      // A missed poster still names its film, in a lighter grey, so no row is left blank.
      const title = item.title || '—';
      const { lines, size } = fitTitle(ctx, title, 720, sans);
      const color = item.state === 'correct' ? ink : '#a3a19a';
      // The list is set a step smaller than the room would allow.
      const fit = Math.round(size * (lines.length === 1 ? 0.75 : 0.7));
      lines.forEach((line, n) => text(line, bandLeft + 104, lines.length === 1 ? y + 32 : y + 19 + n * 21, fit, color, 700));
      ctx.textAlign = 'center';
    });

    // Small signature at the foot, in the header's proportions (33px mark, 5px gap, 21px word, -.045em).
    // Letters are placed one by one because Safari's canvas ignores ctx.letterSpacing.
    const word = 'Cinelva';
    const wordSize = 34;
    const tracking = -0.045 * wordSize;
    ctx.font = '600 ' + wordSize + 'px ' + serif;
    const letterX = i => ctx.measureText(word.slice(0, i)).width + i * tracking;
    const wordWidth = ctx.measureText(word).width + (word.length - 1) * tracking;
    const iconSize = icon ? wordSize * 33 / 21 : 0;
    const gap = icon ? wordSize * 5 / 21 : 0;
    const left = (W - iconSize - gap - wordWidth) / 2;
    const middle = 1268;
    if (icon) {
      ctx.drawImage(icon, left, middle - iconSize / 2, iconSize, iconSize);
      // The mark's own gold rim is under a pixel wide at this size, so it is drawn again to stay visible.
      const x = left + 0.5;
      const y = middle - iconSize / 2 + 0.5;
      const side = iconSize - 1;
      const radius = side * 0.23;
      ctx.beginPath();
      ctx.moveTo(x + radius, y);
      ctx.arcTo(x + side, y, x + side, y + side, radius);
      ctx.arcTo(x + side, y + side, x, y + side, radius);
      ctx.arcTo(x, y + side, x, y, radius);
      ctx.arcTo(x, y, x + side, y, radius);
      ctx.closePath();
      ctx.strokeStyle = '#d9b878';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    const wordLeft = left + iconSize + gap;
    const gold = ctx.createLinearGradient(wordLeft, middle - 20, wordLeft + wordWidth, middle + 20);
    gold.addColorStop(0, '#aa814c');
    gold.addColorStop(0.52, '#cbb08b');
    gold.addColorStop(1, '#b18e60');
    ctx.textAlign = 'left';
    const offsets = Array.from(word, (letter, i) => letterX(i));
    Array.from(word).forEach((letter, i) => text(letter, wordLeft + offsets[i], middle + wordSize * 0.34, wordSize, gold, 600, serif));
    return true;
  }

  function mount(container, candidates, options) {
    if (!container || !container.ownerDocument) return null;
    const opts = options || {};
    const count = Math.max(1, Math.floor(Number(opts.count) || 5));
    const random = typeof opts.random === 'function' ? opts.random : Math.random;
    const levels = opts.levels || null;
    const level = levels && LEVELS.some(item => item.id === opts.level) ? opts.level : 'mid';
    const shown = level === 'oni' ? ONI_REVEAL : REVEAL;
    const questions = pickLevelQuestions(level, candidates, levels, count, random);
    const known = levels ? candidates.concat(levels.hard_extra, levels.oni_extra) : candidates;
    const doc = container.ownerDocument;
    const el = (tag, className, label) => {
      const node = doc.createElement(tag);
      if (className) node.className = className;
      if (label !== undefined) node.textContent = label;
      return node;
    };
    const button = (className, label) => {
      const node = el('button', className, label);
      node.type = 'button';
      return node;
    };

    // The oni level opens after 70 points on hard. Without storage it opens for this visit only.
    const oniOpen = () => {
      if (container.dataset.oni === 'open') return true;
      try { return doc.defaultView.localStorage.getItem(ONI_KEY) === '1'; } catch (error) { return false; }
    };
    const openOni = () => {
      container.dataset.oni = 'open';
      try { doc.defaultView.localStorage.setItem(ONI_KEY, '1'); } catch (error) { /* this visit only */ }
    };
    function levelPicker() {
      const box = el('div', 'posterLevels');
      const row = el('div', 'posterLevelRow');
      row.setAttribute('role', 'group');
      row.setAttribute('aria-label', '難易度');
      const note = el('p', 'posterLevelNote');
      note.setAttribute('aria-live', 'polite');
      for (const item of LEVELS) {
        const locked = item.id === 'oni' && !oniOpen();
        const choice = button('posterLevel', item.name);
        choice.dataset.level = item.id;
        choice.dataset.locked = String(locked);
        choice.setAttribute('aria-pressed', String(item.id === level));
        if (locked) choice.setAttribute('aria-label', item.name + '（上級で' + ONI_UNLOCK_SCORE + '点を取ると開きます）');
        choice.addEventListener('click', () => {
          if (item.id === 'oni' && !oniOpen()) {
            note.textContent = '上級で' + ONI_UNLOCK_SCORE + '点を取ると開きます';
            return;
          }
          if (item.id === level && !box.dataset.replay) return;
          mount(container, candidates, { ...opts, level: item.id });
          view?.scrollTo(0, 0);
        });
        row.append(choice);
      }
      box.append(row, note);
      return box;
    }

    if (!questions.length) {
      container.textContent = 'ポスターを読み込めませんでした。時間をおいて再度お試しください。';
      return null;
    }

    let questionIndex = 0;
    let totalScore = 0;
    let correctCount = 0;
    let revealCount = 0;
    let wrongCount = 0;
    let answered = false;
    let selected = null;
    let mode = MODES[0];
    const modeOffset = Math.min(MODES.length - 1, Math.floor((Number(random()) || 0) * MODES.length));
    let openTiles = new Set();
    let zoomPoint = [0.5, 0.4];
    let outcomes = [];

    // Until the larger list arrives (or if it fails), the quiz films alone are offered.
    // The list is large (about 200 KB compressed), so it is fetched once the first poster has
    // appeared, or when the player first focuses the answer field, or after a short delay.
    let pool = known;
    let titlesRequested = false;
    function loadTitleList() {
      if (titlesRequested || typeof fetch !== 'function') return;
      titlesRequested = true;
      fetch('data/poster-quiz-titles.json')
        .then(response => response.ok ? response.json() : null)
        .then(list => {
          pool = suggestionPool(known, list);
          if (!selected) updateSuggestions();
        })
        .catch(() => {});
    }
    setTimeout(loadTitleList, 4000);
    // Fetch the next poster ahead of time so the next question appears without waiting.
    function prefetchNextPoster() {
      const upcoming = questions[questionIndex + 1];
      if (!upcoming || !upcoming.poster || typeof Image !== 'function') return;
      const warm = new Image();
      warm.referrerPolicy = 'no-referrer';
      warm.src = upcoming.poster;
    }
    const brandIcon = el('img');
    brandIcon.src = 'assets/cinelva-icon-256.webp';
    const top = el('div', 'posterQuizTop');
    const counter = el('span', 'posterQuizCounter');
    const scoreLabel = el('span', 'posterQuizScore');
    const progress = el('div', 'posterQuizProgress');
    const segments = questions.map(() => el('span'));
    progress.append(...segments);
    top.append(counter, scoreLabel, progress);

    const content = el('div', 'posterQuizContent');
    const figure = el('figure', 'posterFrame');
    figure.dataset.complete = 'false';
    figure.dataset.ready = 'false';
    const image = el('img', 'posterImage');
    image.alt = '';
    const canvas = el('canvas', 'posterCanvas');
    canvas.width = 342;
    canvas.height = 513;
    canvas.setAttribute('role', 'img');
    const modeLabel = el('figcaption', 'posterMode');
    image.loading = 'eager';
    image.decoding = 'async';
    image.referrerPolicy = 'no-referrer';
    image.draggable = false;
    // Long-press / right-click on the blurred poster must not expose the original image before the answer.
    figure.addEventListener('contextmenu', event => { if (figure.dataset.complete !== 'true') event.preventDefault(); });
    figure.addEventListener('dragstart', event => { if (figure.dataset.complete !== 'true') event.preventDefault(); });
    const unavailable = el('span', 'posterUnavailable', 'ポスターを表示できません');
    const effect = el('div', 'posterEffect');
    effect.setAttribute('aria-hidden', 'true');
    unavailable.hidden = true;
    figure.append(image, canvas, unavailable, effect);

    const controls = el('div', 'posterQuizControls');
    const potentialScore = el('p', 'posterPotentialScore');
    potentialScore.setAttribute('aria-live', 'polite');
    const feedback = el('p', 'posterFeedback', '');
    feedback.setAttribute('aria-live', 'polite');
    const answerReveal = el('div', 'posterAnswerReveal');
    answerReveal.hidden = true;
    const answerRevealLabel = el('span', 'posterAnswerRevealLabel', '正解');
    const answerRevealTitle = el('strong', 'posterAnswerRevealTitle');
    const answerRevealYear = el('span', 'posterAnswerRevealYear');
    answerReveal.append(answerRevealLabel, answerRevealTitle, answerRevealYear);

    const reveal = button('posterQuizButton revealButton', 'ヒント −1点');
        const form = el('form', 'posterAnswerForm');
    const input = el('input', 'answerInput');
    input.type = 'text';
    input.autocomplete = 'off';
    input.placeholder = '入力して候補から選ぶ';
    input.setAttribute('aria-label', '映画タイトル');
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-controls', 'posterAnswerSuggestions');
    input.setAttribute('aria-expanded', 'false');
    const suggestions = el('div', 'posterAnswerSuggestions');
    suggestions.id = 'posterAnswerSuggestions';
    suggestions.setAttribute('role', 'listbox');
    suggestions.hidden = true;
    const submit = el('button', 'posterQuizButton answerButton', '答える');
    submit.type = 'submit';
    form.append(input, submit, suggestions);

    const skip = button('posterQuizButton skipButton', 'わからない（0点）');
    skip.hidden = true;
    const next = button('posterQuizButton nextButton', '次の問題');
    next.hidden = true;
    const actions = el('div', 'posterQuizActions');
    actions.append(reveal, skip, next);
    controls.append(potentialScore, feedback, answerReveal, form, actions);
    content.append(figure, modeLabel, controls);

    const attribution = el('p', 'posterQuizAttribution');
    const attributionLink = el('a', '', 'ポスター画像：TMDB');
    attributionLink.href = 'https://www.themoviedb.org/';
    attributionLink.target = '_blank';
    attributionLink.rel = 'noopener noreferrer';
    attribution.append(attributionLink);
    container.replaceChildren(top, content, attribution);
    // The level is chosen on the first question; from the second the screen is the quiz alone.
    const picker = levels ? levelPicker() : null;
    if (picker) container.prepend(picker);
    container.dataset.picking = String(Boolean(picker));

    function updateTop() {
      counter.textContent = (questionIndex + 1) + ' / ' + questions.length + ' 問';
      scoreLabel.textContent = totalScore + ' 点';
      segments.forEach((segment, index) => {
        const outcome = outcomes[index];
        segment.dataset.state = outcome ? outcome.state : index === questionIndex ? 'current' : '';
        segment.dataset.tier = outcome ? scoreTier(outcome.points) : '';
        segment.textContent = outcome ? String(outcome.points) : '';
      });
    }

    function updatePotentialScore() {
      const points = scoreForAnswer(revealCount, wrongCount);
      potentialScore.textContent = '正解 +' + points + ' 点 ／ 不正解で −' + WRONG_PENALTY + ' 点';
      // A hint never takes the last point away.
      const spent = revealCount >= REVEAL_STEPS || points <= 1;
      reveal.textContent = spent ? 'ヒントはここまで' : 'ヒント −1点';
      reveal.disabled = spent;
    }

    function draw() {
      figure.dataset.level = String(revealCount);
      const ctx = canvas.getContext && canvas.getContext('2d');
      if (!ctx || figure.dataset.ready !== 'true') return;
      const w = canvas.width;
      const h = canvas.height;
      const iw = image.naturalWidth || w;
      const ih = image.naturalHeight || h;
      ctx.imageSmoothingEnabled = true;
      ctx.clearRect(0, 0, w, h);
      if (mode === 'mosaic') {
        const small = doc.createElement('canvas');
        small.width = shown.mosaic[revealCount];
        small.height = Math.round(small.width * 1.5);
        small.getContext('2d').drawImage(image, 0, 0, iw, ih, 0, 0, small.width, small.height);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(small, 0, 0, w, h);
      } else if (mode === 'zoom') {
        const sw = iw / shown.zoom[revealCount];
        const sh = ih / shown.zoom[revealCount];
        const sx = Math.max(0, Math.min(iw - sw, zoomPoint[0] * iw - sw / 2));
        const sy = Math.max(0, Math.min(ih - sh, zoomPoint[1] * ih - sh / 2));
        ctx.drawImage(image, sx, sy, sw, sh, 0, 0, w, h);
      } else {
        ctx.fillStyle = '#23252a';
        ctx.fillRect(0, 0, w, h);
        for (let tile = 0; tile < shown.columns * shown.rows; tile++) {
          const column = tile % shown.columns;
          const row = Math.floor(tile / shown.columns);
          const x = column * w / shown.columns;
          const y = row * h / shown.rows;
          if (openTiles.has(tile)) {
            ctx.drawImage(image, column * iw / shown.columns, row * ih / shown.rows, iw / shown.columns, ih / shown.rows,
              x, y, w / shown.columns, h / shown.rows);
          } else {
            ctx.strokeStyle = '#3a3d44';
            ctx.lineWidth = 2;
            ctx.strokeRect(x + 1, y + 1, w / shown.columns - 2, h / shown.rows - 2);
          }
        }
      }
    }

    // The bottom row usually carries the printed title, so random picks leave it until nothing else is closed.
    function randomClosedTile() {
      const closed = Array.from({ length: shown.columns * shown.rows }, (_, tile) => tile).filter(tile => !openTiles.has(tile));
      const upper = closed.filter(tile => tile < shown.columns * (shown.rows - 1));
      const source = upper.length ? upper : closed;
      return source[Math.min(source.length - 1, Math.floor((Number(random()) || 0) * source.length))];
    }

    function useHint(tile) {
      if (answered || revealCount >= REVEAL_STEPS || scoreForAnswer(revealCount, wrongCount) <= 1) return;
      if (mode === 'tiles') openTiles.add(tile === undefined ? randomClosedTile() : tile);
      revealCount++;
      feedback.textContent = '';
      updatePotentialScore();
      draw();
    }

    // Only a picked suggestion can be submitted: an empty or half-typed answer never costs the question.
    function select(movie) {
      selected = movie;
      submit.disabled = !movie;
    }

    // While the phone keyboard is up, the poster, input and candidates are fitted into the area above it.
    const view = doc.defaultView;
    const viewport = view && view.visualViewport;
    // iOS can put the keyboard away without blurring the input, so watch the height as well.
    let restingHeight = 0;
    let keyboardSeen = false;
    function fitViewport() {
      if (!viewport || container.dataset.typing !== 'true') return;
      if (viewport.height < restingHeight - 150) keyboardSeen = true;
      else if (keyboardSeen && viewport.height > restingHeight - 60) {
        input.blur?.();
        setTyping(false);
        return;
      }
      container.style.setProperty('--quiz-top', viewport.offsetTop + 'px');
      container.style.setProperty('--quiz-height', viewport.height + 'px');
    }
    function setTyping(on) {
      const active = Boolean(on && viewport && view.matchMedia && view.matchMedia('(pointer: coarse)').matches);
      const was = container.dataset.typing === 'true';
      container.dataset.typing = String(active);
      if (active && !was) {
        restingHeight = viewport.height;
        keyboardSeen = false;
      }
      if (active) fitViewport();
      else if (was) view.scrollTo(0, 0);
    }

    function hideSuggestions() {
      suggestions.hidden = true;
      input.setAttribute('aria-expanded', 'false');
    }

    // Local lists only: one row per film, without the editions and making-ofs a wider search returns.
    function updateSuggestions() {
      const term = input.value.trim();
      const key = normalizeTitle(term);
      suggestions.replaceChildren();
      hideSuggestions();
      if (answered || !key) return;
      // A single character only offers an exact title (『乱』), so the answers cannot be browsed letter by letter.
      const movies = movieSuggestions({ movies: pool }, term)
        .filter(movie => key.length > 1 || movie.rank === 100).slice(0, 8);
      for (const movie of movies) {
        const option = button('posterAnswerSuggestion', '');
        option.setAttribute('role', 'option');
        option.setAttribute('aria-selected', 'false');
        option.append(el('span', '', movie.title));
        if (movie.year) option.append(el('small', '', movie.year));
        option.addEventListener('mousedown', event => event.preventDefault());
        option.addEventListener('click', () => {
          input.value = movie.title;
          select(movie);
          feedback.textContent = '';
          hideSuggestions();
          input.focus();
        });
        suggestions.append(option);
      }
      if (!movies.length) {
        if (key.length < 2) return;
        suggestions.append(el('p', 'posterAnswerSuggestionNote', '候補がありません。言葉を短くしてみてください。'));
      }
      suggestions.hidden = false;
      input.setAttribute('aria-expanded', 'true');
    }

    function renderQuestion() {
      const movie = questions[questionIndex];
      if (picker && questionIndex > 0) {
        picker.remove();
        container.dataset.picking = 'false';
      }
      revealCount = 0;
      wrongCount = 0;
      answered = false;
      mode = MODES[(questionIndex + modeOffset) % MODES.length];
      openTiles = new Set();
      openTiles.add(randomClosedTile());
      zoomPoint = [0.25 + (Number(random()) || 0) * 0.5, 0.2 + (Number(random()) || 0) * 0.45];
      figure.dataset.mode = mode;
      figure.dataset.level = '0';
      figure.dataset.tier = '';
      figure.classList.remove('isShaking');
      effect.replaceChildren();
      figure.dataset.complete = 'false';
      figure.dataset.ready = 'false';
      figure.classList.remove('posterLoadFailed');
      canvas.getContext?.('2d')?.clearRect(0, 0, canvas.width, canvas.height);
      canvas.hidden = false;
      canvas.setAttribute('aria-label', MODE_LABELS[mode] + 'で隠された映画ポスター');
      modeLabel.textContent = MODE_LABELS[mode];
      image.hidden = false;
      image.alt = '';
      image.src = movie.poster;
      feedback.textContent = '';
      feedback.className = 'posterFeedback';
      input.value = '';
      answerReveal.hidden = true;
      answerRevealTitle.textContent = '';
      answerRevealYear.textContent = '';
      suggestions.replaceChildren();
      hideSuggestions();
      input.disabled = false;
      select(null);
      form.hidden = false;
      reveal.hidden = false;
      potentialScore.hidden = false;
      skip.hidden = false;
      next.hidden = true;
      next.textContent = questionIndex === questions.length - 1 ? '結果を見る' : '次の問題';
      updatePotentialScore();
      updateTop();
    }

    function finishQuestion(correct, missed) {
      if (answered) return;
      answered = true;
      input.blur?.();
      setTyping(false);
      const movie = questions[questionIndex];
      const earned = correct ? scoreForAnswer(revealCount, wrongCount) : 0;
      if (correct) correctCount++;
      totalScore += earned;
      outcomes[questionIndex] = { state: correct ? 'correct' : missed ? 'wrong' : 'skip', points: earned, title: movie.title };
      figure.dataset.complete = 'true';
      const tier = scoreTier(earned);
      figure.dataset.tier = tier;
      const stamp = el('div', 'posterStamp');
      stamp.append(el('b', '', correct ? '+' + earned : '0'), el('small', '', { perfect: 'PERFECT', great: 'GREAT', good: 'GOOD', close: 'OK', miss: 'MISS' }[tier]));
      const sparks = { perfect: 36, great: 18, good: 8 }[tier] || 0;
      for (let index = 0; index < sparks; index++) {
        const spark = el('i');
        spark.style.setProperty('--angle', Math.round(index * 360 / sparks) + 'deg');
        spark.style.setProperty('--reach', 110 + (index % 3) * 45 + 'px');
        effect.append(spark);
      }
      effect.append(stamp);
      image.alt = movie.title + 'のポスター';
      feedback.textContent = correct ? '正解 +' + earned + '点' : missed ? '不正解 0点' : 'スキップ 0点';
      feedback.className = 'posterFeedback ' + (correct ? 'isCorrect' : missed ? 'isError' : '');
      modeLabel.textContent = '';
      answerRevealTitle.textContent = movie.title;
      answerRevealYear.textContent = movie.year ? movie.year + '年公開' : '';
      answerReveal.hidden = false;
      form.hidden = true;
      potentialScore.hidden = true;
      hideSuggestions();
      canvas.hidden = true;
      reveal.hidden = true;
      skip.hidden = true;
      next.hidden = false;
      updateTop();
    }

    function showResults() {
      const maxScore = questions.length * POINTS_PER_POSTER;
      const rank = verdictFor(totalScore, maxScore);
      const levelName = level === 'mid' ? '' : LEVELS.find(item => item.id === level).name + ' ';
      const opened = level === 'hard' && totalScore >= ONI_UNLOCK_SCORE && !oniOpen();
      if (opened) openOni();
      const shareText = '映画ポスタークイズ ' + levelName + totalScore + '／' + maxScore + '点\n判定は「' + rankName(rank, level) + '」\n#映画ポスタークイズ #Cinelva\nhttps://cinelva.app/poster-quiz';
      container.replaceChildren();
      const result = el('section', 'posterQuizResult');
      const total = el('p', 'posterQuizResultScore', totalScore + ' / ' + maxScore + ' 点');
      result.dataset.tier = scoreTier(totalScore, maxScore);
      const correct = el('p', 'posterQuizCorrectCount', correctCount + ' / ' + questions.length + ' 問正解');
      const verdict = el('p', 'posterQuizVerdict');
      verdict.prepend(el('small', '', 'あなたの判定'));
      verdict.append(el('span', '', rankName(rank, level)));
      const art = el('img', 'posterQuizRankArt');
      art.alt = '';
      art.width = art.height = 200;
      art.src = rankArt(rank, level);
      const wall = el('ul', 'posterResultWall');
      questions.forEach((movie, index) => {
        const outcome = outcomes[index] || { state: 'skip', points: 0 };
        const item = el('li');
        item.dataset.state = outcome.state;
        item.dataset.tier = scoreTier(outcome.points);
        const thumb = el('img');
        thumb.src = movie.poster;
        thumb.alt = '';
        thumb.loading = 'lazy';
        thumb.referrerPolicy = 'no-referrer';
        const name = el('p', 'posterResultTitle', movie.title);
        if (movie.year) name.append(el('small', '', movie.year));
        item.append(thumb, name, el('span', '', outcome.points > 0 ? '+' + outcome.points : '0'));
        wall.append(item);
      });
      const share = button('posterQuizButton shareButton', '画像でシェア');
      const restart = button('posterQuizTextButton restartButton', 'もう一度遊ぶ');
      const status = el('p', 'posterFeedback');
      status.setAttribute('aria-live', 'polite');
      // The file is prepared up front: iOS only opens the share sheet directly from the tap.
      const card = doc.createElement('canvas');
      const preview = el('img', 'posterShareCard');
      preview.alt = 'シェア用の結果画像';
      let file = null;
      const loaded = image => image.complete && image.naturalWidth > 0;
      const settled = image => loaded(image) ? Promise.resolve() : new Promise(resolve => {
        image.addEventListener('load', resolve, { once: true });
        image.addEventListener('error', resolve, { once: true });
      });
      const render = () => {
        if (!card.getContext || !drawShareCard(card, outcomes, totalScore, maxScore,
          loaded(brandIcon) ? brandIcon : null, loaded(art) ? art : null, level)) return;
        preview.src = card.toDataURL('image/png');
        card.toBlob(blob => {
          if (blob && typeof File === 'function') file = new File([blob], 'cinelva-poster-quiz.png', { type: 'image/png' });
        }, 'image/png');
      };
      // Draw at once so sharing never waits, then again when the photo and mark have arrived.
      render();
      Promise.all([settled(brandIcon), settled(art)]).then(render);
      share.addEventListener('click', async () => {
        try {
          if (file && navigator.canShare?.({ files: [file] })) {
            await navigator.share({ files: [file], text: shareText });
          } else if (preview.src) {
            const link = doc.createElement('a');
            link.href = preview.src;
            link.download = 'cinelva-poster-quiz.png';
            link.click();
            status.textContent = '画像を保存しました。';
          }
        } catch (error) {
          if (!error || error.name !== 'AbortError') status.textContent = '共有できませんでした。画像を長押しして保存してください。';
        }
      });
      restart.addEventListener('click', () => mount(container, candidates, opts));
      const next = el('nav', 'posterQuizNext');
      next.setAttribute('aria-label', '映画をもっと楽しむ');
      next.append(el('h2', '', '映画をもっと楽しむ'));
      [
        ['my-best10.html', '今年のベスト10をつくる', 'assets/quiz/tiles/best10.svg', true],
        ['index.html', '今週末の映画', 'assets/quiz/tiles/calendar.svg'],
        ['discover.html', 'テーマ別の映画', 'assets/quiz/tiles/theme.svg'],
        ['rankings.html', 'ランキング', 'assets/quiz/tiles/ranking.svg'],
      ].forEach(([href, label, image, main]) => {
        const link = el('a', main ? 'posterQuizTile isMain' : 'posterQuizTile', '');
        link.href = href;
        const art = el('span', 'posterQuizTileArt');
        art.style.backgroundImage = 'url(' + image + ')';
        link.append(art, el('span', 'posterQuizTileLabel', label));
        next.append(link);
      });
      result.append(art, verdict, total, correct, wall, preview, share, status, restart, next);
      if (levels) {
        const again = levelPicker();
        again.dataset.replay = 'true';
        again.prepend(el('h2', '', opened ? '鬼が開きました' : '難易度を選んで遊ぶ'));
        restart.replaceWith(again);
      }
      container.append(result);
    }

    input.addEventListener('keydown', event => {
      if (event.key !== 'Enter' || event.isComposing || selected || answered) return;
      event.preventDefault();
      feedback.textContent = '候補からタイトルを選んでください。';
    });
    input.addEventListener('input', () => {
      select(null);
      updateSuggestions();
    });

    reveal.addEventListener('click', () => useHint());
    if (viewport) {
      // One listener pair per container, even after "play again" mounts a new game.
      container.quizFit?.forEach(([type, fn]) => viewport.removeEventListener(type, fn));
      container.quizFit = [['resize', fitViewport], ['scroll', fitViewport]];
      container.quizFit.forEach(([type, fn]) => viewport.addEventListener(type, fn));
    }
    input.addEventListener('focus', () => { loadTitleList(); setTyping(true); });
    input.addEventListener('blur', () => view?.setTimeout(() => { if (doc.activeElement !== input) setTyping(false); }, 150));
    // Tapping these must not close the keyboard first, or the layout moves from under the finger.
    for (const node of [submit, suggestions]) node.addEventListener('mousedown', event => event.preventDefault());
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (answered) return;
      const movie = questions[questionIndex];
      if (!selected) return;
      if (isCorrectChoice(selected, movie)) {
        finishQuestion(true);
        return;
      }
      wrongCount++;
      const left = scoreForAnswer(revealCount, wrongCount);
      if (!left) {
        finishQuestion(false, true);
        return;
      }
      input.value = '';
      select(null);
      hideSuggestions();
      // On iPhone the keyboard stops taking input once the field is cleared under it (seen with Japanese input),
      // and refocusing inside the same tap does not bring it back. Close it, as the keyboard's done key would.
      input.blur?.();
      setTyping(false);
      // Restart the shake on every miss.
      figure.classList.remove('isShaking');
      void figure.offsetWidth;
      figure.classList.add('isShaking');
      updatePotentialScore();
      feedback.textContent = '不正解。もう一度（残り' + left + '点）';
      feedback.className = 'posterFeedback isError';
    });

    next.addEventListener('click', () => {
      questionIndex++;
      if (questionIndex >= questions.length) {
        showResults();
        return;
      }
      renderQuestion();
    });

    skip.addEventListener('click', () => finishQuestion(false));
    image.addEventListener('error', () => {
      figure.classList.add('posterLoadFailed');
      unavailable.hidden = false;
      image.hidden = true;
      canvas.hidden = true;
      reveal.hidden = true;
      skip.hidden = false;
    });
    image.addEventListener('load', () => {
      image.hidden = false;
      unavailable.hidden = true;
      figure.classList.remove('posterLoadFailed');
      figure.dataset.ready = 'true';
      if (!answered) draw();
      loadTitleList();
      prefetchNextPoster();
    });
    renderQuestion();
    return { questions, get score() { return totalScore; }, get correctCount() { return correctCount; } };
  }

  return { POINTS_PER_POSTER, LEVELS, pickQuestions, pickLevelQuestions, rankName, rankArt, normalizeTitle, matchesAnswer, isCorrectChoice, suggestionPool, movieSuggestions, scoreForAnswer, scoreTier, drawShareCard, mount };
});
