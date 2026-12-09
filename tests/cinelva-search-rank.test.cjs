const test=require('node:test'),assert=require('node:assert/strict'),R=require('../js/cinelva-search-rank.js');
const film=(id,title,date,votes)=>({id,title,date,votes});
R.setData({nowShowing:[{id:9,popularity:10}],local:[]});
test('now showing first, then popularity',()=>{
 assert.deepEqual(R.sort([film(1,'夜の町','2001-01-01',50),film(2,'町の灯','1931-01-01',900),film(9,'町工場','2026-12-01',1)],'町').map(m=>m.id),[9,2,1]);
});
test('a series stays together, newest first',()=>{
 const rows=[film(1,'DUNE/デューン 砂の惑星','2021-10-15',9000),film(2,'デューン 砂の惑星PART2','2024-03-15',5000),film(3,'デューン 砂の惑星PART3','2026-12-18',0),film(4,'デューン/砂の惑星の記録','1990-01-01',3)];
 assert.deepEqual(R.sort(rows,'デューン').slice(0,3).map(m=>m.id),[3,2,1]);
 const toys=[film(1,'トイ・ストーリー','1996-03-23',900),film(4,'トイ・ストーリー4','2019-07-12',400),film(2,'トイ・ストーリー2','2000-03-11',500)];
 assert.deepEqual(R.sort(toys,'といすとーりー').map(m=>m.id),[4,2,1]);
});
test('title matches stay above unrelated rows',()=>{
 assert.deepEqual(R.sort([film(1,'無関係','2000-01-01',9999),film(2,'ゴジラ-1.0','2023-11-03',100)],'ゴジラ').map(m=>m.id),[2,1]);
});
test('exact voicing ranks above a voicing-insensitive match',()=>{
 assert.deepEqual(R.sort([film(1,'バック・トゥ・ザ・フューチャー','1985-01-01',9999),film(2,'ドゥームズデイ','2026-12-18',0)],'ドゥ').map(m=>m.id),[2,1]);
});

require('node:test')('a re-release date does not reorder a series', () => {
  const R = require('../js/cinelva-search-rank.js');
  R.setData({ local: [{ id: 1, title: 'DUNE/デューン 砂の惑星', release_date: '2021-10-15' }, { id: 2, title: 'デューン 砂の惑星PART2', release_date: '2024-03-08' }] });
  const rows = [{ id: 1, title: 'DUNE/デューン 砂の惑星', date: '2026-11-02' }, { id: 2, title: 'デューン 砂の惑星PART2', date: '2024-03-15' }];
  require('node:assert/strict').deepEqual(R.sort(rows, 'デューン').map(m => m.id), [2, 1]);
});
