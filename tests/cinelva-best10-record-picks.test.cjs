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
