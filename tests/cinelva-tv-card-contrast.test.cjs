const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync('index.html','utf8');
test('TV cards take program and title colors from the active theme, so light theme text stays readable',()=>{
  assert.match(html,/html body \.tvMovieProgram,html body \.tvMovieTitle\{color:var\(--text,#202020\)!important\}/);
  assert.match(html,/html\[data-theme="light"\] body \.tvMovieTime\{color:#7a5a12\}/);
});
