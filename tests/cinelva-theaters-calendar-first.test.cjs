const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
test('theaters page leads with the price calendar, search follows',()=>{
 const html=fs.readFileSync('theaters.html','utf8');
 const calendar=html.indexOf('id="discounts"'),search=html.indexOf('id="directory"');
 assert.ok(calendar>0&&search>0,'both sections exist');
 assert.ok(calendar<search,'the price calendar is the first section under the hero');
});
