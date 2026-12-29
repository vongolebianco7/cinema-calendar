const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {angle,globe,horizon,declutter,visiblePlaces,search}=require('../js/cinelva-movie-map.js');
const read=name=>JSON.parse(fs.readFileSync(`data/${name}.json`,'utf8')),map=read('movie-map'),films=Array.from({length:Math.ceil(map.count/map.part)},(_,k)=>JSON.parse(fs.readFileSync(`data/movie-map-films/${k}.json`,'utf8')).films).flat();

test('every pin has a Japanese name, a real position and films that exist',()=>{
 assert.ok(map.places.length>1000);
 const seen=new Set();
 for(const [index,[name,en,lat,lng,level,count,top]] of map.places.entries()){
  const list=count>top.length?read(`movie-map-places/${index}`):top;
  assert.equal(list.length,count,name);assert.deepEqual(list.slice(0,top.length),top,name);assert.ok(list.every(n=>films[n][5].includes(index)),name);
  assert.match(name,/[ぁ-ヺ一-鿿]/);assert.ok(en);
  assert.ok(Math.abs(lat)<=90&&Math.abs(lng)<=180,name);assert.ok([0,1,2].includes(level));
  assert.ok(list.length&&list.every(n=>films[n]),name);assert.equal(new Set(list).size,list.length,name);
  list.forEach(n=>seen.add(n));
 }
 assert.equal(seen.size,films.length,'no film without a place');
});
test('every film has a TMDB id, a readable title and a poster',()=>{
 assert.equal(new Set(films.map(f=>f[0])).size,films.length);assert.deepEqual(read('movie-map-ids'),films.map(f=>f[0]));
 for(const [id,title,,poster] of films){assert.ok(Number.isSafeInteger(id)&&id>0);assert.doesNotMatch(title,/[가-힣\u0400-\u04ff]/);assert.match(poster,/^\/[\w-]+\.(jpg|png|webp)$/)}
});
test('a film set in a town is not also pinned on its country',()=>{
 const of=title=>{const n=films.findIndex(f=>f[1]===title);return films[n][5].map(i=>map.places[i][0])};
 assert.deepEqual(of('天国と地獄'),['横浜市']);
 assert.deepEqual(of('ローマの休日'),['ローマ']);
 assert.deepEqual(of('君の名は。').sort(),['岐阜県','東京'].sort());
 assert.deepEqual(of('千と千尋の神隠し'),['日本'],'country-level records stay at country level');
});
test('names never overlap and the fullest places win',()=>{
 const spots=[{x:100,y:100},{x:110,y:105},{x:300,y:100},{x:300,y:400}];
 assert.deepEqual(declutter(spots,9),[spots[0],spots[2],spots[3]]);
 assert.equal(declutter(spots,1).length,1);
});
test('the saved-films filter keeps only places that have one of them',()=>{
 const places=[['甲','A',0,0,2,2,[0,1]],['乙','B',0,0,2,1,[2]],['丙','C',0,0,2,3,[1,2,3]]];
 assert.deepEqual(visiblePlaces(places,[[1,[0,2]]]).map(r=>[r.index,r.films]),[[0,[1]],[2,[1]]]);
 assert.equal(visiblePlaces(places,null)[0].index,2);
});
test('search finds places and films, exact names first',()=>{
 const hits=search('パリ',map.places,films);
 assert.equal(hits[0].kind,'place');assert.equal(hits[0].name,'パリ');assert.ok(hits.some(h=>h.kind==='film'));
 assert.equal(search('ローマの休日',map.places,films)[0].name,'ローマの休日');
 assert.deepEqual(search('　',map.places,films),[]);
});
test('wards that exist in several cities say which city',()=>{
 for(const p of map.places)assert.doesNotMatch(p[0],/^(中央|港|北|南|西|東|中)区$/);
});
test('Wikipedia and NASA are credited',()=>{
 const html=fs.readFileSync('credits.html','utf8');
 assert.match(html,/ウィキペディア（日本語・英語[\s\S]*creativecommons\.org\/licenses\/by-sa\/4\.0/);assert.match(html,/NASA Blue Marble/);
});
test('towns on the far side of the Earth are hidden at every zoom',()=>{
 const at=name=>map.places.find(p=>p[0]===name),tokyo=at('東京'),rio=at('リオデジャネイロ'),kamakura=at('鎌倉市');
 const apart=(a,b)=>angle(a[3],a[2],b[3],b[2]);
 for(let zoom=.8;zoom<=10;zoom+=.4)for(const height of [600,850,1200]){
  const seen=horizon(globe(zoom,tokyo[2],height).reach);
  assert.ok(apart(tokyo,rio)>seen,`Rio at zoom ${zoom}`);assert.ok(apart(tokyo,kamakura)<seen,`Kamakura at zoom ${zoom}`);
 }
});
test('distance on the globe',()=>{assert.ok(Math.abs(angle(0,0,90,0)-90)<1e-6);assert.ok(angle(179,0,-179,0)<2.1)});
test('the map asks no outside server for tiles, scripts or fonts',()=>{
 const js=fs.readFileSync('js/cinelva-movie-map.js','utf8'),hosts=[...js.matchAll(/https:\/\/([\w.-]+)/g)].map(m=>m[1]);
 assert.deepEqual([...new Set(hosts)],['image.tmdb.org']);
 assert.ok(fs.existsSync('js/vendor/maplibre/LICENSE.txt'));
});
