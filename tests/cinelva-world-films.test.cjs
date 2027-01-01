const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const read=v=>JSON.parse(fs.readFileSync(`data/world-films/${v}.json`,'utf8')),JA=/[ぁ-ゖァ-ヺ㐀-鿿]/,LATIN=/^[\x20-\x7e\u00a0-\u024f\u1e00-\u1eff\u2010-\u2030\u2150-\u218f]+$/;
for(const view of ['cinema','stream','made'])test(`${view}: every country has films that exist, with a poster and a readable title`,()=>{
 const {films,places}=read(view);assert.ok(places.length>=40);assert.equal(new Set(places.map(p=>p[0])).size,places.length);assert.equal(places[0][0],'日本');
 for(const [id,title,,poster,,,en] of films){assert.ok(id>0);assert.ok(JA.test(title)||LATIN.test(title),title);assert.match(poster,/^\/[\w-]+\.(jpg|png|webp)$/);assert.ok(en)}
 for(const [name,,lat,lng,first,all] of places){assert.ok(Math.abs(lat)<=90&&Math.abs(lng)<=180);assert.ok(all.length>=4&&all.length<=40,name);assert.ok(first.length&&first.every(n=>all.includes(n)),name);assert.ok(all.every(n=>films[n]),name)}
});
test('no film tagged as a sex film is on the globe',()=>{
 const tags=JSON.parse(fs.readFileSync('data/movie-map-adult.json','utf8')).tags,bad=new Set(['pink film','softcore','porn parody','pornographic film','roman porno'].flatMap(t=>tags[t]||[]));
 const stay=new Set(fs.readFileSync('scripts/adult_films.py','utf8').match(/STAY = \{([^}]*)\}/)[1].split(',').map(Number));
 for(const view of ['cinema','stream','made'])for(const f of read(view).films)assert.ok(!bad.has(f[0])||stay.has(f[0]),f[1]);
});
test('the globe has three layers, and the world three views',()=>{
 const html=fs.readFileSync('movie-map.html','utf8');assert.deepEqual([...html.matchAll(/data-layer="(\w+)"/g)].map(m=>m[1]),['set','cinema','world']);assert.deepEqual([...html.matchAll(/data-world="(\w+)"/g)].map(m=>m[1]),['cinema','stream','made']);
 assert.match(fs.readFileSync('js/cinelva-movie-map.js','utf8'),/配信情報: JustWatch/);
});
