const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {theaters,source}=JSON.parse(fs.readFileSync('data/movie-map-theaters.json','utf8'));
test('every theater on the map has a name and a place in Japan',()=>{
 assert.ok(theaters.length>400);assert.match(source,/OpenStreetMap/);
 for(const [name,lat,lng,pref,formats,site] of theaters){assert.ok(name);assert.ok(lat>24&&lat<46&&lng>122&&lng<146,name);assert.match(pref,/[都道府県]$/);assert.ok(Array.isArray(formats));assert.ok(!site||site.startsWith('https://'),name)}
});
test('formats stand at the theater that has them',()=>{
 const of=n=>theaters.find(t=>t[0]===n)?.[4];
 assert.deepEqual(of('グランドシネマサンシャイン 池袋'),['IMAX GT','ULTRA 4DX','Dolby Atmos','BESTIA']);assert.deepEqual(of('109シネマズ大阪エキスポシティ'),['IMAX GT','4DX']);assert.deepEqual(of('新宿バルト9'),['Dolby Cinema','Dolby Atmos']);
 assert.ok(theaters.filter(t=>t[0]==='ユナイテッド・シネマ').every(t=>!t[4].length),'a theater without a branch name gets no format');
});
test('every theater has the model of its chain, and the models stay small',()=>{
 const kinds=new Set(theaters.map(t=>t[6]));assert.equal(kinds.size,9);
 for(const key of kinds)assert.ok(fs.statSync(`assets/map/theater/${key}.webp`).size<16000,key);
 const of=n=>theaters.find(t=>t[0]===n)?.[6];
 assert.equal(of('TOHOシネマズ 新宿'),'toho');assert.equal(of('新宿バルト9'),'tjoy');assert.equal(of('新宿ピカデリー'),'movix');assert.equal(of('盛岡ピカデリー'),'mini');assert.equal(of('ユーロスペース'),'mini');assert.equal(of('チネチッタ'),'plex');assert.equal(of('グランドシネマサンシャイン 池袋'),'sunshine');
});
test('the visitor\'s position may be asked for by Cinelva itself, and the privacy page says what happens to it',()=>{
 assert.match(fs.readFileSync('_headers','utf8'),/geolocation=\(self\)/);
 assert.match(fs.readFileSync('privacy.html','utf8'),/現在地をCinelvaに送信・保存することはありません/);
});
test('the chains whose official lists were read are complete, and closed theaters are gone',()=>{
 const n=k=>theaters.filter(t=>t[6]===k).length,names=new Set(theaters.map(t=>t[0]));
 assert.equal(n('aeon'),99);assert.equal(n('109'),19);assert.equal(n('toho'),74,'73, one of them in two buildings');
 for(const gone of ['109シネマズ高崎','TOHOシネマズ 与次郎','イオンシネマ津','シネスイッチ銀座'])assert.ok(!names.has(gone),gone);
 for(const there of ['丸の内ピカデリー','イオンシネマ須坂','ユナイテッド・シネマ長崎'])assert.ok(theaters.find(t=>t[0]===there)?.[4].length,there);
});
test('the map, its legend and its plates know every format there is',()=>{
 const js=fs.readFileSync('js/cinelva-movie-map.js','utf8'),css=fs.readFileSync('assets/movie-map.css','utf8'),all=new Set(theaters.flatMap(t=>t[4]));
 assert.equal(all.size,13);const part=name=>js.slice(js.indexOf(`const ${name} = {`),js.indexOf('};',js.indexOf(`const ${name} = {`)));
 for(const f of all){for(const name of ['PLATES','FORMATS','MEANING'])assert.ok(part(name).includes(/^[A-Za-z]+$/.test(f)?f:`'${f}'`)||part(name).includes(f),name+f);assert.ok(f==='Dolby Cinema'||css.includes(`[data-format="${f}"]`),f)}
 assert.ok(theaters.filter(t=>t[4].length).length>150);
});
