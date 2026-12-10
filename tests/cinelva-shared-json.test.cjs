const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

function freshLoader(fetchImpl){
 delete require.cache[require.resolve('../js/cinelva-shared-json.js')];
 global.fetch=fetchImpl;
 return require('../js/cinelva-shared-json.js').cinelvaSharedJson;
}

test('downloads each URL once and shares the parsed result',async()=>{
 let calls=0;
 const load=freshLoader(async()=>{calls++;return{ok:true,json:async()=>({movies:[1]})}});
 const [a,b]=await Promise.all([load('data/movies.json'),load('data/movies.json')]);
 assert.equal(calls,1);
 assert.equal(a,b);
 assert.deepEqual(a,{movies:[1]});
});

test('resolves null for a non-OK response',async()=>{
 const load=freshLoader(async()=>({ok:false,json:async()=>{throw Error('no body')}}));
 assert.equal(await load('data/missing.json'),null);
});

test('does not cache network failures',async()=>{
 let calls=0;
 const load=freshLoader(async()=>{calls++;if(calls===1)throw Error('offline');return{ok:true,json:async()=>({ok:1})}});
 await assert.rejects(load('data/a.json'));
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(await load('data/a.json'),{ok:1});
 assert.equal(calls,2);
});

test('discover page shares large data files and prefers the static catalog',()=>{
 const html=fs.readFileSync(path.join(__dirname,'..','discover.html'),'utf8');
 const watchNow=fs.readFileSync(path.join(__dirname,'..','js','cinelva-watch-now.js'),'utf8');
 assert.ok(html.indexOf('js/cinelva-shared-json.js')<html.indexOf('js/cinelva-watch-now.js'));
 assert.doesNotMatch(html,/fetch\("data\/(availability|movies)\.json"\)/);
 assert.doesNotMatch(html,/fetch\("data\/movies\.json"/,'discover downloads movies.json only through the shared loader');
 assert.doesNotMatch(watchNow,/fetch\("data\/(availability|movies)\.json"\)/);
 assert.match(html,/cinelvaSharedJson\("data\/discover-catalog\.json"\)/,"the static catalog is read through the shared loader");
 const historical=html.slice(html.indexOf('async function loadHistoricalCatalog'));
 assert.ok(historical.indexOf('loadStaticCatalog()')<historical.indexOf('/api/discover'),'static snapshot must be tried before the API fallback');
});
