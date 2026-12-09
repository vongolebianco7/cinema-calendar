const {test}=require('node:test'),assert=require('node:assert/strict');
const api=require('../js/cinelva-calendar-now-playing.js');
const now=Date.parse('2026-10-24T00:00:00Z');
const snapshot={schema_version:1,region:'JP',complete:true,generated_at:new Date(now).toISOString(),source:{id:'tmdb',endpoint:'/movie/now_playing'},movies:[{id:42,title:'上映中'}]};
test('exact numeric movie IDs only, independent of event/date/title',()=>{
 assert.equal(api.matches({tmdbId:42,event:'tv',date:'2020-01-01'},snapshot,now),true);
 assert.equal(api.matches({id:'42',event:'streaming'},snapshot,now),true);
 assert.equal(api.matches({id:43,title:'上映中'},snapshot,now),false);
 assert.equal(api.matches({id:'db42',title:'上映中'},snapshot,now),false);
 assert.equal(api.matches({tmdbId:43,id:42},snapshot,now),false);
});
test('stale, future, wrong-source and incomplete observations never label posters',()=>{
 for(const d of [{...snapshot,complete:false},{...snapshot,region:'US'},{...snapshot,generated_at:new Date(now-37*3600000).toISOString()},{...snapshot,generated_at:new Date(now+3600000).toISOString()},null])assert.equal(api.matches({id:42},d,now),false);
});
test('official finite screening periods include current revival and morning ten in Japan',()=>{
 const row={tmdbId:587,date:'2026-10-23',end_date:'2026-10-24',source_url:'https://www.ttcg.jp/official',revival:true};
 const data={snapshot:null,screenings:[row]};
 assert.equal(api.matches({id:587},data,now),true);
 assert.equal(api.matches({id:587},data,Date.parse('2026-10-24T15:00:00Z')),false);
 for(const bad of [{...row,end_date:undefined},{...row,date:'2026-10-25'},{...row,source_url:''},{...row,end_date:'bad'}])assert.equal(api.matches({id:587},{screenings:[bad]},now),false);
 assert.equal(api.matches({id:43,title:row.title},data,now),false);
 assert.equal(api.matches({id:42},{snapshot,screenings:[]},now),true);
});
test('a later run of a film playing today is not labelled until it starts',()=>{
 const poster=runStart=>{const added=[];return{added,dataset:{nowFilmId:'42',runStart},querySelector:()=>null,append:x=>added.push(x)};};
 const today=poster('2026-10-24'),later=poster('2026-10-25'),undated=poster(undefined);
 const doc={querySelectorAll:q=>q==='[data-now-film-id]'?[today,later,undated]:[],querySelector:()=>null,createElement:()=>({}),location:{href:'https://cinelva.app/'}};
 api.reconcile(doc,snapshot,now);
 assert.deepEqual([today,later,undated].map(p=>p.added.length),[1,0,1]);
});
test('revivals announced by weeks only are labelled during their run, not before or after',()=>{
 const row={tmdbId:77,date:'2026-10-20',limited_weeks:2,source_url:'https://example.jp/revival'};
 assert.equal(api.matches({tmdbId:77},{screenings:[row]},Date.parse('2026-10-24T00:00:00Z')),true);
 assert.equal(api.matches({tmdbId:77},{screenings:[row]},Date.parse('2026-10-19T00:00:00Z')),false);
 assert.equal(api.matches({tmdbId:77},{screenings:[row]},Date.parse('2026-11-04T00:00:00Z')),false);
 assert.equal(api.matches({tmdbId:78},{screenings:[{...row,tmdbId:78,limited_weeks:undefined}]},Date.parse('2026-10-24T00:00:00Z')),false);
});
