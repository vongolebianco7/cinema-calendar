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
test('lists show subscription labels only on request and only for flat-rate services',()=>{
  const rankings=fs.readFileSync('rankings.html','utf8'),discover=fs.readFileSync('discover.html','utf8');
  assert.doesNotMatch(rankings,/a\?\.ads/);
  assert.match(rankings,/#grid:not\(\.awardGrid\):not\(\[data-show-svc\]\) \.rankSvc\{display:none\}/);
  assert.match(rankings,/配信サブスクを表示/);
  assert.match(discover,/body:not\(\[data-show-svc\]\) \.presetCardServices\{display:none\}/);
});
