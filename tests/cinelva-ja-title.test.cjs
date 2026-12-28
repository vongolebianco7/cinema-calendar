const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
function load(){const ctx={additions:read('data/best10-manual-additions.json'),theatrical:read('data/manual-theatrical.json'),collected:read('data/ja-titles.json'),literal:read('data/title-literal.json'),personNames:read('data/person-names.json'),swaps:read('data/poster-swaps.json'),posters:read('data/poster-ja.json'),Object,Map,Number,String};
 vm.runInNewContext(require('node:module').stripTypeScriptTypes(fs.readFileSync('backend/lib/ja-title.ts','utf8'),{mode:'transform'}).replace(/^import .*;\n/gm,'').replaceAll('export ','')+';globalThis.f=jaTitle;globalThis.p=readablePoster',ctx);ctx.f.poster=ctx.p;return ctx.f}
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
test('titles in another script are replaced at publish time and stay searchable',()=>{
 const {localize,titleMap,needsTitle}=require('../scripts/ja-titles.cjs'),map=titleMap(process.cwd());
 const rows={films:[{id:1316719,title:'얼굴'},{tmdbId:'1247002',id:'x',title:'파과',poster:'p'},{id:3040,title:'Ночной дозор'},{id:473,title:'顔 π'},{id:1316719,title:'The Ugly'},{id:9,title:'얼굴'}]},found=[];
 assert.equal(localize(rows,map,found),3);assert.equal(found.length,3);
 assert.deepEqual(rows.films.map(f=>f.title),['顔 -かお-','破果','ナイト・ウォッチ','顔 π','The Ugly','얼굴']);
 assert.equal(rows.films[0].original_title,'얼굴');
 assert.ok(!needsTitle('AKIRA')&&!needsTitle('Amélie')&&!needsTitle('RRR')&&!needsTitle(undefined));
});
test('collected titles all contain Japanese and carry no hidden characters',()=>{
 for(const [id,row] of Object.entries(read('data/ja-titles.json').films))if(row.title)assert.match(row.title,/^(?![\s\S]*[\ufeff\u200b])[\s\S]*[\u3040-\u30ff\u4e00-\u9fff]/,id);
});
test('a poster in another script gives way to its stand-in, other posters stay',()=>{
 const p=load().poster;assert.equal(p('/gKxhGFwbaMq9LMnKJrsuZGodULk.jpg'),'/sNLTSYHRfQJ2gpdrA2UXjkfEije.jpg');assert.equal(p('/a.jpg'),'/a.jpg');assert.equal(p(null),null);
});
test('a one-character title leads the suggestions for that character',()=>{
 const rank=require('../js/cinelva-search-rank.js');rank.setData({local:[{id:1,title:'君の顔では泣けない',votes:900},{id:2,title:'顔 -かお-',aliases:['顔'],votes:44},{id:3,title:'六つの顔',votes:5}]});
 assert.equal(rank.matches('顔')[0].id,2);
 // The daily list and the API name the same film without its short form.
 assert.equal(rank.sort([{id:1,title:'君の顔では泣けない',votes:900},{id:2,title:'顔 -かお-'}],'顔')[0].id,2);
 assert.match(fs.readFileSync('js/cinelva-global-search.js','utf8'),/term\.length<2&&!\/\\p\{Script=Han\}\/u/);
});
test('an English stand-in replaces only the exact title it was collected for',()=>{
 const rows=Object.entries(read('data/ja-titles.json').films).filter(([,r])=>r.en&&!r.title),f=load();
 assert.ok(rows.length>100);const [id,row]=rows[0];
 assert.equal(f(id,row.from),row.en);assert.equal(f(id,'破果'),'破果');
 const {needsTitle}=require('../scripts/ja-titles.cjs');
 assert.ok(needsTitle('不说话的爱')&&needsTitle('长津湖')&&!needsTitle('国宝')&&!needsTitle('東京物語')&&!needsTitle('宝島'));
});
test('a list still holding titles in another script asks once for the English ones, and only then',async()=>{
 const t=require('./helpers/ja-title.cjs');let asked=0;const load=async()=>{asked++;return [{id:5,title:'Money'},{id:6,title:'Still 돈'},{id:7,title:'Winter Begonia'}];};
 const fine=[{id:1,title:'国宝',original_title:'国宝',original_language:'ja'},{id:2,title:'アバター'}];await t.readableTitles(fine,load);assert.equal(asked,0);
 const rows=[{id:5,title:'돈',original_title:'돈',original_language:'ko'},{id:1316719,title:'얼굴'},{id:7,title:'鬓边不是海棠红',original_title:'鬓边不是海棠红',original_language:'zh'},{id:8,title:'Ной',original_language:'ru'}];
 await t.readableTitles(rows,load);assert.equal(asked,1);assert.deepEqual(rows.map(r=>r.title),['Money','顔 -かお-','Winter Begonia','Ной']);
 await t.readableTitles([{id:9,title:'돈'}],async()=>{throw Error('down')});
});
test('a film outside our data gets its Japanese release title, else the English one',()=>{
 const {releaseTitle}=require('./helpers/ja-title.cjs'),film={original_language:'ko',original_title:'돈',translations:{translations:[{iso_639_1:'en',data:{title:'Money'}}]}};
 assert.equal(releaseTitle({...film,alternative_titles:{titles:[{iso_3166_1:'JP',title:'Kane',type:''},{iso_3166_1:'JP',title:'金の亡者たち',type:''}]}}),'金の亡者たち');
 assert.equal(releaseTitle(film),'Money');assert.equal(releaseTitle({}),'');
});
test('directors and cast are shown in readable names, unknown ones as they are',()=>{
 const {jaPeople}=require('./helpers/ja-title.cjs'),{localize}=require('../scripts/ja-titles.cjs');
 assert.equal(jaPeople('김태용'),'キム・テヨン');assert.equal(jaPeople('김태용, 없는사람'),'キム・テヨン, 없는사람');assert.equal(jaPeople(null),'');
 const row={id:1,title:'作品',director:'김태용',cast:['정원','チェ・ウシク']};localize({movies:[row]},new Map(),[],'',new Map(),new Map([['김태용','キム・テヨン'],['정원','ジョンウォン']]));
 assert.deepEqual([row.director,...row.cast],['キム・テヨン','ジョンウォン','チェ・ウシク']);
 for(const name of Object.values(read('data/person-names.json').names))assert.doesNotMatch(name,/[\u0370-\u1dff\ua000-\ud7ff]/);
});
