'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {runIsOn,isRevivalRunning}=require('../js/cinelva-now-playing.js'),model=require('../js/screening-model-v7.js');
const at=day=>Date.parse(day+'T12:00:00+09:00');
test('a revival is in cinemas from its first day to its last, by end date or by weeks',()=>{
  const run={date:'2027-01-08',end_date:'2027-01-21'},weeks={date:'2027-01-08',limited_weeks:2};
  for(const row of [run,weeks]){assert.equal(runIsOn(row,at('2027-01-07')),false);assert.equal(runIsOn(row,at('2027-01-08')),true);assert.equal(runIsOn(row,at('2027-01-21')),true);assert.equal(runIsOn(row,at('2027-01-22')),false);}
  assert.equal(runIsOn({date:'2027-01-08'},at('2027-01-09')),false,'a run without a known end is not assumed');
});
test('a running revival without a partner number still gets a cinema search, an ended one gets nothing',()=>{
  assert.match(model.showtimesSection({id:5,title:'ミスト',_inCinemas:true},{}),/上映館を探す（Filmarks）/);assert.equal(model.showtimesSection({id:5,title:'ミスト'},{}),'');
});
test('the revival lists are read by film id',async()=>{
  const today=new Date(Date.now()+9*3600e3).toISOString().slice(0,10),old=globalThis.fetch;
  globalThis.fetch=async url=>({ok:true,json:async()=>({screenings:/special/.test(url)?[{id:9833,date:today,end_date:today}]:[]})});
  try{assert.equal(await isRevivalRunning(9833),true);assert.equal(await isRevivalRunning(1),false);}finally{globalThis.fetch=old;}
});
test('both detail screens ask about revivals',()=>{for(const f of ['index.html','search.html'])assert.match(fs.readFileSync(f,'utf8'),/isRevivalRunning/);});
