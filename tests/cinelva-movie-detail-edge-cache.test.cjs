const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const medium=require('../js/cinelva-film-medium.js');
function route({caches,onFetch}={}){
 let tmdb=0;
 const code=require('node:module').stripTypeScriptTypes(fs.readFileSync('backend/app/api/movie-detail/route.ts','utf8'),{mode:'transform'}).replace(/^import .*;\n/gm,'').replaceAll('export ','');
 const fetch=async url=>{tmdb++;onFetch&&onFetch(url);const u=String(url);const body=u.includes('/person/')?{}:u.includes('/recommendations')?{results:[]}:{id:99,title:'Feature',credits:{crew:[{id:7,name:'D',job:'Director'}],cast:[]},genres:[]};return {ok:true,json:async()=>body}};
 const ctx={...require('./helpers/ja-title.cjs'),PersonNameJa:require('../js/cinelva-person-name-ja.js'),...medium,FilmMedium:medium,PersonNameJa:require('../js/cinelva-person-name-ja.js'),featureIndex:require('../data/director-feature-index.json'),URL,AbortSignal,console,process:{env:{TMDB_API_KEY:'test'}},fetch,
  json:(body,init={})=>Response.json(body,init),jaTitle:(_,title)=>title,readablePoster:p=>p||null,rateLimited:()=>null,options:()=>null,Promise,setTimeout,Request,Response,Headers,caches};
 vm.runInNewContext(code+';globalThis.get=GET',ctx);
 return {get:ctx.get,tmdb:()=>tmdb};
}
function fakeCaches(){const store=new Map(),log={puts:0};
 return {log,caches:{default:{match:async r=>{const v=store.get(r.url);return v?v.clone():undefined},put:async(r,res)=>{log.puts++;store.set(r.url,res)}}}};
}
const req=q=>new Request('https://api.test/api/movie-detail?'+q);

test('the second look at a work is answered from the edge cache without asking TMDB again',async()=>{
 const {caches,log}=fakeCaches(),r=route({caches});
 const a=await r.get(req('id=99'));assert.equal(a.status,200);const first=await a.json();const calls=r.tmdb();assert.ok(calls>0);assert.equal(log.puts,1);
 const b=await r.get(req('id=99&utm=x'));assert.equal(b.status,200);
 assert.equal(r.tmdb(),calls,'no TMDB request on a repeat');assert.equal(b.headers.get('X-Cinelva-Edge'),'hit');
 assert.deepEqual(await b.json(),first);
 assert.match(b.headers.get('Cache-Control'),/max-age=300/,'the stored copy never makes a visitor keep it longer than five minutes');
});
test('different works and different views are cached separately',async()=>{
 const {caches}=fakeCaches(),r=route({caches});
 await r.get(req('id=99'));const c1=r.tmdb();await r.get(req('id=99&view=poster'));assert.ok(r.tmdb()>c1,'a different view is a different entry');
 const c2=r.tmdb();await r.get(req('id=100'));assert.ok(r.tmdb()>c2,'a different work is a different entry');
});
test('failed answers and bad ids are never stored, and no cache means the old behaviour',async()=>{
 const {caches,log}=fakeCaches(),r=route({caches});
 assert.equal((await r.get(req('id=abc'))).status,400);assert.equal(log.puts,0);
 const plain=route();const res=await plain.get(req('id=99'));assert.equal(res.status,200);assert.equal(res.headers.get('X-Cinelva-Edge'),null);
 const broken={default:{match:async()=>{throw new Error('down')},put:async()=>{throw new Error('down')}}};
 assert.equal((await route({caches:broken}).get(req('id=99'))).status,200,'a broken cache never breaks the page');
});

test('opening a calendar sheet warms that work\'s two API answers once, only on the live site',()=>{
 const html=fs.readFileSync('index.html','utf8');
 const fn=html.match(/const warmedWorks=new Set\(\);\nfunction warmWorkDetail\(m\)\{[^\n]*\}\n/)?.[0];assert.ok(fn);
 const calls=[];const make=host=>{const ctx={location:{hostname:host},Number,Set,fetch:u=>{calls.push(u);return Promise.resolve()}};vm.runInNewContext(fn+';globalThis.w=warmWorkDetail',ctx);return ctx.w};
 make('127.0.0.1')({tmdbId:5});assert.deepEqual(calls,[]);
 const w=make('cinelva.app');w({tmdbId:5});w({tmdbId:5});w({id:'abc'});w({});w(null);
 assert.deepEqual(calls,['https://cinelva-api.vongole-bianco-7.workers.dev/api/movie-detail?part=core&id=5','https://cinelva-api.vongole-bianco-7.workers.dev/api/movie-detail?part=extras&id=5']);
 assert.match(html,/CinelvaPeopleStrip\.hydrate\([^\n]*\);\n rememberPosterHint\(m\);warmWorkDetail\(m\);\n showModal\(\);/);
});

test('part=core needs one TMDB request and marks the lists as pending; part=extras carries only those lists; no part is unchanged',async()=>{
 const urls=[];const r=route({caches:undefined,onFetch:u=>urls.push(String(u))});
 const core=await(await r.get(req('id=99&part=core'))).json();
 assert.equal(urls.length,1,'core makes a single TMDB request');assert.equal(core.movie.extras_pending,true);
 assert.deepEqual(core.movie.related,[]);assert.deepEqual(core.movie.director_works,[]);assert.equal(core.movie.title,'Feature');
 urls.length=0;const ex=await(await r.get(req('id=99&part=extras'))).json();
 assert.ok(urls.length>1,'extras make the follow-up lookups');
 assert.deepEqual(Object.keys(ex.movie).sort(),['cast','cast_people','director_works','dna','id','related','tmdbId']);
 urls.length=0;const full=await(await r.get(req('id=99'))).json();
 assert.equal(full.movie.extras_pending,undefined);assert.ok('related' in full.movie&&'director_works' in full.movie&&full.movie.title==='Feature');
});
test('core and extras are cached under different keys',async()=>{
 const {caches}=fakeCaches(),r=route({caches});
 await r.get(req('id=99&part=core'));const n=r.tmdb();await r.get(req('id=99&part=extras'));assert.ok(r.tmdb()>n,'extras is not answered from the core entry');
 const m=r.tmdb();const hit=await r.get(req('id=99&part=core'));assert.equal(r.tmdb(),m);assert.equal(hit.headers.get('X-Cinelva-Edge'),'hit');
});
