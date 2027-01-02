const {test}=require('node:test');
const assert=require('node:assert/strict');
const {sourceDigest,verifyProof,REQUIRED_WORKFLOWS}=require('../scripts/verify-production-release.cjs');
const head='a'.repeat(40),tree='b'.repeat(40);
const entries=[{path:'js/app.js',mode:'100644',type:'blob',sha:'c'.repeat(40)},{path:'data/movies.json',mode:'100644',type:'blob',sha:'d'.repeat(40)},{path:'data/source_registry.json',mode:'100644',type:'blob',sha:'e'.repeat(40)}];
function fixture(){const runs=REQUIRED_WORKFLOWS.map((path,i)=>({id:i+1,path,head_sha:head,event:'pull_request',updated_at:'2026-10-21T10:00:00Z',run_started_at:'2026-10-21T10:00:00Z',run_attempt:1,status:'completed',conclusion:'success'}));return {receipt:{schema_version:1,head_sha:head},currentEntries:entries,dirtyPaths:[],readJson:async route=>route.startsWith('/commits/')?{sha:head,commit:{tree:{sha:tree}}}:route.startsWith('/git/trees/')?{sha:tree,truncated:false,tree:entries}:{total_count:runs.length,workflow_runs:runs}};}
test('exact passing source permits a generated-data refresh and documentation change',async()=>{const f=fixture();f.currentEntries=[...entries.filter(e=>e.path!=='data/movies.json'),{path:'data/movies.json',mode:'100644',type:'blob',sha:'f'.repeat(40)},{path:'docs/status.md',mode:'100644',type:'blob',sha:'f'.repeat(40)}];f.dirtyPaths=['data/movies.json'];assert.equal((await verifyProof(f)).head_sha,head);});
test('award enrichment can refresh the generated box-office snapshot without invalidating executable CI proof',async()=>{const f=fixture();f.currentEntries=[...entries,{path:'data/boxoffice.json',mode:'100644',type:'blob',sha:'f'.repeat(40)}];f.dirtyPaths=['data/boxoffice.json'];assert.equal((await verifyProof(f)).head_sha,head);});
test('official streaming snapshot is generated data and does not invalidate executable CI proof',async()=>{const f=fixture();f.currentEntries=[...entries,{path:'data/streaming-official-current.json',type:'blob',mode:'100644',sha:'f'.repeat(40)}];f.dirtyPaths=['data/streaming-official-current.json'];assert.equal((await verifyProof(f)).head_sha,head);});
test('CI workflow changes require fresh production source proof',async()=>{for(const path of ['.github/workflows/update-tv-movie-broadcasts.yml','.github/workflows/development-stall-watchdog.yml']){const f=fixture();f.currentEntries=[...entries,{path,type:'blob',mode:'100644',sha:'f'.repeat(40)}];await assert.rejects(verifyProof(f),/source.*match/i);}});
test('code and source-policy changes each invalidate proof',async()=>{for(const path of ['js/app.js','data/source_registry.json']){const f=fixture();f.currentEntries=entries.map(e=>e.path===path?{...e,sha:'f'.repeat(40)}:e);await assert.rejects(verifyProof(f),/source.*match/i);}});
test('executable content cannot hide beneath the generated-data directory',async()=>{const f=fixture();f.currentEntries=[...entries,{path:'data/callback.js',type:'blob',mode:'100644',sha:'f'.repeat(40)}];await assert.rejects(verifyProof(f),/source.*match/i);});
test('backend routing and new unclassified data configuration require source proof',async()=>{for(const path of ['data/backend.json','data/new-config.json']){const f=fixture();f.currentEntries=[...entries,{path,type:'blob',mode:'100644',sha:'f'.repeat(40)}];await assert.rejects(verifyProof(f),/source.*match/i);}});
test('modified tracked source is rejected even when HEAD tree still matches',async()=>{const f=fixture();f.dirtyPaths=['js/app.js'];await assert.rejects(verifyProof(f),/modified.*source/i);});
test('source rejection names the unexpected path without disclosing file contents',async()=>{const f=fixture();f.dirtyPaths=['unexpected-runtime.json'];await assert.rejects(verifyProof(f),/unexpected-runtime\.json/);});
test('receipt-only updates do not create a self-reference',()=>{assert.equal(sourceDigest(entries),sourceDigest([...entries,{path:'quality/production-proof.json',type:'blob',mode:'100644',sha:'f'.repeat(40)}]));});
test('missing and malformed proof fail closed',async()=>{for(const receipt of [null,{}, {schema_version:1,head_sha:'main'}])await assert.rejects(verifyProof({...fixture(),receipt}),/receipt/i);});
test('newer failed or pending workflow defeats an older success',async()=>{for(const status of ['failure','pending','cancelled']){const f=fixture(),read=f.readJson;f.readJson=async route=>{const d=await read(route);if(d.workflow_runs)d.workflow_runs.push({...d.workflow_runs[0],id:999,status:status==='pending'?'in_progress':'completed',conclusion:status==='pending'?null:status});return d;};await assert.rejects(verifyProof(f),/workflow/i);}});
test('a later failed rerun of an older run defeats a newer-created success',async()=>{const f=fixture(),read=f.readJson;f.readJson=async route=>{const d=await read(route);if(d.workflow_runs){d.workflow_runs[0]={...d.workflow_runs[0],id:100,updated_at:'2026-10-21T10:00:00Z',run_started_at:'2026-10-21T10:00:00Z',run_attempt:1};d.workflow_runs.push({...d.workflow_runs[0],id:1,updated_at:'2026-10-21T11:00:00Z',run_started_at:'2026-10-21T11:00:00Z',run_attempt:2,conclusion:'failure'});}return d;};await assert.rejects(verifyProof(f),/workflow/i);});
test('missing workflow and wrong-head results are rejected',async()=>{for(const kind of ['missing','wrong-head']){const f=fixture(),read=f.readJson;f.readJson=async route=>{const d=await read(route);if(d.workflow_runs){if(kind==='missing')d.workflow_runs.pop();else d.workflow_runs[0].head_sha='f'.repeat(40);}return d;};await assert.rejects(verifyProof(f),/workflow/i);}});
test('incomplete or incorrectly bound remote tree fails closed',async()=>{for(const kind of ['truncated','tree','commit']){const f=fixture(),read=f.readJson;f.readJson=async route=>{const d=await read(route);if(kind==='truncated'&&d.tree)d.truncated=true;if(kind==='tree'&&d.tree)d.sha='f'.repeat(40);if(kind==='commit'&&d.commit)d.sha='f'.repeat(40);return d;};await assert.rejects(verifyProof(f),/tree|commit/i);}});
test('HTTP/API failure cannot be treated as verification success',async()=>{const f=fixture();f.readJson=async()=>{throw Error('HTTP403 rate limit')};await assert.rejects(verifyProof(f),/HTTP403/);});
test('unverified gitlink cannot hide executable source outside the blob inventory',()=>{assert.throws(()=>sourceDigest([...entries,{path:'vendor/runtime',type:'commit',mode:'160000',sha:'f'.repeat(40)}]),/unsupported.*source/i);});

