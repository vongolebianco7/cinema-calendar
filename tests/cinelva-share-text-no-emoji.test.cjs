const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs');
// X（Twitter）に投稿する文面には絵文字を入れない。
const EMOJI=/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{FE0F}]/u;
test('映画数珠つなぎ share text has no emoji',()=>{
  const s=fs.readFileSync('chain-quiz.html','utf8'),m=s.match(/return \{ix,nm,nxt,text:('[^\n]*)\}\}/);
  assert.ok(m,'share text found');assert.doesNotMatch(m[1],EMOJI);
  assert.match(m[1],/#映画数珠つなぎ #Cinelva/);
});
