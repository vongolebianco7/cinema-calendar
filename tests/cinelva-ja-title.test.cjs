const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
function load(){const ctx={additions:read('data/best10-manual-additions.json'),theatrical:read('data/manual-theatrical.json'),Map,Number,String};
 vm.runInNewContext(require('node:module').stripTypeScriptTypes(fs.readFileSync('backend/lib/ja-title.ts','utf8'),{mode:'transform'}).replace(/^import .*;\n/gm,'').replaceAll('export ','')+';globalThis.f=jaTitle',ctx);return ctx.f}
test('a film TMDB knows only by its Korean title is shown under the checked Japanese one',()=>{
 const f=load();
 assert.equal(f(1316719,'얼굴'),'顔 -かお-');assert.equal(f('1241624','괴기열차'),'怪速急行■■行き');
 assert.equal(f(1316719,'顔　かお'),'顔　かお');assert.equal(f(1,'얼굴'),'얼굴');assert.equal(f(1,''),'');
});
test('searching 顔 finds the Korean film and it sits in the year it opened in Japan',()=>{
 const rank=require('../js/cinelva-search-rank.js');
 rank.setData({local:read('data/best10-manual-additions.json').films.map(m=>({...m,id:m.tmdbId}))});
 for(const q of ['顔','顔 かお','顔 -かお-','얼굴','The Ugly'])assert.ok(rank.matches(q).some(m=>m.title==='顔 -かお-'),q);
 for(const q of ['怪速急行','괴기열차'])assert.ok(rank.matches(q).some(m=>m.title==='怪速急行■■行き'),q);
 const ids=y=>read(`data/best10-candidates/${y}.json`).films.map(m=>String(m.id));
 for(const id of ['1316719','1241624']){assert.ok(ids(2026).includes(id));assert.ok(!ids(2025).includes(id));}
});
