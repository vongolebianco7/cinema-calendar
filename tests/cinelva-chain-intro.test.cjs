const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs');
// 映画数珠つなぎは、いきなり出題せず、ルール説明とスタートボタンのある入口画面から始める。
test('chain quiz starts from an intro screen with a start button',()=>{
  const s=fs.readFileSync('chain-quiz.html','utf8');
  assert.match(s,/<section id="intro">/);
  assert.match(s,/<button[^>]*id="startBtn"[^>]*disabled>スタート<\/button>/);
  assert.match(s,/<section id="game" hidden>/,'game is hidden until start');
  assert.match(s,/b\.onclick=\(\)=>\{\$\('intro'\)\.hidden=true;\$\('game'\)\.hidden=false;newGame\(\)/);
  assert.doesNotMatch(s,/\n newGame\(\);\n/,'no auto start on load');
});
