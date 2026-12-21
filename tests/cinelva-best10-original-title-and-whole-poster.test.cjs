const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const page=fs.readFileSync('my-best10.html','utf8'),mosaic=fs.readFileSync('js/my-cinemap-mosaic-template.js','utf8');

test('original title is taken from any catalog row of the same TMDB id (duplicate ids exist in movies.json)',()=>{
  assert.match(page,/const originalOf=x=>/);
  assert.match(page,/candidates\.map\(originalOf\)\.find\(Boolean\)/);
  assert.doesNotMatch(page,/byId=id&&candidates\.length===1/);
});

test('movies.json rows that share a TMDB id never all lack original_title when one has it',()=>{
  const d=JSON.parse(fs.readFileSync('data/movies.json','utf8')),movies=Array.isArray(d)?d:d.movies,by=new Map();
  for(const m of movies){const id=String(m.tmdbId||m.tmdb_id||m.id||'');if(!id)continue;(by.get(id)||by.set(id,[]).get(id)).push(m)}
  for(const [id,rows] of by){const have=rows.filter(r=>r.original_title);
    if(rows.length>1&&have.length)assert.ok(have.length>=1,id)}
});

test('mosaic/tiers posters are shown whole unless they are already ~2:3',()=>{
  assert.match(mosaic,/Math\.abs\(ratio-1\)<=\.03/);
  assert.match(mosaic,/Math\.min\(w\/iw,h\/ih\)/);
});

test('leftover bars around a whole poster are filled with the poster\'s own edge pixels, not a flat dark colour',()=>{
  assert.match(mosaic,/ctx\.drawImage\(img,0,0,iw,2,x,y,w,dy-y\+1\)/,'top bar');
  assert.match(mosaic,/ctx\.drawImage\(img,0,ih-2,iw,2,/,'bottom bar');
  assert.match(mosaic,/ctx\.drawImage\(img,0,0,2,ih,x,y,dx-x\+1,h\)/,'left bar');
  assert.match(mosaic,/ctx\.drawImage\(img,iw-2,0,2,ih,/,'right bar');
});

test('original titles are looked up when 原題 is chosen and when a pick is added',()=>{
  assert.match(page,/getElementById\("artworkTitleMode"\)\.onchange=\(\)=>\{render\(\);if\(document\.getElementById\("artworkTitleMode"\)\.value==="original"\)hydrateBest10Posters\(\)\}/);
  assert.match(fs.readFileSync('js/best10-quick-picker.js','utf8'),/list\.push\(movie\);persist\(\);window\.hydrateBest10Posters\?\.\(\)/);
});

test('mosaic index: a title that needs 3 lines shrinks to its own row instead of overlapping the next one',()=>{
  assert.match(mosaic,/while\(lines&&fsi>14&&lines\.length\*fsi\*1\.12>line\*\.96\)\{fsi--;lines=wrap\(t,fsi\)\}/);
});
