const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
test('both detail screens lead with a large audience score and keep its source',()=>{
  for(const f of ['index.html','search.html']){const s=read(f);assert.match(s,/class="tmdbScore'/,f);assert.match(s,/<small>見た人の評価（TMDB）<\/small>/,f)}
  assert.match(read('assets/theme.css'),/\.tmdbScore em:not\(#_\)\{font-style:normal;font-size:var\(--type-title-1\)/);
  assert.match(read("i18n/en-pages.json"),/"見た人の評価（TMDB）", "Audience score \(TMDB\)"/);
});
