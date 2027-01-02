const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {angle,globe,camera,arrow,horizon,declutter,visiblePlaces}=require('../js/cinelva-movie-map.js'),{index}=require('../js/cinelva-movie-map-search.js');
const read=name=>JSON.parse(fs.readFileSync(`data/${name}.json`,'utf8')),map=read('movie-map'),films=Array.from({length:Math.ceil(map.count/map.part)},(_,k)=>JSON.parse(fs.readFileSync(`data/movie-map-films/${k}.json`,'utf8')).films).flat();

test('every pin has a Japanese name, a real position and films that exist',()=>{
 assert.ok(map.places.length>1000);
 const seen=new Set();
 for(const [index,[name,en,lat,lng,level,count,top]] of map.places.entries()){
  const town=read(`movie-map-places/${index}`),list=town.order;
  for(const [n,...film] of town.films)assert.deepEqual(film,films[n],name);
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
test('every score belongs to a film of this very map',{skip:!fs.existsSync('data/movie-map-services.json')},()=>{
 const own=read('movie-map-services');assert.equal(own.order,map.generated_at);assert.equal(own.scores.length,map.count);assert.ok(/^[#-U]+$/.test(own.scores));
 const score=id=>(own.scores.charCodeAt(films.findIndex(f=>f[0]===id))-35)/10;assert.ok(score(372058)>3.8&&score(372058)<4.8);
 assert.ok(Object.values(own.films).every(list=>list.length&&list.every(n=>own.names[n])));
});
test('a film page finds the places of its film in one small file',()=>{
 let count=0;
 for(let k=0;k<512;k++)for(const [id,places] of Object.entries(read(`movie-map-by-film/${k}`).films)){assert.equal(Number(id)%512,k);count++;assert.ok(places.length&&places.every(p=>p.length===2&&p[0]&&p[1]))}
 assert.equal(count,films.length);
 for(const film of films.slice(0,500))assert.deepEqual(read(`movie-map-by-film/${film[0]%512}`).films[film[0]].map(p=>p[0]),film[5].map(i=>map.places[i][0]));
 assert.match(fs.readFileSync('search.html','utf8'),/movie-map-by-film\/"\+\(id%512\)/);
});
test('little-known films without a Japanese title come last',()=>{
 const strange=n=>!/[ぁ-ヺ㐀-鿿]/.test(films[n][1])&&films[n][4]<2000;
 for(const name of ['プラハ','パリ','ロンドン']){const index=map.places.findIndex(p=>p[0]===name),town=read(`movie-map-places/${index}`),list=town.order;assert.ok(list.slice(0,24).filter(strange).length<=1,name)}
});
test('the list can be put in every order from one small file',()=>{
 const o=read('movie-map-order'),at=(text,n)=>{const c=text.charCodeAt(n)-35;return c>57?c-1:c};
 for(const text of Object.values(o))assert.equal(text.length,films.length);
 for(let n=0;n<films.length;n+=7){assert.equal(at(o.centuries,n)*100+at(o.years,n),Number(films[n][2]||0));assert.ok(Math.abs(2**(at(o.votes,n)/4)-1-films[n][4])<=films[n][4]*.2+1)}
 for(const p of map.places){const town=read(`movie-map-places/${map.places.indexOf(p)}`);if(map.places.indexOf(p)>400)break;assert.deepEqual(town.films.map(f=>f[0]),[...town.order].sort((a,b)=>a-b).slice(0,36));}
 for(const p of map.places)assert.ok(!p[7].some(n=>p[6].includes(n)));
});
test('a film stands only where its story is mainly set',()=>{
 const where=id=>films.find(f=>f[0]===id)?.[5].map(i=>map.places[i][0])||[];
 for(const id of [27205,299534,118,14161])assert.ok(!where(id).includes('東京'),`${id} only passes through Tokyo`);
 assert.deepEqual(where(954),['プラハ']);assert.ok(where(372058).includes('東京')&&where(372058).includes('岐阜県'));assert.ok(where(24).includes('東京'));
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
const titles=Array.from({length:Math.ceil(map.count/map.titles)},(_,k)=>read(`movie-map-titles/${k}`));
test('search finds places and films, exact names first',()=>{
 assert.deepEqual(titles.flatMap(t=>t.titles),films.map(f=>f[1]));assert.deepEqual(titles.flatMap(t=>t.years),films.map(f=>f[2]));
 const store=index(map.places.map(p=>[p[0],p[1],p[5]]));for(const t of titles)store.add(t.titles,t.years);
 const hits=store.find('パリ');
 assert.equal(hits[0].kind,'place');assert.equal(hits[0].name,'パリ');assert.ok(hits.some(h=>h.kind==='film'));assert.ok(hits.length<=8);
 const rome=store.find('ローマの休日')[0];assert.equal(rome.name,'ローマの休日');assert.equal(films[rome.index][1],'ローマの休日');
 assert.deepEqual(store.find('　'),[]);
 const english=index([]);english.add(['ローマの休日','東京物語'],['1953','1953'],['Roman Holiday','']);
 assert.equal(english.find('roman')[0].index,0);assert.equal(english.find('ローマ')[0].index,0);assert.equal(english.find('roman')[0].label,'Roman Holiday');assert.equal(english.find('東京')[0].label,undefined);
});
test('the first screen stays light, and its signs have their posters',()=>{
 assert.ok(fs.statSync('data/movie-map.json').size<300000);
 const covers=read('movie-map-covers');for(const p of map.places)for(const n of p[6].slice(0,5))assert.equal(covers[n],films[n][3]);
 for(const [n,path] of Object.entries(map.covers))assert.equal(path,films[n][3]);
});
test('the plain-number camera puts towns where they belong',()=>{
 const eye=camera(139.7,35.7,3,600),[x,y]=eye.project(arrow(35.7,139.7));assert.ok(Math.hypot(x,y)<1e-6);
 const east=eye.project(arrow(35.7,150)),north=eye.project(arrow(50,139.7));assert.ok(east[0]>10);assert.ok(north[1]<-10&&Math.abs(north[0])<1e-6);
 const seoul=[37.57,126.98],near=eye.facing(arrow(...seoul));assert.ok(Math.abs(Math.acos(near)*180/Math.PI-angle(139.7,35.7,seoul[1],seoul[0]))<1e-6);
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
test('only the photos close up come from outside, from two servers that allow it and are named on the map',()=>{
 const js=fs.readFileSync('js/cinelva-movie-map.js','utf8'),hosts=[...js.matchAll(/https:\/\/([\w.-]+)/g)].map(m=>m[1]);
 assert.deepEqual([...new Set(hosts)].sort(),['cyberjapandata.gsi.go.jp','image.tmdb.org','tiles.maps.eox.at','www.google.com']);
 // Google Maps is only a link to directions, opened by a tap; the page itself asks nothing of it.
 assert.deepEqual(js.match(/https:\/\/www\.google\.com[^$`']*/g),['https://www.google.com/maps/dir/?api=1&destination=']);
 const html=fs.readFileSync('movie-map.html','utf8'),csp=fs.readFileSync('_headers','utf8');
 for(const link of ['https://maps.gsi.go.jp/development/ichiran.html','https://cloudless.eox.at'])assert.ok(html.includes(link)&&fs.readFileSync('credits.html','utf8').includes(link),link);
 for(const host of ['cyberjapandata.gsi.go.jp','tiles.maps.eox.at'])assert.ok(csp.includes('https://'+host),host);
 assert.match(js,/if \(z === AERIAL\) \{ try \{ return await toned\(await photo\(`https:\/\/cyberjapandata/,'the hazy satellite pictures of Japan stay out');
 assert.match(js,/id: 'near'[^}]*minzoom: NEAR/,'nothing is asked of them from afar');
 assert.ok(fs.existsSync('js/vendor/maplibre/LICENSE.txt'));
});

test('the files of the decades hold exactly the films of each place and decade',()=>{
 const o=read('movie-map-order'),at=(text,n)=>{const c=text.charCodeAt(n)-35;return c>57?c-1:c},year=n=>at(o.centuries,n)*100+at(o.years,n);
 let films=0;
 for(const era of [2020,2010,2000,1990,1980,1970,1960,1950,1940,1930,1920]){
  const d=read(`movie-map-eras/${era}`);assert.ok(d.places.length>200);
  for(const [index,count,first] of d.places){films+=count;assert.ok(first.length&&first.length<=count&&count<=map.places[index][5]);for(const n of first)assert.equal(Math.max(1920,Math.floor(year(n)/10)*10),era)}
 }
 const all=map.places.reduce((sum,p)=>sum+p[5],0);assert.ok(films<=all&&films>all*.99);
});

test('the globe keeps its size up to the pole, and every named country lies in its own part of the grid',()=>{
 const {globe}=require('../js/cinelva-movie-map.js');
 assert.ok(Math.abs(globe(-2.335,90,800).radius-globe(1.2,0,800).radius)<1);
 const d=JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname,'../assets/map/countries.json'),'utf8')),grid=[];
 for(let i=0;i<d.grid.length;i+=2)for(let k=0;k<d.grid[i];k++)grid.push(d.grid[i+1]);
 assert.equal(grid.length,720*360);
 const land=(lat,lng)=>d.names[grid[Math.floor((90-lat)*2)*720+Math.floor((lng+180)*2)]-1]?.[0];
 const own=name=>d.names[d.places[name]]?.[0];assert.deepEqual([own('ソウル'),own('ローマ'),own('デトロイト')],['韓国','イタリア','アメリカ']);assert.equal(d.places['エルサレム'],-1);
 assert.deepEqual([land(35.9,139.3),land(48.6,2.6),land(40.2,-99),land(28.6,77.2),land(-29.6,28.3)],['日本','フランス','アメリカ','インド','レソト']);
});

test('the ground is the world and, close up, one layer of finer pictures over it: every further one is drawn in full on every frame of a phone',()=>{
 const js=require('node:fs').readFileSync(require('node:path').join(__dirname,'../js/cinelva-movie-map.js'),'utf8');
 assert.equal((js.match(/type: 'raster', source:/g)||[]).length,3);assert.match(js,/id: 'ground'[^}]*maxzoom: NEAR \+ 1\.5/,'the finer pictures end where the photos have taken over');assert.match(js,/ground: \{ type: 'raster', tiles: .*tileSize: 256, minzoom: 7/,'from afar only the world is drawn');
 assert.match(js,/map\.flyTo[^;]*;[^}]*flying = true/);assert.match(js,/if \(options\.center\) warm\(options\.center/,'the ground of a destination is fetched before the flight');
 assert.ok(!js.includes('setLayoutProperty'),'swapping layers on the way loads all pictures again');
});

test('the globe that turns by itself is drawn in the frame it moves in, in even steps',()=>{
 const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'../js/cinelva-movie-map.js'),'utf8'),turn=src.slice(src.indexOf('function turnOn('),src.indexOf('function spin('));
 assert.match(turn,/map\.jumpTo\([^\n]*DRIFT\);[\s\S]{0,300}map\.redraw\(\)/); // otherwise it moves in every second frame only
 assert.match(turn,/step = pace \? beat \* Math\.max\(1, Math\.min\(4, Math\.round\(taken \/ beat\)\)\) : taken/,'by whole frames of the screen');
});

test('posters move as smoothly as the globe that turns by itself, and stand on whole pixels otherwise',()=>{
 const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'../js/cinelva-movie-map.js'),'utf8'),line=src.match(/const crisp = v => .*;/)[0];
 const at=spinning=>new Function('spinning','sharp','moving','inMap',line+'return crisp')(spinning,()=>3,false,()=>true);
 assert.equal(at(true)(10.2),10.2);assert.equal(at(false)(10.2),31/3);
});

test('while the globe turns by itself Safari must not move posters to whole pixels',()=>{
 const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'../js/cinelva-movie-map.js'),'utf8');
 assert.match(src,/const glide = glider\(\), pen = glide \|\| canvas\.getContext\('2d'\);/);
 // What the overlay paints with has to be known to both pens.
 const overlay=src.slice(src.indexOf('function paintStops('),src.indexOf('function stars('))+src.slice(src.indexOf('function paintHand('),src.indexOf('function signAt('))+src.slice(src.indexOf('function paintGlow('),src.indexOf('const daylight'))+src.slice(src.indexOf('function paintSwarm('),src.indexOf('function buttonFor('));
 const own=src.slice(src.indexOf('function turningPen('),src.indexOf('function boot('));
 for(const [,verb] of overlay.matchAll(/\bpen\.(\w+)\(/g))assert.ok(own.includes(verb+'('),verb);
 assert.ok(!/a\.by - b\.by/.test(src),'overlapping posters keep their order');
 assert.match(src,/turningPen\(map\.getCanvas\(\)\.getContext\('webgl2'\)\)/,'in the picture of the map, not in one more screenful');
 assert.match(src,/if \(inMap\(\)\) \{ map\.triggerRepaint\(\); return; \}/,'posters go into the map only right after it was drawn');assert.match(src,/if \(from !== seenFrom \|\| inMap\(\)\)/,'and every time it was');
 assert.match(src,/on \? 'M6\.5 4v12M13\.5 4v12'/,'two bars stop it');
});

test('coming nearer opens posters into hands where they stand and takes none away',()=>{
 const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'../js/cinelva-movie-map.js'),'utf8');
 assert.match(src,/const many = \(\) => onNow\(\) \|\| state\.layer === 'set' && state\.film === null;/,'the same rules for posters at every distance');
 const draw=src.slice(src.indexOf('    function draw() {'));
 assert.ok(draw.indexOf('const chosen = whole')<draw.indexOf('if (lots) fanOut(raised'),'hands open only after all posters have their place');
});
