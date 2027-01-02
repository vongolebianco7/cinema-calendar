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
test('a film related to a high-rated one comes first and names it',()=>{
 const rows=movies.map(m=>m.id===3?{...m,score:7.2,related:[90]}:m);
 const r=api.pick(rows,[{id:'90',title:'好きな映画',rating:5,genres:['SF']}],{count:4});
 assert.equal(r.personal,true);
 assert.equal(r.picks[0].movie.id,3);
 assert.match(api.reasonText(r.picks[0]),/「好きな映画」を★5/);
});
test('sharing only a genre is never presented as a personal reason',()=>{
 const r=api.pick(movies,[{id:'90',title:'T',rating:5,genres:['ホラー']}],{count:4});
 assert.equal(r.personal,false);
 assert.ok(r.picks.every(p=>p.reasons.length===0));
});
test('same director links to the rated film; a disliked link pushes down',()=>{
 const rows=movies.map(m=>m.id===2?{...m,score:7,related:[91]}:m.id===3?{...m,score:7.2}:m);
 const r=api.pick(rows,[{id:'90',title:'T',rating:4.5,director:'Z'},{id:'91',title:'U',rating:1}],{count:4});
 assert.equal(r.picks[0].movie.id,3);
 assert.equal(r.picks[0].reasons[0].kind,'director');
 assert.equal(r.picks.at(-1).movie.id,2);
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

test('this weekend: a new film by a director with a strong record leads, one already streaming or weeks old waits',()=>{
 const now=Date.parse('2027-01-01T12:00:00+09:00'),base={score:7.2,votes:400,popularity:10,genres:['ドラマ'],runtime:110};
 const rows=[{...base,id:1,title:'古い',date:'2026-10-20'},{...base,id:2,title:'新作',date:'2026-12-25',director:'監督',record:7.6,work:'代表作'},{...base,id:3,title:'配信済み',date:'2026-12-25',record:7.6,streaming:1},{...base,id:4,title:'大作',date:'2026-12-18',score:6.3,popularity:900,votes:2000}];
 const r=api.pick(rows,[],{count:4,now});
 assert.equal(r.picks[0].movie.id,2);assert.equal(api.reasonText(r.picks[0]),'','no line about the director');
});
test('words that many films share are no reason; a rare shared theme is',()=>{
 const rows=Array.from({length:20},(_,i)=>({id:i+10,title:'x'+i,score:7,votes:100,genres:[],keywords:[1,2,100+i]}));
 rows.push({id:50,title:'近い',score:7,votes:100,genres:[],keywords:[1,2,900,901]});
 const details=new Map([['90',{id:90,keywords:[1,2,900,901]}]]),r=api.pick(rows,[{id:'90',title:'好き',rating:5}],{count:21,details});
 assert.deepEqual(r.picks.filter(p=>p.reasons.length).map(p=>p.movie.id),[50]);
});
test('every pick shows its rating on the five-point scale of the film cards, and never names a director or actor',()=>{
 assert.equal(api.metaOf({year:'2026',runtime:150,score:8.2,votes:900}),'2026・150分・評価 4.1');
 assert.equal(api.metaOf({year:'2026',runtime:150,score:0,votes:0}),'2026・150分');
 for(const kind of ['director','cast'])assert.equal(api.reasonText({reasons:[{kind,label:'だれか',title:'X',rating:5}],movie:{}}),'「X」を★5にしたあなたに');
});
