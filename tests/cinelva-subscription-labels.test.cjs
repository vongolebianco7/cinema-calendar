const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ctx={};vm.createContext(ctx);vm.runInContext(fs.readFileSync('js/cinelva-service-tags.js','utf8'),ctx);
const tags=ctx.CinelvaServiceTags;
test('ad-tier names fold into the main service and channel add-ons are not main services',()=>{
  assert.equal(tags.isMain('Amazon Prime Video with Ads'),true);
  assert.equal(tags.isMain('Netflix Standard with Ads'),true);
  assert.equal(tags.isMain('Anime Times Amazon Channel'),false);
  const html=tags.list(['Amazon Prime Video with Ads','Prime Video']);
  assert.equal((html.match(/svcTag /g)||[]).length,1);
});
test('lists always show subscription labels, only for flat-rate services',()=>{
  const rankings=fs.readFileSync('rankings.html','utf8'),discover=fs.readFileSync('discover.html','utf8');
  assert.doesNotMatch(rankings,/a\?\.ads/);
  assert.doesNotMatch(rankings,/data-show-svc|svcToggle/);
  assert.doesNotMatch(discover,/data-show-svc|svcToggle/);
});
