'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {availabilityLite,availabilityTags,availabilityCards}=require('../scripts/build-lite-data.cjs');
const {decodeTags}=require('../js/cinelva-shared-json.js');
const lite=availabilityLite(JSON.parse(fs.readFileSync(path.join(__dirname,'..','data/availability.json'),'utf8')));
const KINDS=['flatrate','free','ads','rent','buy','services'],filled=value=>Array.isArray(value)&&value.length?value:[];
test('the small provider file restores every provider and never makes data look newer',()=>{
 const decoded=decodeTags(JSON.parse(JSON.stringify(availabilityTags(lite))));
 assert.deepEqual(Object.keys(decoded.movies).sort(),Object.keys(lite.movies).sort());
 for(const [id,entry] of Object.entries(lite.movies)){
  const got=decoded.movies[id];
  for(const kind of KINDS)assert.deepEqual(filled(got[kind]),filled(entry[kind]),id+' '+kind);
  if(entry.checked_at){const late=Date.parse(entry.checked_at)-Date.parse(got.checked_at);assert.ok(late>=0&&late<36e5,id);}
 }
});
test('head and rest together hold each title once, with its name and artwork',()=>{
 const {head,rest}=availabilityCards(lite);
 assert.equal(Object.keys(head).length+Object.keys(rest).length,Object.keys(lite.movies).length);
 for(const [id,entry] of Object.entries(lite.movies)){
  const card=head[id]||rest[id];assert.equal(card[0],entry.title||'');
  if(entry.poster)assert.equal(/^https?:/.test(card[1])?card[1]:'https://image.tmdb.org/t/p/w500/'+card[1],entry.poster);
 }
});
test('the small provider file stays small',()=>{
 const size=require('node:zlib').gzipSync(JSON.stringify(availabilityTags(lite))).length;
 assert.ok(size<250000,'availability-tags.json is '+size+' bytes gzipped');
});
test('the records page holds the place of the backup prompt',()=>{
 const html=fs.readFileSync(path.join(__dirname,'..','my-cinelva/index.html'),'utf8');
 assert.ok(html.indexOf('id="recordSafetySlot"')>0&&html.indexOf('id="recordSafetySlot"')<html.indexOf('<nav class="tabs"'));
});
