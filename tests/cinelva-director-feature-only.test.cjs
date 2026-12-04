const test=require('node:test'),assert=require('node:assert/strict');
const {isDirectorCredit,creditFilms}=require('../js/cinelva-global-search.js');
const base={id:1,title:'作品',job:'Director',director:'監督'};
const ok=extra=>isDirectorCredit({...base,...extra},'監督');
test('director filmographies exclude documentaries',()=>{
  assert.equal(ok({genre_ids:[99]}),false);
  assert.equal(ok({genre_ids:[10402,99]}),false);
  assert.equal(ok({genres:[{id:99,name:'x'}]}),false);
  assert.equal(ok({genres:['ドキュメンタリー']}),false);
  assert.equal(creditFilms([{...base,genre_ids:[99]}],'director','監督').length,0);
});
test('shorts of 40 minutes or less are excluded; features and unknown runtimes remain',()=>{
  assert.equal(ok({runtime:30}),false);
  assert.equal(ok({runtime:40}),false);
  assert.equal(ok({runtime:41}),true);
  assert.equal(ok({runtime:90,genre_ids:[18]}),true);
  assert.equal(ok({genre_ids:[18]}),true);
});
