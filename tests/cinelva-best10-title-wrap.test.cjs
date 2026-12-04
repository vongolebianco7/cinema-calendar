// Best 10 export: movie titles must wrap between words and never start a line with "ー" or similar.
const fs=require('node:fs'),vm=require('node:vm'),test=require('node:test'),assert=require('node:assert/strict');
const src=fs.readFileSync('js/my-cinemap-art.js','utf8');
const block=src.slice(src.indexOf('/*TITLE-WRAP-START*/'),src.indexOf('/*TITLE-WRAP-END*/'));
assert.ok(block.includes('function fittedLines'),'title wrap block is present');
const sandbox={};vm.createContext(sandbox);vm.runInContext(block+';this.fittedLines=fittedLines;this.NO_LINE_START=NO_LINE_START;',sandbox);
const ctx={font:'',measureText(t){const px=parseFloat(this.font.match(/(\d+(?:\.\d+)?)px/)[1]);let w=0;for(const ch of Array.from(t))w+=/[\x20-\x7e]/.test(ch)?.55*px:px;return {width:w}}};
// Column width in the 2-column portrait layout: about 7 full-width characters at the base size.
const size=50,width=size*7.4;
const fit=t=>sandbox.fittedLines(ctx,t,width,3,size,size*.82,'sans',400);
const titles=['プロジェクト・ヘイル・メアリー','オークストリートの異変','Michael／マイケル','オブセッション 災愛','シラート','バイオハザード','HELP/復讐島'];
test('no line starts with a character that is forbidden at line start',()=>{
  for(const t of titles){const {lines}=fit(t);
    for(const l of lines)assert.ok(l.length>0&&!sandbox.NO_LINE_START.has(Array.from(l)[0]),`${t}: bad line "${l}" in ${JSON.stringify(lines)}`);
    assert.equal(lines.join('').replace(/\s/g,''),t.replace(/\s/g,''),`${t}: text must not be lost`);
  }
});
test('long titles break between words',()=>{
  assert.equal(JSON.stringify(fit('プロジェクト・ヘイル・メアリー').lines),JSON.stringify(['プロジェクト・','ヘイル・メアリー']));
  const a=fit('オークストリートの異変').lines;
  assert.ok(a.length<=2&&a[0].startsWith('オークストリート'),`got ${JSON.stringify(a)}`);
  assert.equal(JSON.stringify(fit('Michael／マイケル').lines),JSON.stringify(['Michael／','マイケル']));
});
test('a title with a lone long vowel mark is never produced even without word segmentation',()=>{
  const noSeg=vm.createContext({});vm.runInContext(block+';this.fittedLines=fittedLines;this.NO_LINE_START=NO_LINE_START;Intl.Segmenter=undefined;',noSeg);
  for(const t of titles){const {lines}=noSeg.fittedLines(ctx,t,width,3,size,size*.82,'sans',400);
    for(const l of lines)assert.ok(!noSeg.NO_LINE_START.has(Array.from(l)[0]),`${t}: ${JSON.stringify(lines)}`);}
});
