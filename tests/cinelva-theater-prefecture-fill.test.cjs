const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
test('OpenStreetMap theaters carry a prefecture, filled from coordinates when OSM has none',()=>{
 const rows=JSON.parse(fs.readFileSync('data/theaters_osm.json','utf8')).theaters;
 const filled=rows.filter(r=>r.prefecture).length;
 assert.ok(filled/rows.length>=0.95,'at least 95% of OSM theaters have a prefecture, got '+filled+'/'+rows.length);
 const guessed=rows.filter(r=>r.prefecture_source==='coordinates');
 assert.ok(guessed.length>0&&guessed.every(r=>/(都|道|府|県)$/.test(r.prefecture)),'coordinate-based prefectures are valid prefecture names');
});
