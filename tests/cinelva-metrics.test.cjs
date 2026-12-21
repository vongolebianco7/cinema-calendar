const {test}=require('node:test'),assert=require('node:assert/strict');
const {createMetricHandler}=require('../backend/lib/metrics.cjs');
const request=(value,origin='https://cinelva.app')=>new Request('https://cinelva-api.vongole-bianco-7.workers.dev/api/metrics',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(value)});
test('only fixed event with no extra payload is accepted',async()=>{const rows=[],handler=createMetricHandler({enabled:true,store:{increment:async e=>rows.push(e)}});assert.equal((await handler(request({event:'search'}))).status,204);for(const input of [null,{}, {event:'unknown'},{event:'search',query:'private'}])assert.equal((await handler(request(input))).status,400);assert.deepEqual(rows,['search']);});
test('disabled collection and untrusted origin never reach DB; errors are private',async()=>{let calls=0;const store={increment:async()=>{calls++;throw Error('private SQL')}};assert.equal((await createMetricHandler({enabled:false,store})(request({event:'bookmark'}))).status,503);const handler=createMetricHandler({enabled:true,store});assert.equal((await handler(request({event:'bookmark'},'https://evil.test'))).status,403);const r=await handler(request({event:'bookmark'}));assert.equal(r.status,503);assert.equal(calls,1);assert.equal(r.headers.get('cache-control'),'no-store');assert.doesNotMatch(await r.text(),/private SQL/);});

test('search_miss keeps only short title-like terms and rejects personal-looking text',async()=>{const misses=[],handler=createMetricHandler({enabled:true,store:{increment:async()=>{},recordMiss:async t=>misses.push(t)}});
 assert.equal((await handler(request({event:'search_miss',term:'  マッドフェイト '}))).status,204);
 for(const term of ['','a','a'.repeat(41),'me@example.com','https://x.test','090123456789',123,null])assert.equal((await handler(request({event:'search_miss',term}))).status,400);
 assert.equal((await handler(request({event:'search_miss',term:'命案',query:'x'}))).status,400);
 assert.equal((await handler(request({event:'search_miss'}))).status,400);
 assert.deepEqual(misses,['マッドフェイト']);});
