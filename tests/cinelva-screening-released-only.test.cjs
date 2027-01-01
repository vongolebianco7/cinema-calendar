const test=require('node:test');
const assert=require('node:assert/strict');
const model=require('../js/screening-model-v7.js');
const movie={id:1,title:'大規模アクション',year:2026,genres:['Action','Science Fiction'],overview:'宇宙の戦闘と追跡'};

test('formats without a confirmed release are not judged or recommended',()=>{
  const rows=model.scoreMovie(movie,{});
  for(const row of rows.slice(1)){assert.equal(row.released,false);assert.equal(row.score,0);assert.equal(row.recommendable,false);}
  assert.equal(model.pickBest(rows).key,'standard');
  assert.match(rows[0].reason,/確認できていない/);
  assert.match(model.unconfirmedNote(rows),/IMAX、Dolby Cinema、4DX \/ MX4D、ScreenX/);
});

test('only confirmed formats are judged; an announced absence is not listed as unconfirmed',()=>{
  const rows=model.scoreMovie(movie,{default:{},films:{1:{dolby_cinema_release:true,official_imax_release:false}}});
  assert.deepEqual(rows.filter(r=>r.released).map(r=>r.key),['standard','dolby_cinema']);
  const note=model.unconfirmedNote(rows);
  assert.doesNotMatch(note,/IMAX|Dolby/);assert.match(note,/ScreenX/);
});

test('a Dolby master alone does not count as a Dolby Cinema release',()=>{
  const rows=model.scoreMovie(movie,{default:{},films:{1:{dolby_vision_master:true,dolby_atmos_mix:true}}});
  assert.equal(rows.find(r=>r.key==='dolby_cinema').released,false);
});

test('calendar and work search share one detail section with the same verdicts',()=>{
  const html=model.detailSection(movie,{default:{},films:{1:{official_imax_release:true}}});
  assert.match(html,/劇場で観るなら、どの上映方式？/);assert.match(html,/data-format-key="imax"/);
  assert.match(html,/data-format-key="screenx" data-released="false"/);assert.equal((html.match(/>おすすめ</g)||[]).length,1);
  for(const key of ['standard','imax','dolby_cinema','screenx','4dx','mx4d'])assert.ok(html.includes(`data-format-key="${key}"`),key);
  assert.doesNotMatch(html,/宇宙|戦闘|追跡/);
});

test('unconfirmed formats that suit the film appear only as hints, never as the pick',()=>{
  const musical={id:2,title:'ミュージカル作品',year:2016,genres:['Drama','Romance','Music'],overview:'歌とダンスのミュージカル。色彩豊かな夢の物語。'};
  const rows=model.scoreMovie(musical,{});
  assert.equal(model.pickBest(rows).key,'standard');
  const hints=model.affinityHints(rows,2);
  assert.ok(hints.length>=1&&hints.every(h=>h.score>=4));
  assert.ok(hints.some(h=>h.key==='dolby_cinema'));
  const announcedNone=model.scoreMovie(musical,{default:{},films:{2:{dolby_cinema_release:false}}});
  assert.ok(!model.affinityHints(announcedNone,3).some(h=>h.key==='dolby_cinema'));
});

test('surcharges on the cards match the price guide',()=>{
  const fs=require('node:fs');
  const guide=fs.readFileSync('js/cinelva-format-guide.js','utf8'),html=model.detailSection(movie,{});
  for(const key of ['imax','dolby_cinema','screenx','4dx','mx4d']){
    const [,min,max]=guide.match(new RegExp(`key: '${key}'[^\n]*?min: (\\d+), max: (\\d+)`));
    assert.ok(html.includes(`+${Number(min).toLocaleString('en-US')}〜${Number(max).toLocaleString('en-US')}円`),key);
  }
});

test('Doomsday recommends Dolby Cinema now that the extra footage plays in every version',()=>{
  const db=require('../data/screening_format_evidence.json');
  const html=model.detailSection({id:1003596,title:'アベンジャーズ／ドゥームズデイ',year:2026,genres:['Action','Science Fiction']},db);
  assert.match(html,/Dolby Atmos版あり/);
  assert.doesNotMatch(html,/sfxRelease|特別映像/);
  assert.match(html,/Dolby Cinema<\/b>(?:(?!sfxHead).)*おすすめ/s);
  assert.equal((html.match(/>おすすめ</g)||[]).length,1);
});

test('a release notice still takes the single recommendation badge',()=>{
  const notice={title:'認定上映',reason:'限定映像あり',url:'https://example.com/',label:'公式'};
  const html=model.detailSection(movie,{default:{},films:{1:{dolby_cinema_release:true,release_notice:notice}}});
  assert.match(html,/sfxRelease.*認定上映.*おすすめ.*example\.com/);
  assert.equal((html.match(/>おすすめ</g)||[]).length,1);
});

test('a Dolby Cinema release without film-specific data still says it is screened',()=>{
  const html=model.detailSection(movie,{default:{},films:{1:{dolby_cinema_release:true}}});
  assert.match(html,/Dolby Cinema上映あり/);assert.doesNotMatch(html,/Dolby版の情報は|sfxRelease/);
});

test('the showtimes link opens the partner page for listed films only, and a stale table hides it',()=>{
  const day=864e5,at=Date.parse('2027-01-01'),db={showtime_links:{checked_at:'2027-01-01',films:{1:223564}}};
  assert.match(model.showtimesHtml({id:1},db,at+day),/href="https:\/\/eigaland\.com\/movie\/223564\/booking"/);
  assert.equal(model.showtimesHtml({id:2},db,at),'');
  const search=model.showtimesHtml({id:2,title:"A'\"<b",_currentlyPlaying:true},db,at);
  assert.match(search,/href="https:\/\/filmarks\.com\/search\/movies\?q=A%27%22%3Cb"[^]*上映館を探す（Filmarks）/,'a film in cinemas without a number still gets a button');
  assert.match(model.showtimesSection({id:1},db,at),/劇場で観る<\/h3><a class="sfxShowtimes"/);assert.equal(model.showtimesSection({id:2,title:'x'},db,at),'');
  assert.equal(model.showtimesHtml({id:1},db,at+15*day),'');
  assert.match(model.showtimesHtml({id:1,_currentlyPlaying:true},db,at+15*day),/booking/);
  assert.equal(model.showtimesHtml({id:1},{showtime_links:{checked_at:'2027-01-01',films:{1:'"><script>'}}},at),'');
});
