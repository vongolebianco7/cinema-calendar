'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const Strip=require('../js/cinelva-people-strip.js');
test('a director link identifies the person by id, with a name fallback',()=>{
 assert.equal(Strip.href({id:525,name:'監督'},'director'),'search.html?'+new URLSearchParams({person:'525',role:'director',search:'監督'}));
 assert.equal(Strip.href('名前だけ','cast'),'search.html?'+new URLSearchParams({search:'名前だけ',type:'person'}));
});
test('faces are shown when a safe photo path exists and names are escaped',()=>{
 assert.match(Strip.list([{id:1,name:'A',profile_path:'/a1.jpg'}],'cast'),/image\.tmdb\.org\/t\/p\/w185\/a1\.jpg/);
 const html=Strip.list([{id:2,name:'<b>',profile_path:'https://evil.example/x.jpg'}],'cast');
 assert.doesNotMatch(html,/<img|<b>/);
});
test('the search page is recognised with and without the .html extension',()=>{
 const source=fs.readFileSync('js/cinelva-global-search.js','utf8'),pattern=vm.runInNewContext(source.match(/const onSearchPage=(\/.+?\/)\.test/)[1]);
 for(const path of ['/search','/search.html','/cinelva/search'])assert.ok(pattern.test(path),path);
 for(const path of ['/','/discover','/research'])assert.ok(!pattern.test(path),path);
});
