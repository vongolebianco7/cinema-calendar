const test=require('node:test'),assert=require('node:assert/strict');
const {majorAwards}=require('../js/cinelva-global-search.js');
const films=[{id:1,title:'A'},{id:2,title:'B'}];
const e=(tmdb_id,category,year=2020)=>({tmdb_id,category,year,organization:'アカデミー賞'});
test('person awards list only film awards of credited works, never co-star acting awards',()=>{
 const rows=[e(1,'作品賞'),e(1,'監督賞',2021),e(2,'主演男優賞'),e(9,'作品賞'),e(1,'作品賞')];
 assert.deepEqual(majorAwards(rows,films,'director').map(r=>r.category),['作品賞','監督賞']);
 assert.deepEqual(majorAwards(rows,films,'cast').map(r=>r.category),['作品賞']);
 assert.deepEqual(majorAwards(undefined,films,'cast'),[]);
});
