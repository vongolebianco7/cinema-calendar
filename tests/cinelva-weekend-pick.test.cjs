const {test}=require('node:test'),assert=require('node:assert/strict');
const api=require('../js/cinelva-weekend-pick.js');
const movies=[
 {id:1,title:'A',score:7,votes:500,popularity:50,director:'X',genres:['ドラマ'],runtime:100},
 {id:2,title:'B',score:8,votes:500,popularity:50,director:'Y',genres:['アクション'],runtime:150},
 {id:3,title:'C',score:6,votes:500,popularity:10,director:'Z',genres:['ホラー'],runtime:90},
 {id:4,title:'D',score:7.5,votes:500,popularity:20,director:'W',genres:['ドラマ'],runtime:110},
];
test('watched films are never picked',()=>{
 const r=api.pick(movies,[{id:'2',watched:true,rating:5}],{count:10});
 assert.ok(!r.picks.some(p=>String(p.movie.id)==='2'));
});
test('high ratings pull the same genre and director up; low ratings push down',()=>{
 const records=[{id:'90',rating:5,genres:['ホラー'],director:'Z'},{id:'91',rating:1,genres:['アクション'],director:'Q'}];
 const r=api.pick(movies,records,{count:4});
 assert.equal(r.personal,true);
 assert.equal(r.picks[0].movie.id,3);
 assert.equal(r.picks[0].reasons[0].kind,'director');
 assert.match(api.reasonText(r.picks[0],true),/Z/);
});
test('without ratings it falls back to quality and says so',()=>{
 const r=api.pick(movies,[],{count:2});
 assert.equal(r.personal,false);
 assert.equal(r.picks[0].movie.id,2);
});
test('runtime limit and rotation',()=>{
 const r=api.pick(movies,[],{count:10,maxRuntime:120});
 assert.deepEqual(r.picks.map(p=>p.movie.id).sort(),[1,3,4]);
 const a=api.pick(movies,[],{count:2,offset:0}),b=api.pick(movies,[],{count:2,offset:1});
 assert.notDeepEqual(a.picks.map(p=>p.movie.id),b.picks.map(p=>p.movie.id));
});
