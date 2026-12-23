const test=require('node:test'),assert=require('node:assert/strict');
function setup(initial={}){
 const data=new Map(Object.entries(initial));
 globalThis.localStorage={getItem:k=>data.has(k)?data.get(k):null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)};
 return {data,library:require('../js/cinelva-library-records.js')};
}
require('../js/best10-record-picks.js');
const {record}=globalThis.CinelvaBest10Record;
test('new picks become watched records without an invented rating or date',()=>{
 const {library}=setup();
 const result=record([{tmdbId:'687163',title:'映画A',year:'2026'}],library);
 assert.equal(result.add.length,1);
 const [saved]=library.all();
 assert.equal(saved.watched,true);assert.equal(saved.rating,null);assert.equal(saved.watchedAt,null);
});
test('existing and legacy records are left byte for byte; duplicates and unknown ids are skipped',()=>{
 const current=JSON.stringify({'1':{id:'1',tmdbId:'1',title:'A',rating:4.5,watchedAt:'2026-01-02',watched:true}});
 const legacy=JSON.stringify({'2':{title:'B',rating:3,watched:true}});
 const {data,library}=setup({'cinelva-library-records-v2':current,'cinemap-viewing-records-v1':legacy});
 const result=record([{tmdbId:'1',title:'A'},{tmdbId:'2',title:'B'},{id:'9',title:'ID不明'},{tmdbId:'3',title:'C'},{tmdbId:'3',title:'C'}],library);
 assert.deepEqual([result.add.length,result.existing,result.unknown],[1,3,1]);
 const next=JSON.parse(data.get('cinelva-library-records-v2'));
 assert.deepEqual(next['1'],JSON.parse(current)['1']);
 assert.equal(next['2'],undefined);assert.equal(data.get('cinemap-viewing-records-v1'),legacy);
});

test('the next step is offered only after the image was posted or saved, never on a cancelled share',()=>{
 const fs=require('node:fs'),path=require('node:path'),read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
 const art=read('js/my-cinemap-art.js'),picks=read('js/best10-record-picks.js');
 const count=art.slice(art.indexOf('function countExport('),art.indexOf('/* Post to X'));
 assert.match(count,/best10-exported/);
 const share=art.slice(art.indexOf('async function shareToSocial'),art.indexOf('/* One list area'));
 assert.ok(share.indexOf('await navigator.share')<share.indexOf('countExport('));
 assert.match(picks,/addEventListener\('best10-exported',offerNext\)/);
});
test('films taken off the list are not recorded',()=>{
 const {library}=setup();
 const picks=[{tmdbId:'11',title:'A'},{tmdbId:'12',title:'B'}],skip=new Set(['12']);
 record(picks.filter(m=>!skip.has(m.tmdbId)),library);
 assert.deepEqual(library.all().map(r=>String(r.id)),['11']);
});
