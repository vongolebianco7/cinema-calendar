'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const quiz = require('../js/cinelva-poster-quiz.js');
const diagnosis = require('../js/house-diagnosis.js');

test('ポスタークイズは古い画面部品を再利用しないようHTMLを再検証し、実行部品とカタログを版指定する', () => {
  const html = fs.readFileSync(path.join(__dirname, '../poster-quiz.html'), 'utf8');
  const headers = fs.readFileSync(path.join(__dirname, '../_headers'), 'utf8');
  assert.match(html, /cinelva-poster-quiz\.js\?v=20270101-levels/);
  assert.match(html, /poster-quiz-catalog\.json\?v=20261215-years/);
  assert.match(html, /\.posterCanvas/);
  assert.match(html, /cache:"no-cache"/);
  assert.match(headers, /\/poster-quiz\.html\n\s+Cache-Control: no-cache, must-revalidate/);
  assert.match(headers, /\/poster-quiz\n\s+Cache-Control: no-cache, must-revalidate/);
});

test('既存TMDBポスターから重複なく問題を選ぶ', () => {
  const questions = quiz.pickQuestions(diagnosis.FAVORITE_CHOICES, 5, () => 0.4);
  assert.equal(questions.length, 5);
  assert.equal(new Set(questions.map(movie => movie.tmdbId)).size, 5);
  assert.ok(questions.every(movie => movie.poster.startsWith('https://image.tmdb.org/t/p/')));
});

test('タイトル判定は全角・半角や空白の違いを吸収する', () => {
  assert.equal(quiz.matchesAnswer('トップガン　マーヴェリック', diagnosis.FAVORITE_CHOICES.find(movie => movie.title === 'トップガン マーヴェリック')), true);
  assert.equal(quiz.matchesAnswer('Top Gun: Maverick', diagnosis.FAVORITE_CHOICES.find(movie => movie.title === 'トップガン マーヴェリック')), true);
  assert.equal(quiz.matchesAnswer('   ', diagnosis.FAVORITE_CHOICES[0]), false);
  assert.equal(quiz.matchesAnswer('別の映画', diagnosis.FAVORITE_CHOICES[0]), false);
});

test('候補検索はクイズ外の映画も含め、邦題・原題で絞り込む', () => {
  const payload = {
    movies: [
      { id: 999, title: 'デューン 砂の惑星 PART2', original_title: 'Dune: Part Two', year: '2024' },
      { id: 1999, title: 'DUNE/デューン 砂の惑星 PART2', original_title: 'Dune: Part Two', year: '2024' }
    ],
    external: [{ id: 1000, title: 'ゴッドファーザー', original_title: 'The Godfather', year: '1972' }]
  };
  assert.deepEqual(quiz.movieSuggestions(payload, 'Dune').map(movie => movie.title), ['デューン 砂の惑星 PART2']);
  assert.equal(quiz.movieSuggestions(payload, 'Dune').length, 1);
  assert.equal(quiz.movieSuggestions({ movies: [{ tmdbId: 85, title: 'レイダース／失われたアーク《聖櫃》', year: '1981' }] }, 'インディジョーンズ').length, 1);
  assert.deepEqual(quiz.movieSuggestions(payload, '砂の惑星').map(movie => movie.title), ['デューン 砂の惑星 PART2']);
  assert.deepEqual(quiz.movieSuggestions(payload, 'godfather').map(movie => movie.title), ['ゴッドファーザー']);
});
test('ポスター公開回数と誤答数に応じて得点を減らし、0点を下回らない', () => {
  assert.equal(quiz.scoreForAnswer(0, 0), 10);
  assert.equal(quiz.scoreForAnswer(1, 0), 9);
  assert.equal(quiz.scoreForAnswer(4, 0), 6);
  assert.equal(quiz.scoreForAnswer(9, 0), 1);
  assert.equal(quiz.scoreForAnswer(0, 1), 7);
  assert.equal(quiz.scoreForAnswer(2, 1), 5);
  assert.equal(quiz.scoreForAnswer(9, 9), 0);
});

