const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {AVAILABILITY_SHARDS,availabilityShards,availabilityLite,shardOf}=require('../scripts/build-lite-data.cjs');
const html=fs.readFileSync(path.join(__dirname,'..','search.html'),'utf8');
const early=html.match(/<script>(\/\* A work page opens by asking the API[\s\S]*?)<\/script>/)?.[1];

function run(search){
 const calls=[];
 const context={window:{},location:{search},URLSearchParams,encodeURIComponent,Number,
  fetch:url=>{calls.push(url);return Promise.resolve(new Response(JSON.stringify({movies:{}}),{status:200}));}};
 vm.createContext(context);vm.runInContext(early,context);
 return {window:context.window,calls};
}

test('a work page starts the API, availability shard and evidence requests in the head',async()=>{
 assert.ok(early);
 assert.ok(html.indexOf('cinelvaDetailEarly={}')<html.indexOf('<script src='),'before any external script');
 const {window,calls}=run('?id=1590160&search=x');
 assert.deepEqual(calls,['https://cinelva-api.vongole-bianco-7.workers.dev/api/movie-detail?part=core&id=1590160','https://cinelva-api.vongole-bianco-7.workers.dev/api/movie-detail?part=extras&id=1590160',`data/availability-shards/${1590160%AVAILABILITY_SHARDS}.json`,'data/screening_format_evidence.json']);
 assert.ok(window.cinelvaDetailEarly.api&&window.cinelvaDetailEarly.extras&&window.cinelvaDetailEarly.shard&&window.cinelvaDetailEarly.evidence);
});

test('the search list and a non-numeric id start no work downloads or only the safe ones',()=>{
 assert.deepEqual(run('?search=abc').calls,[]);
 const {calls}=run('?id=abc');
 assert.equal(calls.length,3,'core, extras and evidence, no shard for a non-numeric id');
 assert.ok(!calls.some(url=>url.includes('availability-shards')));
});

test('the page and the build use the same shard count',()=>{
 assert.equal(AVAILABILITY_SHARDS,64);
 assert.ok(html.includes('Number(id)%64'));
 assert.ok(html.includes('Number(initialParams.get("id"))%64'));
 assert.ok(html.includes('(Number(id)%64)')||html.includes('Number(id)%64'));
 assert.match(html,/const key=String\(m\.tmdbId\|\|m\.id\|\|initialId\),d=await localAvailFor\(key\)/);
 assert.match(html,/attempt===0&&window\.cinelvaDetailEarly\?\.api/);
 assert.match(html,/window\.cinelvaDetailEarly\?\.evidence\|\|fetch\("data\/screening_format_evidence\.json"\)/);
});

test('availability shards hold every numeric entry exactly once and unchanged',()=>{
 const lite={generated_at:'x',movies:{'1590160':{flatrate:['a']},'64':{rent:['b']},'0':{buy:['c']},'abc':{flatrate:['d']}}};
 const shards=availabilityShards(lite);
 assert.equal(shards.length,AVAILABILITY_SHARDS);
 assert.deepEqual(shards[shardOf('1590160')].movies['1590160'],lite.movies['1590160']);
 assert.deepEqual(Object.keys(shards[0].movies).sort(),['0','64']);
 assert.equal(shards.flatMap(s=>Object.keys(s.movies)).includes('abc'),false);
 assert.equal(shards[3].generated_at,'x');
 const real=availabilityLite(JSON.parse(fs.readFileSync(path.join(__dirname,'..','data','availability.json'),'utf8')));
 const rs=availabilityShards(real);
 for(const [id,entry] of Object.entries(real.movies)){const n=shardOf(id);if(n===null)continue;assert.deepEqual(rs[n].movies[id],entry,id)}
 assert.equal(rs.reduce((n,s)=>n+Object.keys(s.movies).length,0),Object.keys(real.movies).filter(id=>shardOf(id)!==null).length);
});
