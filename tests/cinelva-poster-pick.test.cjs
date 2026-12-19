const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function load(){const code=require('node:module').stripTypeScriptTypes(fs.readFileSync('backend/lib/poster-pick.ts','utf8'),{mode:'transform'}).replaceAll('export ','');const ctx={};vm.createContext(ctx);vm.runInContext(code+';this.pickPoster=pickPoster',ctx);return ctx.pickPoster}
test('a widely voted poster beats a single perfect vote',()=>{
  const pick=load(),posters=[
    {iso_639_1:'en',file_path:'/obscure.jpg',vote_average:10,vote_count:1,width:2000},
    {iso_639_1:'en',file_path:'/famous.jpg',vote_average:5.4,vote_count:48,width:2000},
    {iso_639_1:'ja',file_path:'/ja.jpg',vote_average:5,vote_count:3,width:2000}];
  assert.equal(pick(posters,'en'),'/famous.jpg');assert.equal(pick(posters,'ja'),'/ja.jpg');
});
test('ties fall back to the average, then to the larger image; missing language gives null',()=>{
  const pick=load();
  assert.equal(pick([{iso_639_1:'en',file_path:'/a.jpg',vote_average:5,vote_count:2,width:1000},{iso_639_1:'en',file_path:'/b.jpg',vote_average:6,vote_count:2,width:1000}],'en'),'/b.jpg');
  assert.equal(pick([{iso_639_1:'en',file_path:'/s.jpg',vote_average:0,vote_count:0,width:500},{iso_639_1:'en',file_path:'/l.jpg',vote_average:0,vote_count:0,width:2000}],'en'),'/l.jpg');
  assert.equal(pick([{iso_639_1:'ja',file_path:'/ja.jpg'}],'en'),null);assert.equal(pick(undefined,'en'),null);
});
