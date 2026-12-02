'use strict';
// 上映方式ガイドの追加タブ（上映中・料金・用語・座席）のロジック。
const assert = require('node:assert/strict');
const test = require('node:test');
const V7 = require('../js/screening-model-v7.js');
const G = require('../js/cinelva-format-guide.js');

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
