const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {films,places,generated_at}=JSON.parse(fs.readFileSync('data/world-now.json','utf8'));
test('every country has films that exist, the one on the globe first',()=>{
 assert.ok(places.length>=90);assert.equal(new Set(places.map(p=>p[1])).size,places.length);assert.ok(places.some(p=>p[1]==='Japan'));
 for(const [ja,en,lat,lng,top,day,shown] of places){assert.ok(ja&&en);assert.ok(Math.abs(lat)<=90&&Math.abs(lng)<=180,en);assert.equal(shown[0],top,en);assert.equal(new Set(shown).size,shown.length,en);assert.ok(shown.every(n=>films[n]),en);
  if(day){assert.equal(new Date(day).getUTCDay(),0,en);assert.ok(Date.parse(generated_at)-Date.parse(day)<26*864e5,en)}}
 assert.ok(places.filter(p=>p[5]).length>=5);
 assert.equal(new Set(films.map(f=>f[0])).size,films.length);
 for(const [id,title,year,poster] of films){assert.ok(id>0&&title);assert.ok(year>=1900,title);assert.match(poster,/^\/[\w-]+\.(jpg|png|webp)$/)}
});
test('the page does not call a film a number one where nobody counted, and names the source',()=>{
 const page=fs.readFileSync('movie-map.html','utf8'),js=fs.readFileSync('js/cinelva-movie-map.js','utf8');
 assert.match(js,/place\?\.day && place\.top === n/);assert.match(fs.readFileSync('credits.html','utf8'),/興行の順位ではありません/);
 for(const text of [page,fs.readFileSync('credits.html','utf8')])assert.match(text,/Lists_of_box_office_number-one_films/);
 // A country without a golden frame may have its number one on show too: nobody has confirmed it.
 assert.match(js,/週末1位が確認できたものは金枠/);assert.match(page,/週末1位の出典: <a/);for(const text of [page,js]){assert.doesNotMatch(text,/金枠は週末1位[:。]/);}
 assert.deepEqual([...page.matchAll(/data-layer="(\w+)"/g)].map(m=>m[1]),['set','cinema','now']);
});
