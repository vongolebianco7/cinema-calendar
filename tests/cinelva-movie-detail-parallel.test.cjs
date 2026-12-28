const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const medium=require('../js/cinelva-film-medium.js');
function route(fetch){
 const code=require('node:module').stripTypeScriptTypes(fs.readFileSync('backend/app/api/movie-detail/route.ts','utf8'),{mode:'transform'}).replace(/^import .*;\n/gm,'').replaceAll('export ','');
 const ctx={...require('./helpers/ja-title.cjs'),PersonNameJa:require('../js/cinelva-person-name-ja.js'),...medium,FilmMedium:medium,PersonNameJa:require('../js/cinelva-person-name-ja.js'),featureIndex:require('../data/director-feature-index.json'),URL,AbortSignal,console,process:{env:{TMDB_API_KEY:'test'}},fetch,json:(body,opts)=>({body,status:opts?.status||200}),jaTitle:(_,title)=>title,readablePoster:p=>p||null,rateLimited:()=>null,options:()=>null,Promise,setTimeout};
 vm.runInNewContext(code+';globalThis.get=GET',ctx);return ctx.get;
}

test('the person names, director filmography and recommendations are requested together, not one after another',async()=>{
 const started=[],finished=[];let active=0,peak=0;
 const get=route(async url=>{
  const u=String(url);started.push(u);active++;peak=Math.max(peak,active);
  await new Promise(r=>setTimeout(r,40));
  active--;finished.push(u);
  const body=u.includes('/person/')&&u.includes('movie_credits')?{crew:[{id:5,title:'Other',job:'Director',release_date:'2020-01-01',runtime:100,genre_ids:[18]}]}
   :u.includes('/person/')?{name:'Taro Yamada',also_known_as:['山田 太郎']}
   :u.includes('/recommendations')?{results:[{id:8,title:'Rec'}]}
   :{id:99,title:'Feature',credits:{crew:[{id:7,name:'Director Person',job:'Director'},{id:11,name:'Producer Person',job:'Producer'}],cast:[{id:12,name:'Actor Person',character:'A'}]},genres:[]};
  return {ok:true,json:async()=>body};
 });
 const t0=Date.now();
 const {body,status}=await get({url:'https://local/api/movie-detail?id=99'});
 const elapsed=Date.now()-t0;
 assert.equal(status,200);
 // main lookup, then person names + director credits + recommendations at the same time
 assert.ok(peak>=3,'at least three TMDB requests in flight together, saw '+peak);
 assert.ok(elapsed<40*3,'two request rounds, not four; took '+elapsed+'ms');
 assert.deepEqual(Array.from(body.movie.related||body.movie.recommendations||[],x=>x.id),[8]);
 assert.deepEqual(Array.from(body.movie.director_works,w=>w.id),[5]);
});

test('a failing lookup still leaves the others in the answer',async()=>{
 const get=route(async url=>{
  const u=String(url);
  if(u.includes('/recommendations'))throw new Error('down');
  const body=u.includes('movie_credits')?{crew:[{id:5,title:'Other',job:'Director',release_date:'2020-01-01',runtime:100,genre_ids:[18]}]}
   :u.includes('/person/')?{}:{id:99,title:'Feature',credits:{crew:[{id:7,name:'D',job:'Director'}],cast:[]},genres:[]};
  return {ok:true,json:async()=>body};
 });
 const {body,status}=await get({url:'https://local/api/movie-detail?id=99'});
 assert.equal(status,200);
 assert.deepEqual(Array.from(body.movie.director_works,w=>w.id),[5]);
});