test('every data file in data/us is refreshed daily, so a refresh does not look like unchecked source',()=>{
 const fs=require('node:fs'),path=require('node:path'),{relevant}=require('../scripts/verify-production-release.cjs');
 const files=fs.readdirSync(path.join(__dirname,'../data/us'));assert.ok(files.length);
 for(const name of files)assert.equal(relevant(`data/us/${name}`),false,name);
 assert.equal(relevant('data/us/other.js'),true);
});

/* A scheduled job writes data straight to main. A file it writes that is not registered as data makes the next update look like
   unchecked source, and every daily update stops until someone notices. */
test('every data file a scheduled workflow commits is registered as data',()=>{
 const fs=require('node:fs'),path=require('node:path'),{relevant}=require('../scripts/verify-production-release.cjs');
 const dir=path.join(__dirname,'../.github/workflows'),found=[];
 for(const file of fs.readdirSync(dir).filter(f=>/\.ya?ml$/.test(f))){
  const text=fs.readFileSync(path.join(dir,file),'utf8');if(!/^  schedule:/m.test(text.slice(0,text.indexOf('\njobs:'))))continue;
  for(const job of text.slice(text.indexOf('\njobs:')).split(/\n(?=  [\w-]+:\n)/).slice(1)){
   const when=(job.match(/^    if: (.*)$/m)||[])[1]||'';
   if(/!= 'schedule'/.test(when)||(/^inputs\./.test(when)&&!/== 'schedule'/.test(when)))continue; // started by hand only
   for(const [,line] of job.matchAll(/git add ([^\n|&;]*)/g))for(const name of line.replace(/["']/g,'').split(/\s+/))if(/^data\/[^*]+\.json$/.test(name))found.push([file,name]);
  }
 }
 assert.ok(found.some(([,n])=>n==='data/world-now.json')&&found.some(([,n])=>n==='data/movie-map-services.json')&&found.some(([,n])=>n==='data/en-catalog.json'));
 assert.ok(!found.some(([,n])=>n==='data/movie-map-adult.json'),'hand-started jobs are not counted');
 assert.deepEqual(found.filter(([,n])=>relevant(n)),[]);
});
