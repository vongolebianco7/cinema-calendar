const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {stripTypeScriptTypes}=require('node:module');
const src=stripTypeScriptTypes(fs.readFileSync(__dirname+'/../backend/lib/http.ts','utf8'),{mode:'transform'}).replaceAll('export async function ','async function ').replaceAll('export function ','function ').replace(/^export /gm,'');
const ctx={Response,Request,URL,Headers,Map,Object,Math,Number,String};
vm.runInNewContext(src+';globalThis.json=json;',ctx);
const get=(path,init)=>ctx.json({ok:1},init,new Request('https://x.test'+path)).headers.get('cache-control');
test('successful catalog reads are browser-cacheable',()=>{
 assert.match(get('/api/calendar'),/max-age=300/);
 assert.match(get('/api/movies?q=a'),/max-age=300/);
});
test('errors, live status and feedback are never cached',()=>{
 assert.equal(get('/api/calendar',{status:502}),'no-store');
 assert.equal(get('/api/health'),'no-store');
 assert.equal(get('/api/status'),'no-store');
 assert.equal(get('/api/feedback'),'no-store');
});
test('explicit Cache-Control is respected',()=>{
 assert.equal(get('/api/critic-videos',{status:410,headers:{'Cache-Control':'public, max-age=86400'}}),'public, max-age=86400');
});
