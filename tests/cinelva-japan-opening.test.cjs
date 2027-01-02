'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const window={};vm.runInNewContext(fs.readFileSync('js/cinelva-movie-identity.js','utf8'),{window,URL,Map,Set,WeakMap,WeakSet});
const {movieReleaseDate,releaseDateLabel,eventDateLabel,eventDateText}=window.CinelvaMovieIdentity;
const jp=(...rows)=>({results:[{iso_3166_1:'US',release_dates:[{type:2,release_date:'2025-12-05T00:00:00.000Z'}]},{iso_3166_1:'JP',release_dates:rows.map(([date,type,note=''])=>({type,note,release_date:date+'T00:00:00.000Z'}))}]});
const world={event:'catalog',release_date:'2025-12-05',release_date_source:'tmdb_primary'};
test('the Japanese opening wins over the first opening anywhere',()=>{
  const m={...world,release_dates:jp(['2026-12-25',3])};
  assert.equal(movieReleaseDate(m),'2026-12-25');assert.equal(eventDateLabel(m),'日本公開日');assert.equal(eventDateText(m),'2026年12月25日');
});
test('a festival showing or a later reissue is not the Japanese opening',()=>{
  assert.equal(movieReleaseDate({...world,release_dates:jp(['2024-06-14',3,'4K'],['2004-10-25',1],['2005-01-29',3])}),'2005-01-29');
});
test('without a Japanese date the overseas one is named for what it is',()=>{
  for(const m of [world,{...world,release_dates:jp(['2025-10-30',1])}]){assert.equal(releaseDateLabel(m),'最初の公開日');assert.equal(movieReleaseDate(m),'2025-12-05');}
  assert.equal(releaseDateLabel({year:2010}),'公開年');assert.equal(releaseDateLabel({...world,jp_release_date:'2026-01-09'}),'日本公開日');
});
