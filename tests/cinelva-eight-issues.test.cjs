const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
const page=read('index.html'),ranking=read('rankings.html'),experience=read('experience.html'),search=read('search.html');
test('official CINELVA URL and legacy-preserving routing',()=>{
 assert.match(page,/rel="canonical" href="https:\/\/cinelva\.app\//);
 assert.match(page,/href="my-cinelva\/" class="heroAction ghost"/);
 assert.match(read('README.md'),/Legacy frontend origin/);
});
test('three-column calendar posters and balanced action layout on iPhone',()=>{
 assert.match(page,/streamingWeekMovies\{grid-template-columns:repeat\(3,minmax\(0,1fr\)\)!important/);
 assert.match(page,/\.heroActions\{display:grid!important;grid-template-columns:repeat\(2/);
});
test('ranking deduplicates normalized identity after gross sorting',()=>{
 assert.match(ranking,/seenBox\.has\(key\)/);
 assert.match(ranking,/replace\(\/\[/);
 const box=JSON.parse(read('data/boxoffice.json'));
 const rows=(box.by_year||{})['1994']||[];
 const normalized=rows.map(m=>String(m.title).normalize('NFKC').toLowerCase().replace(/[\s　・:：!！?？'’"“”]/g,''));
 assert.ok(new Set(normalized).size<rows.length,'fixture contains normalized duplicates to guard');
});
test('Interstellar receives explicit IMAX recommendation evidence',()=>{
 assert.match(experience,/interstellar/);
 assert.match(experience,/s\.IMAX=5/);
 assert.match(experience,/www\.imax\.com\/movie\/interstellar/);
});
test('cast links and poster fallback are present',()=>{
 assert.match(search,/URLSearchParams\(\/\^\\d\+\$\/\.test\(String\(id\)\)\?/);
 assert.match(search,/type:"person"/);
 assert.match(page,/function cinelvaCastLinks/);
 assert.match(page,/posterMissing/);
 assert.match(ranking,/img\.onerror=/);
});
test('automatic showtimes run only with owner approval recorded in the source registry',()=>{
 const wf=read('.github/workflows/update-theaters.yml');
 const reg=JSON.parse(read('data/source_registry.json')).sources.find(x=>x.id==='109cinemas');
 if(/if:\s*\$\{\{ false \}\}/.test(wf)){assert.notEqual(reg.mode,'approved');return;}
 assert.equal(reg.mode,'approved','enabled collector requires an approved registry entry');
 assert.match(reg.basis,/approved/i);
 assert.match(read('scripts/update_theaters.py'),/time\.sleep\(/,'collector must pace requests');
 assert.match(read('docs/cinelva-data-refresh-audit-20261017.md'),/Enabled/);
});
