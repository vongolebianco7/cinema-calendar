const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {films,places}=JSON.parse(fs.readFileSync('data/world-boxoffice.json','utf8')),JA=/[ぁ-ゖァ-ヺ㐀-鿿]/,LATIN=/^[\x20-\x7e\u00a0-\u024f\u1e00-\u1eff\u2010-\u2030\u2150-\u218f]+$/;
test('films stand from the highest gross down, each with a poster and a readable title',()=>{
 assert.ok(films.length>2000);let last=Infinity;
 for(const [id,title,year,poster,,,en,gross] of films){assert.ok(id>0&&year>=1970&&gross>0&&gross<=last,title);last=gross;assert.ok(JA.test(title)||LATIN.test(title),title);assert.ok(en===0||en);assert.match(poster,/^\/[\w-]+\.(jpg|png|webp)$/)}
});
test('every film belongs to exactly one country',()=>{
 const all=places.flatMap(p=>p[4]);assert.equal(all.length,films.length);assert.equal(new Set(all).size,films.length);assert.ok(places.length>=40);
 const land=t=>places.find(p=>p[4].some(n=>films[n][1].startsWith(t)))?.[0];
 assert.equal(land('パラサイト 半地下'),'韓国');assert.equal(land('千と千尋'),'日本');assert.equal(land('ダークナイト・ライジング'),'アメリカ');assert.equal(land('ナタ 魔童の大暴れ'),'中国');
});
test('the page says what the numbers are, and the three layers look different',()=>{
 const html=fs.readFileSync('movie-map.html','utf8'),js=fs.readFileSync('js/cinelva-movie-map.js','utf8');
 assert.match(html,/世界全体での興行収入を、作られた国ごとに表示/);assert.deepEqual([...html.matchAll(/data-layer="(\w+)"/g)].map(m=>m[1]),['set','cinema','box']);
 assert.deepEqual([...html.matchAll(/data-span="(\w+)"[^>]*>([^<]+)/g)].map(m=>m.slice(1)),[['year','年'],['all','オールタイム']]);
 for(const layer of ['set','cinema','box'])assert.match(js,new RegExp(`${layer}: \\{ saturation:`));
});
