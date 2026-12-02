'use strict';
// 上映方式ガイドの追加タブ（上映中・診断・料金・用語）の判定ロジック。
const assert = require('node:assert/strict');
const test = require('node:test');
const V7 = require('../js/screening-model-v7.js');
const G = require('../js/cinelva-format-guide.js');

test('診断: アニメには4DX/MX4Dを出さない', () => {
  const r = G.diagnose({ genre: 'anime', want: 'body', imax: 'no', sick: 'no' });
  assert.ok(!r.ranked.some(x => x.key === 'motion'));
  assert.match(r.excluded.motion, /アニメ/);
});

test('診断: IMAX向けの撮影でなければIMAXをすすめない', () => {
  const r = G.diagnose({ genre: 'action', want: 'screen', imax: 'no', sick: 'no' });
  assert.ok(!r.ranked.some(x => x.key === 'imax'));
  assert.match(r.excluded.imax, /拡大上映/);
});

test('診断: IMAX撮影の大作で大画面重視ならIMAX', () => {
  assert.equal(G.diagnose({ genre: 'action', want: 'screen', imax: 'yes', sick: 'no' }).best.key, 'imax');
});

test('診断: 酔いやすい人には4DX/MX4Dを出さない・料金重視は通常上映', () => {
  assert.ok(!G.diagnose({ genre: 'action', want: 'body', imax: 'yes', sick: 'yes' }).ranked.some(x => x.key === 'motion'));
  assert.equal(G.diagnose({ genre: 'drama', want: 'budget', imax: 'no', sick: 'no' }).best.key, 'standard');
  assert.equal(G.diagnose({ genre: 'horror', want: 'picture', imax: 'no', sick: 'no' }).best.key, 'dolby_cinema');
});

test('診断: どの回答の組み合わせでも結果が1つ出る', () => {
  const opts = G.QUIZ.map(q => q.options.map(o => o[0]));
  let n = 0;
  for (const genre of opts[0]) for (const want of opts[1]) for (const imax of opts[2]) for (const sick of opts[3]) {
    const r = G.diagnose({ genre, want, imax, sick });
    assert.ok(r.best && G.QUIZ && r.best.name, `${genre}/${want}/${imax}/${sick}`);
    if (genre === 'anime') assert.notEqual(r.best.key, 'motion');
    if (imax === 'no') assert.notEqual(r.best.key, 'imax');
    n++;
  }
  assert.equal(n, 100);
});

test('上映中: IMAX撮影・拡大上映・未確認を分けて、根拠をチップで出す', () => {
  const db = {
    default: {}, title_fixtures: {},
    films: {
      '1': { imax_camera: 'imax_film', imax_expanded_ratio: 'mixed', filmed_for_imax: true, imax_dmr_only: false },
      '2': { imax_camera: 'none', imax_dmr_only: true, filmed_for_imax: false, dolby_vision_master: true }
    },
    live_formats: { titles: { 'imax作品': { formats: ['imax'], theaters: 2 }, '拡大作品': { formats: ['imax'], theaters: 2 }, '未確認作品': { formats: ['imax', '4dx'], theaters: 3 } } }
  };
  const movies = [
    { id: 1, tmdbId: 1, title: 'IMAX作品', overview: '宇宙の戦い', popularity: 5 },
    { id: 2, tmdbId: 2, title: '拡大作品', overview: '都市の戦い', popularity: 9 },
    { id: 3, tmdbId: 3, title: '未確認作品', overview: '日常', popularity: 1 },
    { id: 4, tmdbId: 4, title: '何もない作品', overview: '会話' }
  ];
  const g = G.classifyNowPlaying(movies, db, V7);
  assert.deepEqual(g.imaxWorth.map(x => x.movie.title), ['IMAX作品']);
  assert.deepEqual(g.imaxUpscaled.map(x => x.movie.title), ['拡大作品']);
  assert.deepEqual(g.imaxUnknown.map(x => x.movie.title), ['未確認作品']);
  assert.deepEqual(g.dolby.map(x => x.movie.title), ['拡大作品']);
  assert.deepEqual(g.body.map(x => x.movie.title), ['未確認作品']);
  assert.ok(g.imaxWorth[0].chips.includes('IMAXフィルムカメラ撮影'));
  assert.ok(g.imaxUpscaled[0].chips.includes('通常画面の拡大上映'));
  assert.notEqual(g.imaxUpscaled[0].best.key, 'imax', '拡大上映のIMAXは一押しにしない');
});

test('料金: 割引料金にも追加料金を足した幅を出す', () => {
  assert.deepEqual(G.priceRange('service', 'imax'), { min: 1800, max: 2200 });
  assert.deepEqual(G.priceRange('general', '4dx'), { min: 3000, max: 3400 });
  for (const s of G.SURCHARGES) assert.ok(s.min > 0 && s.max >= s.min, s.name);
});

test('用語と座席: 主要な用語と5方式の座席ガイドがある', () => {
  const terms = G.GLOSSARY.map(x => x[0]).join(' ');
  for (const t of ['拡大上映', 'Filmed for IMAX', 'IMAX GT', 'Dolby Atmos', '4DX', 'MX4D', 'ScreenX', 'TCX', 'ULTIRA', 'BESTIA', 'HFR']) assert.match(terms, new RegExp(t));
  assert.deepEqual(G.SEATS.map(s => s.key).sort(), ['dolby_cinema', 'imax', 'motion', 'screenx', 'standard']);
  for (const s of G.SEATS) assert.ok(s.rows[0] < s.rows[1] && s.cols[0] < s.cols[1]);
});
