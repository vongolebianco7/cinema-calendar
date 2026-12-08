'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const diagnosis = require('../js/house-diagnosis.js');

test('診断は12問と4つの寮を持ち、6つの軸すべてを2問以上で測る', () => {
  assert.equal(diagnosis.QUESTIONS.length, 12);
  for (const axis of diagnosis.AXES) {
    const asked = diagnosis.QUESTIONS.filter(q => q.choices.some(choice => choice.traits[axis] === 2)).length;
    assert.ok(asked >= 2, `${axis} is a main trait in ${asked} questions`);
  }
  assert.deepEqual(diagnosis.RESULTS.map(result => result.id).sort(), ['gryffindor', 'hufflepuff', 'ravenclaw', 'slytherin']);
  assert.ok(diagnosis.QUESTIONS.every(q => q.choices.length >= 3));
});

test('回答から寮と短い理由を安定して返す', () => {
  const answers = diagnosis.QUESTIONS.map(q => q.choices[0].id);
  const first = diagnosis.getResult(answers);
  assert.equal(diagnosis.getResult(answers).id, first.id);
  assert.ok(first.house && first.trait && first.reason);
});

test('4寮すべてに偏りなく到達し、同じ位置のボタンばかりでも1寮に集中しない', () => {
  let seed = 20261209;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  for (const favorite of [null, 0, 1, 2, 3]) {
    const counts = {};
    const total = 20000;
    for (let run = 0; run < total; run++) {
      const answers = diagnosis.QUESTIONS.map(question => question.choices[favorite !== null && random() < 0.55 ? favorite : Math.floor(random() * 4)].id);
      const id = diagnosis.getResult(answers).id;
      counts[id] = (counts[id] || 0) + 1;
    }
    assert.equal(Object.keys(counts).length, 4, `position ${favorite} reaches every house`);
    for (const [id, count] of Object.entries(counts)) {
      const share = count / total;
      if (favorite === null) assert.ok(share >= 0.18 && share <= 0.32, `${id} share ${(share * 100).toFixed(1)}%`);
      else assert.ok(share <= 0.55, `position ${favorite} ${id} share ${(share * 100).toFixed(0)}%`);
    }
  }
});

test('追加した受賞・評価作を診断傾向から推薦し、知名度の高い定番作を避ける', () => {
  assert.ok(diagnosis.MOVIES.length >= 140 && diagnosis.MOVIES.length <= 150);
  assert.equal(new Set(diagnosis.MOVIES.map(movie => movie.id)).size, diagnosis.MOVIES.length);
  const answers = diagnosis.QUESTIONS.map(q => q.choices[1].id);
  const picks = diagnosis.recommendMovies(answers, []);
  assert.equal(picks.length, 3);
  assert.ok(picks.every(movie => /^(ザ・レイド|燃えよドラゴン|惑星ソラリス|ストーカー|生きる|別離|タンポポ|プレイタイム|パーフェクトブルー|千年女優|恐怖の報酬|アギーレ／神の怒り|預言者|カンバセーション…盗聴…|CURE|バーニング|花様年華|燃ゆる女の肖像|オーディション|哭声／コクソン|ロスト・チルドレン|グリーン・ナイト|ダンサー・イン・ザ・ダーク|ONCE ダブリンの街角で)$/.test(movie.title)));
  assert.ok(!picks.some(movie => /タイタニック|ライフ・イズ・ビューティフル|ベイビー・ドライバー/.test(movie.title)));
  assert.equal(new Set(picks.map(movie => movie.id)).size, 3);
  assert.equal(new Set(picks.map(movie => movie.title)).size, 3);
  assert.ok(new Set(picks.map(movie => movie.genre)).size >= 2);
  assert.ok(diagnosis.MOVIES.filter(movie => /spy|espionage|スパイ|諜報/i.test(`${movie.genre} ${movie.title}`)).length < 12);
  assert.equal(diagnosis.FAVORITE_CHOICES.length, 18);
  const [firstRound, secondRound] = diagnosis.createFavoriteRounds(() => 0.5);
  assert.equal(firstRound.length, 9);
  assert.equal(secondRound.length, 9);
  assert.equal(new Set([...firstRound, ...secondRound].map(movie => movie.title)).size, 18);
});

test('2本の好きな映画を推薦から除外し、どちらのジャンルも推薦に反映する', () => {
  const answers = diagnosis.QUESTIONS.map(q => q.choices[1].id);
  const favorites = diagnosis.FAVORITE_CHOICES.slice(0, 2);
  const picks = diagnosis.recommendMovies(answers, [], favorites.map(movie => movie.title));
  assert.equal(picks.length, 3);
  assert.ok(picks.every(movie => !favorites.some(favorite => favorite.id === movie.id)));
  assert.ok(picks.some(movie => favorites.some(favorite => favorite.genre === movie.genre)));
});

test('鑑賞済み指定作品を除外し、同じ3本を繰り返さない', () => {
  const answers = diagnosis.QUESTIONS.map(q => q.choices[2 % q.choices.length].id);
  const first = diagnosis.recommendMovies(answers, []);
  const replaced = diagnosis.recommendMovies(answers, [first[0].id]);
  assert.equal(replaced.length, 3);
  assert.ok(!replaced.some(movie => movie.id === first[0].id));
});