test('カタログから重複なしのランダムな10問を選ぶ', () => {
  const catalog = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/poster-quiz-catalog.json'), 'utf8'));
  const first = quiz.pickQuestions(catalog.questions, 10, () => 0.2);
  const second = quiz.pickQuestions(catalog.questions, 10, () => 0.8);
  assert.equal(first.length, 10);
  assert.equal(new Set(first.map(movie => movie.tmdbId)).size, 10);
  assert.notDeepEqual(first.map(movie => movie.tmdbId), second.map(movie => movie.tmdbId));
});

test('出題作は1980年以降の評価が高い有名作500本で、ジャンプのアニメ映画を含まない', () => {
  const catalog = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/poster-quiz-catalog.json'), 'utf8'));
  assert.equal(catalog.questions.length, 500);
  assert.equal(catalog.selection.total, catalog.questions.length);
  assert.equal(new Set(catalog.questions.map(movie => movie.tmdbId)).size, catalog.questions.length);
  assert.ok(catalog.questions.every(movie => movie.title && movie.poster.startsWith('https://image.tmdb.org/t/p/')));
  assert.ok(catalog.questions.every(movie => Number(movie.year) >= 1980));
  assert.ok(catalog.questions.every(movie => movie.voteAverage >= 6.3));
  assert.ok(catalog.questions.every(movie => movie.japanGross >= 10 || movie.voteCount >= (movie.market === '邦画' ? 150 : 3000)));
  assert.ok(!catalog.questions.some(movie => movie.animation && /ONE PIECE|ドラゴンボール|NARUTO|銀魂|呪術廻戦|鬼滅|ハイキュー|SLAM DUNK/i.test(movie.title)));
});

test('E.T.のように一致させにくい題名も、表記ゆれ・かな違い・軽い打ち間違いで候補に出て、完全一致が先頭に並ぶ', () => {
  const quiz = require('../js/cinelva-poster-quiz.js');
  const payload = { movies: [
    { tmdbId: 1, title: 'セット', year: '2000' },
    { tmdbId: 601, title: 'E.T.', original_title: 'E.T. the Extra-Terrestrial', year: '1982', votes: 100 },
    { tmdbId: 2, title: 'スター・ウォーズ', year: '1977' },
    { tmdbId: 3, title: 'インターステラー', year: '2014' }
  ] };
  for (const query of ['ET', 'e.t', 'E.T.', 'イーティー']) {
    const hit = quiz.movieSuggestions(payload, query).find(movie => movie.title === 'E.T.');
    assert.ok(hit, `"${query}" finds E.T.`);
  }
  assert.equal(quiz.movieSuggestions(payload, 'et')[0].title, 'E.T.');
  assert.ok(quiz.movieSuggestions(payload, 'すたーうおーず').some(movie => movie.title === 'スター・ウォーズ'));
  assert.ok(quiz.movieSuggestions(payload, 'インターステラ').some(movie => movie.title === 'インターステラー'));
  assert.ok(quiz.movieSuggestions(payload, 'インタステラー').some(movie => movie.title === 'インターステラー'), 'one missing character is tolerated');
  assert.equal(quiz.movieSuggestions(payload, 'ゴジラ').length, 0);
});

