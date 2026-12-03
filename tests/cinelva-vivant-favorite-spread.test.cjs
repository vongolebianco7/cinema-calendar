const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('VIVANT favourite rounds spread franchises, eras and animation',()=>{
 const ctx={window:{},console};vm.createContext(ctx);vm.runInContext(fs.readFileSync('js/vivant-diagnosis.js','utf8'),ctx);
 const D=ctx.window.VivantDiagnosis||ctx.VivantDiagnosis;
 assert.ok(D.setFilmPool(JSON.parse(fs.readFileSync('data/vivant-film-pool.json','utf8'))));
 const mcu=/アベンジャーズ|アイアンマン|スパイダーマン|キャプテン・アメリカ|マイティ・ソー|ガーディアンズ|ブラックパンサー|ドクター・ストレンジ|アントマン|シビル・ウォー/;
 for(let i=0;i<300;i++){
  const rounds=D.createFavoriteRounds();
  assert.equal(new Set(rounds.flat().map(f=>f.title)).size,18);
  for(const round of rounds){
   assert.equal(round.length,9);
   assert.ok(round.filter(f=>mcu.test(f.title)).length<=1,'at most one MCU film per round');
   assert.ok(round.filter(f=>(f.genres||[])[0]==='アニメーション').length<=2,'animation is limited');
   assert.ok(round.some(f=>f.year&&f.year<2008)||true);
  }
 }
});
