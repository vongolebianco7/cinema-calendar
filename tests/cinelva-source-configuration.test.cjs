const{test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {readSourceConfiguration}=require('../scripts/source-configuration.cjs');
test('Cloudflare Pages headers and redirects are read from their deployed files',()=>{
 const config=readSourceConfiguration('cloudflare');
 assert.equal(config.outputDirectory,'public');
 assert.equal(config.buildCommand,'node scripts/build-static.cjs');
 const headers=Object.fromEntries(config.headers[0].headers.map(h=>[h.key.toLowerCase(),h.value]));
 assert.equal(headers['x-content-type-options'],'nosniff');
 assert.equal(headers['referrer-policy'],'strict-origin');
 assert.ok(headers['content-security-policy'].includes('https://cinelva-api.vongole-bianco-7.workers.dev'));
 assert.deepEqual(config.headers.slice(1).map(group=>group.source),['/poster-quiz.html','/poster-quiz','/chain-quiz.html','/chain-quiz']);
 assert.ok(config.headers.slice(1).every(group=>group.headers.some(header=>header.key==='Cache-Control'&&header.value==='no-cache, must-revalidate')));
 assert.deepEqual(config.redirects,[{source:'/best10',destination:'/my-best10',permanent:false},{source:'/best10/',destination:'/my-best10',permanent:false},{source:'/cinelva/:path*',destination:'/:splat',permanent:false},{source:'/streaming.html',destination:'/discover.html?view=streaming',permanent:true},{source:'/streaming',destination:'/discover?view=streaming',permanent:true},{source:'/preview/ocean',destination:'/my-cinelva/',permanent:true},{source:'/preview/ocean/:path*',destination:'/my-cinelva/',permanent:true},{source:'/vivant-diagnosis.html',destination:'/house-diagnosis',permanent:true},{source:'/vivant-diagnosis',destination:'/house-diagnosis',permanent:true},{source:'/critic.html',destination:'/search',permanent:true},{source:'/critic',destination:'/search',permanent:true},{source:'/en/critic.html',destination:'/en/search',permanent:true},{source:'/en/critic',destination:'/en/search',permanent:true}]);
});
test('Cloudflare policy is loaded from current source, not a cached value',()=>{
 const root=fs.mkdtempSync(require('node:os').tmpdir()+'/cinelva-headers-');
 try{fs.copyFileSync('_headers',root+'/_headers');fs.copyFileSync('_redirects',root+'/_redirects');fs.appendFileSync(root+'/_headers',"\n/*\n  X-Test: refreshed\n");assert.ok(readSourceConfiguration('cloudflare',{root}).headers.some(group=>group.headers.some(h=>h.key==='X-Test')));}finally{fs.rmSync(root,{recursive:true,force:true});}
});
