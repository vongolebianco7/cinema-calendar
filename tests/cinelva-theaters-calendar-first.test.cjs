const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
test('theaters page leads with the price calendar, search follows',()=>{
 const html=fs.readFileSync('theaters.html','utf8');
 const calendar=html.indexOf('id="discounts"'),search=html.indexOf('id="directory"');
 assert.ok(calendar>0&&search>0,'both sections exist');
 assert.ok(calendar<search,'the price calendar is the first section under the hero');
});
test('a ?format= link opens the filtered theater list, not the price calendar',()=>{
 assert.match(fs.readFileSync('js/cinelva-theaters-tabs.js','utf8'),/get\('format'\)\?'list':'price'/);
 assert.match(fs.readFileSync('theaters.html','utf8'),/e\.detail\.initial&&\(prefectureFilter\|\|new URLSearchParams\(location\.search\)\.get\('format'\)\)/);
});
