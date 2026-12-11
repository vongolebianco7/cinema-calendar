const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync('index.html','utf8');
test('TV cards take program and title colors from the active theme, so light theme text stays readable',()=>{
  assert.match(html,/html body \.tvMovieProgram,html body \.tvMovieTitle\{color:var\(--text,#202020\)!important\}/);
  assert.match(html,/html\[data-theme="light"\] body \.tvMovieTime\{color:#7a5a12\}/);
});

test('TV channel chip keeps its own channel colour with readable text (not light bg + white text)', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'index.html'), 'utf8');
  assert.doesNotMatch(src, /\.tvMovieChannel\{background:var\(--chip/);
  assert.match(src, /tvMovieChannel" style="background:'\+tvChannelColor\(m\.service\)\+';color:'\+\(m\.service==="日本テレビ"\?"#1a1a1a":"#fff"\)/);
});
