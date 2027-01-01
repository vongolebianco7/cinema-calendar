const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {first,places,films,weeks}=JSON.parse(fs.readFileSync('data/number-ones.json','utf8')),DAY=864e5;
const at=(date,country)=>{const row=weeks[Math.round((Date.parse(date)-Date.parse(first))/DAY/7)],n=row?.[places.findIndex(p=>p[1]===country)]??-1;return n<0?null:films[n][1];};
test('every weekend names films that exist, for the countries of the map',()=>{
 assert.equal(new Date(first).getUTCDay(),0);assert.ok(weeks.length>900);assert.ok(places.length>=20);
 for(const row of weeks){assert.equal(row.length,places.length);assert.ok(row.every(n=>n>=-1&&n<films.length))}
 assert.equal(new Set(films.map(f=>f[0])).size,films.length);
 for(const [id,title,year,poster] of films){assert.ok(id>0&&title);assert.ok(year>=1900,title);assert.match(poster,/^\/[\w-]+\.(jpg|png|webp)$/)}
 const full=weeks.filter(row=>row.filter(n=>n>=0).length>=10).length;assert.ok(full>weeks.length*.8,`${full} of ${weeks.length}`);
});
test('weekends one remembers are right',()=>{
 assert.match(at('2026-12-13','Japan'),/VIVANT/i);assert.match(at('2019-04-28','United States'),/エンドゲーム/);assert.match(at('2020-10-18','Japan'),/鬼滅/);assert.match(at('2016-09-04','Japan'),/君の名は/);assert.match(at('2019-06-02','South Korea'),/パラサイト/);
});
test('the source is named on the map and on the credits page',()=>{
 for(const page of ['movie-map.html','credits.html'])assert.match(fs.readFileSync(page,'utf8'),/Lists_of_box_office_number-one_films/);
 assert.deepEqual([...fs.readFileSync('movie-map.html','utf8').matchAll(/data-layer="(\w+)"/g)].map(m=>m[1]),['set','cinema','box']);
});