test('film pool gives 1990+, varied recommendations with TMDB posters and fresh favourite choices', () => {
  const fs = require('node:fs');
  const pool = JSON.parse(fs.readFileSync('data/diagnosis-film-pool.json', 'utf8'));
  const fresh = require('node:vm');
  const sandbox = { module: { exports: {} } }; sandbox.exports = sandbox.module.exports;
  fresh.runInNewContext(fs.readFileSync('js/house-diagnosis.js', 'utf8'), sandbox);
  const d = sandbox.module.exports.HouseDiagnosis || sandbox.module.exports;
  assert.equal(d.setFilmPool(pool), true);
  const answers = d.QUESTIONS.map(question => question.choices[0].id);
  const seen = new Set();
  for (let run = 0; run < 12; run++) {
    const picks = d.recommendMovies(d.QUESTIONS.map(question => question.choices[run % question.choices.length].id), [], [run % 2 ? 'インターステラー' : 'ラ・ラ・ランド']);
    const chosen = run % 2 ? 'インターステラー' : 'ラ・ラ・ランド';
    assert.equal(picks.length, 3);
    assert.equal(new Set(picks.map(movie => movie.title)).size, 3, 'three different films');
    assert.ok(picks.every(movie => typeof movie.reason === 'string' && movie.reason.length > 8), 'every pick explains why');
    for (const movie of picks) {
      assert.ok(movie.year >= 1990, `${movie.title} is from 1990 or later`);
      assert.match(movie.poster, /^https:\/\/image\.tmdb\.org\/t\/p\/w\d+\//, `${movie.title} has a poster`);
      assert.notEqual(movie.title, chosen, 'the chosen favourite is not recommended back');
      seen.add(movie.title);
    }
  }
  assert.ok(seen.size >= 10, `recommendations vary between diagnoses (${seen.size} titles over 12 runs)`);
  const first = d.createFavoriteRounds().flat().map(movie => movie.title).sort().join('|');
  let changed = false;
  for (let run = 0; run < 5 && !changed; run++) changed = d.createFavoriteRounds().flat().map(movie => movie.title).sort().join('|') !== first;
  assert.ok(changed, 'favourite choices are a different set each time, not the same 18 reshuffled');
  assert.ok(d.createFavoriteRounds().flat().every(movie => /^https:\/\/image\.tmdb\.org\//.test(movie.poster)));
});

test('recommendations follow logic: related to the chosen favourite, curated for the role, each with a reason', () => {
  const fs = require('node:fs');
  const vm = require('node:vm');
  const pool = JSON.parse(fs.readFileSync('data/diagnosis-film-pool.json', 'utf8'));
  const sandbox = { module: { exports: {} } }; sandbox.exports = sandbox.module.exports;
  vm.runInNewContext(fs.readFileSync('js/house-diagnosis.js', 'utf8'), sandbox);
  const d = sandbox.module.exports.HouseDiagnosis || sandbox.module.exports;
  assert.equal(d.setFilmPool(pool), true);
  const answers = d.QUESTIONS.map(question => question.choices[0].id);
  const relatedTitles = new Set(pool.curated.related['インターステラー'].map(film => film.title));
  for (let run = 0; run < 10; run++) {
    const picks = d.recommendMovies(answers, [], ['インターステラー']);
    const related = picks.filter(movie => movie.reason.startsWith('『インターステラー』が好きなあなたへ'));
    assert.ok(related.length >= 1 && related.every(movie => relatedTitles.has(movie.title)), 'a pick is related to the favourite');
    assert.ok(picks.some(movie => /のあなたに：/.test(movie.reason)), 'a pick is curated for the diagnosed role');
  }
  for (const [role, films] of Object.entries(pool.curated.roles)) assert.ok(films.length >= 3, `${role} has curated films`);
  for (const [title, films] of Object.entries(pool.curated.related)) assert.ok(films.length >= 2 && films.every(film => film.year >= 1990 && film.poster), `${title} related films`);
  // Watched films are not suggested.
  const watchedId = `tmdb-${pool.curated.related['インターステラー'][0].id}`;
  assert.ok(!d.recommendMovies(answers, [watchedId], ['インターステラー']).some(movie => movie.id === watchedId));
});

test('two favourites each get a related film, plus a role pick', () => {
  const fs = require('node:fs');
  const vm = require('node:vm');
  const pool = JSON.parse(fs.readFileSync('data/diagnosis-film-pool.json', 'utf8'));
  const sandbox = { module: { exports: {} } }; sandbox.exports = sandbox.module.exports;
  vm.runInNewContext(fs.readFileSync('js/house-diagnosis.js', 'utf8'), sandbox);
  const d = sandbox.module.exports.HouseDiagnosis || sandbox.module.exports;
  assert.equal(d.setFilmPool(pool), true);
  const pairs = [['借りぐらしのアリエッティ', '君の膵臓をたべたい'], ['インターステラー', 'ラ・ラ・ランド'], ['ゴジラ-1.0', '花束みたいな恋をした']];
  for (const pair of pairs) {
    for (let run = 0; run < 8; run++) {
      const answers = d.QUESTIONS.map(question => question.choices[(run + question.prompt.length) % question.choices.length].id);
      const picks = d.recommendMovies(answers, [], pair);
      assert.equal(picks.length, 3);
      for (const title of pair) {
        const allowed = new Set((pool.curated.related[title] || []).map(film => film.title));
        assert.ok(allowed.size >= 2, `${title} has curated related films`);
        assert.ok(picks.some(movie => movie.reason.startsWith(`『${title}』が好きなあなたへ`) && allowed.has(movie.title)), `a pick relates to ${title}`);
      }
    }
  }
});

test('curated related films cover 80+ favourites', () => {
  const fs = require('node:fs');
  const pool = JSON.parse(fs.readFileSync('data/diagnosis-film-pool.json', 'utf8'));
  assert.ok(Object.keys(pool.curated.related).length >= 80);
  const favoriteTitles = new Set(pool.favorites.map(film => film.title));
  for (const title of Object.keys(pool.curated.related)) assert.ok(favoriteTitles.has(title), `${title} is offered as a favourite choice`);
});
