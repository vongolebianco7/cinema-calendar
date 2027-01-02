const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const {scoreTable,addFallback,applyScores}=require('../scripts/unify-scores.cjs');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const availability={movies:{1:{score:7,votes:50,details_checked_at:'2026-12-01T00:00:00Z'},2:{score:9,votes:3,details_checked_at:'2027-01-02T00:00:00Z'},3:{score:10,votes:0}}};
const community={scores:{'id:1':[6.5,'2027-01-01T00:00:00Z'],'id:2':[8,'2026-12-01T00:00:00Z'],'id:4':[0,'2027-01-01T00:00:00Z']}};
test('every list gets the most recently checked score',()=>{
  const rows={movies:[{id:1,title:'A',score:7.7},{tmdbId:2,title:'B'},{id:3,title:'C',score:0},{id:4,title:'D',score:0},{id:1,title:'A',score:0,votes:0}]};
  applyScores(rows,scoreTable(availability,community));
  assert.deepEqual(rows.movies.map(m=>m.score),[6.5,9,0,0,6.5]);
  assert.equal(rows.movies[4].votes,50);
});
test('a borrowed score only fills gaps',()=>{
  const table=scoreTable(availability,community);addFallback(table,[{id:129,title:'G',score:8.5,votes:9}]);
  const rows=[{id:129,title:'G'},{id:129,title:'G',score:8.4}];applyScores(rows,table);
  assert.deepEqual(rows.map(m=>m.score),[8.5,8.4]);
});
test('the detail screen shows the score of the list it was opened from',()=>{
  const html=read('search.html'),src=html.slice(html.indexOf('function seenScores('),html.indexOf('function dnaRoleNote('));
  const store={},sessionStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=v}};
  const keep=new Function('sessionStorage','movieTmdbId',`${src};return keepScore`)(sessionStorage,m=>m.id);
  store['cinelva.shownScores']='{"5":6.9}';
  assert.equal(keep({id:5,score:7.3}),6.9);          // opened from a list that showed 6.9
  assert.equal(keep({id:5,score:7.1},true),7.1);     // a search result shows its own
  assert.equal(keep({id:6,score:7.3,votes:4}),7.3);  // the list had none: kept for the way back
  assert.equal(JSON.parse(store['cinelva.shownScores'])[6],7.3);
  assert.equal(keep({id:7,score:10,votes:0}),0);
  assert.match(html,/function renderDetail\(m\)\{if\(globalThis\.keepScore\)m\.score=keepScore\(m\);/);
});
test('related works in the calendar detail use the same five-point scale',()=>assert.match(read('index.html'),/' · ★ '\+\(Number\(w\.score\)\/2\)\.toFixed\(1\)/));
