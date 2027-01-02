'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const window={};vm.runInNewContext(fs.readFileSync('js/cinelva-movie-identity.js','utf8'),{window,URL,Map,Set,WeakMap,WeakSet});
const links=(m,id=1)=>window.CinelvaMovieIdentity.letterboxdLink(m,id)+window.CinelvaMovieIdentity.rottenTomatoesLink(m);
const RT=/rottentomatoes\.com\/search\?search=/;
test('details link to Letterboxd by TMDB id and never print a score from another site',()=>{
  const html=links({title:'グラッツィア',original_title:'La grazia',countries:['Italy']},1397364);
  assert.match(html,/href="https:\/\/letterboxd\.com\/tmdb\/1397364\/">Letterboxd ↗/);assert.match(html,/search=La%20grazia">Rotten Tomatoes ↗/);
  assert.doesNotMatch(html,/%<|★/);assert.equal(links({title:'x'},0),'');
});
test('Rotten Tomatoes is offered only for foreign films it can find by a Latin-script title',()=>{
  for(const m of [{title:'VIVANT',original_title:'VIVANT',countries:['Japan']},{title:'VIVANT',original_title:'VIVANT'},{title:'コロニー',original_title:'군체',countries:['South Korea']},{title:'A',original_title:'Tokyo',original_language:'ja'},{title:'BYE',original_title:'BYE 探偵'}])assert.doesNotMatch(links(m),RT);
  assert.match(links({title:'Y2K',original_title:'Y2K',countries:['United States of America']}),RT);
  assert.match(links({title:'x',original_title:'"><b>\'Amélie'}),/search=%22%3E%3Cb%3E%27Am%C3%A9lie"/);
});
test('both detail screens use the shared links',()=>{for(const f of ['index.html','search.html'])assert.match(fs.readFileSync(f,'utf8'),/letterboxdLink[^]{0,600}themoviedb[^]{0,300}rottenTomatoesLink/);});
test('each review site has its own pale colour on both detail screens',()=>{for(const f of ['index.html','search.html'])for(const site of ['filmarks.com','letterboxd.com','themoviedb.org','rottentomatoes.com'])assert.ok(fs.readFileSync(f,'utf8').includes(`.detailExtLinks a[href*="${site}"]{background:color-mix(`),`${f} ${site}`);});