test('回答前のぼかしポスターは長押し・ドラッグで元画像が見えない', () => {
  const html = fs.readFileSync(path.join(__dirname, '../poster-quiz.html'), 'utf8');
  const script = fs.readFileSync(path.join(__dirname, '../js/cinelva-poster-quiz.js'), 'utf8');
  // The blurred <img> is not hit-testable until the question is complete, so iOS long-press cannot preview it.
  assert.match(html, /\.posterFrame:not\(\[data-complete="true"\]\) \.posterImage\{pointer-events:none;opacity:0\}/);
  assert.match(html, /\.posterFrame\{[^}]*-webkit-touch-callout:none;-webkit-user-select:none;user-select:none\}/);
  assert.match(html, /\.posterImage\{-webkit-touch-callout:none;-webkit-user-drag:none;user-select:none\}/);
  assert.match(script, /image\.draggable = false/);
  assert.match(script, /addEventListener\('contextmenu'[^\n]*dataset\.complete !== 'true'/);
  assert.match(script, /addEventListener\('dragstart'[^\n]*dataset\.complete !== 'true'/);
});

test('候補から選んだ作品はTMDB IDで判定し、略した題名でも正解にできる', () => {
  const catalog = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/poster-quiz-catalog.json'), 'utf8')).questions;
  for (const query of ['帝国の逆襲', 'スターウォーズ 帝国の逆襲', 'フォレスト・ガンプ', 'すずめの戸締まり']) {
    const [choice] = quiz.movieSuggestions({ movies: catalog }, query);
    assert.ok(choice, query);
    assert.equal(quiz.isCorrectChoice(choice, catalog.find(movie => movie.tmdbId === choice.id)), true, query);
  }
  const movie = catalog[0];
  assert.equal(quiz.isCorrectChoice({ id: movie.tmdbId, title: '別表記の題名' }, movie), true);
  assert.equal(quiz.isCorrectChoice({ id: movie.tmdbId + 1, title: '別の映画' }, movie), false);
  assert.equal(quiz.isCorrectChoice(null, movie), false);
});

test('候補は出題作以外も含み、しっかり一致する作品があれば打ち間違い候補は混ぜない', () => {
  const script = fs.readFileSync(path.join(__dirname, '../js/cinelva-poster-quiz.js'), 'utf8');
  assert.doesNotMatch(script, /api\/movies|backend\.json/);
  const rows = [{ tmdbId: 1, title: 'エイリアン2', year: '1986' }, { tmdbId: 2, title: 'エイリアス', year: '2000' }];
  assert.deepEqual(quiz.movieSuggestions({ movies: rows }, 'エイリアン').map(movie => movie.id), [1]);
});

test('候補はランキングの作品も含めて作品ごとに1件で、略した題名は出題作が先頭に来る', () => {
  const read = name => JSON.parse(fs.readFileSync(path.join(__dirname, '../data', name), 'utf8'));
  const catalog = read('poster-quiz-catalog.json').questions;
  const pool = quiz.suggestionPool(catalog, read('poster-quiz-titles.json'));
  assert.ok(pool.length > 4000);
  assert.equal(new Set(pool.map(movie => movie.tmdbId)).size, pool.length);
  assert.equal(quiz.movieSuggestions({ movies: pool }, '七人の侍')[0].title, '七人の侍');
  for (const query of ['帝国の逆襲', 'フォレスト・ガンプ', 'すずめの戸締まり']) {
    const [choice] = quiz.movieSuggestions({ movies: pool }, query);
    assert.ok(catalog.some(movie => movie.tmdbId === choice.id), query);
  }
});

test('英字の題名はカタカナの読みや打ち間違いでも候補に出る', () => {
  const read = name => JSON.parse(fs.readFileSync(path.join(__dirname, '../data', name), 'utf8'));
  const catalog = read('poster-quiz-catalog.json').questions;
  const pool = quiz.suggestionPool(catalog, read('poster-quiz-titles.json'));
  for (const [query, id] of [['ゴースオインザシェル', 9323], ['ゴーストインザシェル', 9323], ['こうかく', 9323], ['アキラ', 149],
    ['パーフェクトブルー', 10494], ['プラダを着た悪魔', 350], ['ローガン', 263115], ['テネット', 577922]]) {
    assert.ok(quiz.movieSuggestions({ movies: pool }, query).slice(0, 8).some(movie => movie.id === id), query);
  }
  // Every quiz title in Latin letters only must be reachable from a Japanese keyboard.
  for (const movie of catalog.filter(item => /^[\x00-\x7f]+$/.test(item.title) || item.title.startsWith('GHOST'))) {
    assert.ok(quiz.isCorrectChoice({ id: movie.tmdbId }, movie));
  }
});

test('ヒントは3方式で、不正解は獲得できる点が3点減って答え直せる', () => {
  const script = fs.readFileSync(path.join(__dirname, '../js/cinelva-poster-quiz.js'), 'utf8');
  assert.match(script, /const MODES = \['mosaic', 'zoom', 'tiles'\]/);
  assert.match(script, /const WRONG_PENALTY = 3;/);
  assert.match(script, /wrong \* WRONG_PENALTY/);
});

test('入力中はポスターと候補をキーボードより上に収める', () => {
  const html = fs.readFileSync(path.join(__dirname, '../poster-quiz.html'), 'utf8');
  const script = fs.readFileSync(path.join(__dirname, '../js/cinelva-poster-quiz.js'), 'utf8');
  assert.match(html, /\.posterQuiz\[data-typing="true"\]\{position:fixed/);
  assert.match(script, /visualViewport/);
});

test('シェア画像にはポスターを描かず、0点の作品名も薄いグレーで載せる', () => {
  const script = fs.readFileSync(path.join(__dirname, '../js/cinelva-poster-quiz.js'), 'utf8');
  const card = script.slice(script.indexOf('function drawShareCard'), script.indexOf('function mount'));
  assert.doesNotMatch(card, /\.poster/);
  assert.match(card, /item\.title \|\| '—'/);
  assert.match(card, /item\.state === 'correct' \? ink : '#a3a19a'/);
  assert.match(script, /title: movie\.title \}/);
  assert.deepEqual(card.match(/drawImage\([^,]+/g), ['drawImage(art', 'drawImage(icon']);
  assert.match(script, /files: \[file\]/);
});

test('演出は点数で5段階に変わる', () => {
  assert.deepEqual([10, 8, 5, 2, 0].map(points => quiz.scoreTier(points)), ['perfect', 'great', 'good', 'close', 'miss']);
  assert.equal(quiz.scoreTier(72, 100), 'great');
});

test('中級は元の500作のままで、上級は新しい6作と元の4作、鬼と初級はそれぞれの作品だけから出る', () => {
  const read = name => JSON.parse(fs.readFileSync(path.join(__dirname, '../data', name), 'utf8'));
  const films = read('poster-quiz-catalog.json').questions;
  const levels = read('poster-quiz-levels.json');
  const base = new Set(films.map(movie => movie.tmdbId));
  const extras = [...levels.hard_extra, ...levels.oni_extra];
  assert.equal(levels.hard_extra.length, 300);
  assert.equal(levels.oni_extra.length, 192);
  assert.equal(new Set(extras.map(movie => movie.tmdbId)).size, 492);
  assert.ok(extras.every(movie => !base.has(movie.tmdbId) && !movie.adult && /^\d{4}$/.test(movie.year)));
  assert.ok([...levels.easy, ...levels.oni].every(id => base.has(id)));
  const fixed = () => 0.37;
  assert.deepEqual(quiz.pickLevelQuestions('mid', films, levels, 10, fixed), quiz.pickQuestions(films, 10, fixed));
  for (let round = 0; round < 40; round++) {
    const hard = quiz.pickLevelQuestions('hard', films, levels, 10);
    assert.equal(new Set(hard.map(movie => movie.tmdbId)).size, 10);
    assert.equal(hard.filter(movie => !base.has(movie.tmdbId)).length, 6);
    assert.ok(hard.every(movie => !levels.easy.includes(movie.tmdbId)));
    assert.ok(quiz.pickLevelQuestions('easy', films, levels, 10).every(movie => levels.easy.includes(movie.tmdbId)));
    const oni = new Set([...levels.oni, ...levels.oni_extra.map(movie => movie.tmdbId)]);
    assert.ok(quiz.pickLevelQuestions('oni', films, levels, 10).every(movie => oni.has(movie.tmdbId)));
  }
});

test('段階ごとに11種類の判定と絵があり、名前は重ならない', () => {
  const ranks = ['SSS', 'SS', 'S', 'A', 'HEIST', 'B', 'PIRATE', 'C', 'D', 'NEWHAND', 'E'];
  const names = quiz.LEVELS.flatMap(level => ranks.map(rank => quiz.rankName(rank, level.id)));
  assert.equal(new Set(names).size, 44);
  assert.ok(names.every(Boolean));
  assert.equal(quiz.rankArt('SSS', 'mid'), 'assets/quiz/ranks/sss.svg?v=13');
  for (const level of quiz.LEVELS) for (const rank of ranks) assert.ok(fs.existsSync(path.join(__dirname, '..', quiz.rankArt(rank, level.id).split('?')[0])));
});
