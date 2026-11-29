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
 assert.deepEqual(config.redirects,[{source:'/cinelva/:path*',destination:'/:splat',permanent:false}]);
});
test('Cloudflare policy is loaded from current source, not a cached value',()=>{
 const root=fs.mkdtempSync(require('node:os').tmpdir()+'/cinelva-headers-');
 try{fs.copyFileSync('_headers',root+'/_headers');fs.copyFileSync('_redirects',root+'/_redirects');fs.appendFileSync(root+'/_headers',"  X-Test: refreshed\n");assert.ok(readSourceConfiguration('cloudflare',{root}).headers[0].headers.some(h=>h.key==='X-Test'));}finally{fs.rmSync(root,{recursive:true,force:true});}
});
