'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {notStreaming,addRating,KEEP,SHORTEST}=require('../scripts/theme-streaming.cjs');
const filler=Object.fromEntries(Array.from({length:6000},(_,i)=>[900000+i,{flatrate:['Netflix']}]));
const films=(from,n)=>Array.from({length:n},(_,i)=>({tmdbId:from+i,score:i}));
test('a film no service offers leaves the themes; streamed, free and rental films stay',()=>{
 const shelf=[...films(900000,30),{tmdbId:1},{tmdbId:2},{tmdbId:3},{tmdbId:4}],movies={...filler,2:{rent:['Apple TV Store']},3:{ads:['x']},4:{flatrate:[],rent:[]}};
 assert.deepEqual(notStreaming({features:{a:shelf}},{movies:[{id:5},{id:900001}]},{movies}),[1,4,5]);
});
test('Ghibli, Kitano and Itami stay although nobody streams them',()=>{
 const kept=[...KEEP].map(tmdbId=>({tmdbId}));
 assert.deepEqual(notStreaming({features:{ghibli:[{tmdbId:129}],a:[...films(900000,30),{tmdbId:129},...kept]}},null,{movies:filler}),[]);
});
test('a theme keeps at least twenty films, best rated first, and a broken availability file hides nothing',()=>{
 const shelf=films(1,40),off=notStreaming({features:{a:shelf}},null,{movies:filler});
 assert.equal(shelf.length-off.length,SHORTEST);assert.ok(!off.includes(40)&&off.includes(1));
 assert.deepEqual(notStreaming({features:{a:shelf}},null,{movies:{}}),[]);assert.deepEqual(notStreaming({features:{a:shelf}},null,null),[]);
});
test('with the real files every theme still has twenty films and the page applies the list',()=>{
 const read=name=>JSON.parse(fs.readFileSync(`data/${name}.json`,'utf8')),features=read('discover-features');
 const off=new Set(notStreaming(features,read('discover-catalog'),read('availability')));
 for(const [name,list] of Object.entries(features.features))assert.ok(list.filter(m=>!off.has(m.tmdbId)).length>=20,name);
 const html=fs.readFileSync('discover.html','utf8');
 assert.match(html,/themeHidden\.has\(String\(m\.tmdbId\|\|m\.id\)\)&&!isNowInTheaters\(m\)/);
});
test('every film a theme shows has a rating',()=>{
 const read=name=>JSON.parse(fs.readFileSync(`data/${name}.json`,'utf8')),features=read('discover-features'),availability=read('availability');
 const off=new Set(notStreaming(features,read('discover-catalog'),availability));
 const bare=Object.values(features.features).flat().filter(m=>!off.has(m.tmdbId)).map(m=>addRating({...m},availability)).filter(m=>!Number(m.score));
 assert.deepEqual(bare.map(m=>m.title),[]);
});
