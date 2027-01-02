'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const window={};vm.runInNewContext(fs.readFileSync('js/cinelva-movie-identity.js','utf8'),{window,URL,Map,Set,WeakMap,WeakSet});
const names=list=>[...window.CinelvaMovieIdentity.genreNames(list)];
test('genres read as a Japanese film fan would say them',()=>{
  assert.deepEqual(names(['履歴','ドラマ','謎']),['歴史','ドラマ','ミステリー']);assert.deepEqual(names([{id:37,name:'西洋'}]),['西部劇']);
  assert.deepEqual(names(['謎','ミステリー']),['ミステリー']);assert.deepEqual(names(['History']),['History']);assert.deepEqual(names(undefined),[]);
});
test('every place that prints genres uses the corrected words',()=>{
  assert.equal(fs.readFileSync('index.html','utf8').match(/genreNames\?\.\(m\.genres\)/g).length,2);
  const search=fs.readFileSync('search.html','utf8');assert.match(search,/row\('ジャンル',join\(\(window\.CinelvaMovieIdentity\?\.genreNames/);assert.match(search,/genreNames\?\.\(shared\)/);
  assert.match(fs.readFileSync('scripts/build-movie-pages.cjs','utf8'),/work\.genres\.map\(g => GENRE_WORDS\[g\] \|\| g\)/);
});
test('viewing records count history, mystery and crime films',()=>{
  const {classifyGenres}=require('../js/cinelva-insights.js');
  assert.deepEqual(classifyGenres(['履歴','謎','犯罪']).genres,classifyGenres([36,9648,80]).genres);assert.equal(classifyGenres(['履歴']).genres.length,1);
});
