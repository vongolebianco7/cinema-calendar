const fs=require('fs');
const assert=require('assert');
assert.ok(fs.existsSync('js/screening-model-v7.js'),'shared screening model must exist');
const model=require('../js/screening-model-v7.js');
const evidence=JSON.parse(fs.readFileSync('data/screening_format_evidence.json','utf8'));
const score=(movie)=>model.scoreMovie(movie,evidence);
const by=(rows,key)=>rows.find(x=>x.key===key);

function movie(title,year,extra={}){return {title,year,genres:[],overview:'',...extra}}

let r=score(movie('The Dark Knight',2008,{id:155,genres:['Action','Crime','Drama'],overview:'Batman confronts the Joker amid chases, vehicles, explosions and city-scale action.'}));
assert.equal(by(r,'imax').score,5,'The Dark Knight IMAX must be 5 with official IMAX capture/expanded presentation evidence');
assert.ok(by(r,'standard').score>=3&&by(r,'standard').score<=4,'standard must stay 3-4');

r=score(movie('The Batman',2022,{id:414906,genres:['Crime','Mystery','Thriller'],overview:'A dark rain-soaked Gotham detective story with a major Batmobile chase, explosions, deep bass, score and night cinematography.'}));
assert.equal(by(r,'dolby_cinema').score,5,'The Batman Dolby Cinema must be 5 when official Vision+Atmos and strong picture/audio traits align');
assert.equal(by(r,'imax').score,0,'The Batman IMAX gets no score: no confirmed IMAX capture or expanded aspect ratio (screen upscaling only)');
assert.equal(by(r,'imax').recommendable,false,'unscored IMAX is never recommended');
assert.equal(by(r,'motion').score,4,'The Batman 4DX/MX4D should recognize the major Batmobile set piece and physical effects');

r=score(movie('Nomadland',2020,{id:581734,genres:['Drama'],overview:'A quiet contemplative journey through vast American landscapes, open roads, deserts and wide horizons.'}));
assert.equal(by(r,'motion').score,2,'Nomadland motion should stay low');
assert.equal(by(r,'screenx').score,4,'Nomadland ScreenX should recognize spatial breadth despite quiet pacing');

r=score(movie('THE FIRST SLAM DUNK',2022,{id:783675,genres:['Animation','Drama','Sport'],overview:'A basketball game driven by sprinting, jumping, collisions, ball impacts, crowd sound, court spacing and rapid lateral movement.'}));
assert.equal(by(r,'imax').score,0,'The First Slam Dunk IMAX gets no score without IMAX capture/expanded-ratio evidence');
assert.equal(by(r,'dolby_cinema').score,4,'The First Slam Dunk Dolby should reflect strong sound and solid visuals');
assert.equal(by(r,'motion').score,2,'The First Slam Dunk motion is capped: animation is not a fit for motion-seat formats (product decision)');
assert.equal(by(r,'screenx').score,4,'The First Slam Dunk ScreenX should reflect court breadth and lateral movement');

r=score(movie('Spider-Man: Brand New Day',2026,{id:969681,genres:['Science Fiction','Action','Adventure'],overview:'Spider-Man returns in a large-scale superhero action film with major action set pieces, city movement, impacts and spectacle.'}));
assert.equal(by(r,'imax').score,0,'Spider-Man: Brand New Day IMAX: an official IMAX release alone earns no score without capture/expanded-ratio evidence');
assert.equal(by(r,'imax').verifiedVersion,false,'an IMAX release without capture/ratio evidence is not a verified IMAX version');

r=score(movie('Disclosure Day',2026,{genres:['Science Fiction','Drama'],overview:'A Steven Spielberg event film built around large-scale science-fiction spectacle, cinematic scale and immersive sound.'}));
assert.equal(by(r,'imax').score,0,'Disclosure Day IMAX: official IMAX release alone earns no score until capture/expanded-ratio evidence is added');

r=score(movie('The Odyssey',2026,{genres:['Action','Adventure','Drama'],overview:'Christopher Nolan epic shot entirely on IMAX film cameras and presented in IMAX 70mm with an expansive large-format image.'}));
assert.equal(by(r,'imax').score,5,'The Odyssey IMAX must be 5 because the film was shot entirely with IMAX film cameras and has 1.43:1 IMAX 70mm presentation');

r=score(movie('アベンジャーズ／ドゥームズデイ',2026,{id:1003596,genres:['サイエンスフィクション','アクション','アドベンチャー'],overview:'異なる3つの世界から集いし愛すべき英雄たちが、破滅的な衝突の運命に直面する。'}));
{const best=r.reduce((a,b)=>b.score>a.score?b:a,r[0]);assert.notEqual(best.key,'standard','action+SF/adventure blockbusters must not default to standard even with a short overview');}

// word boundaries: "heart"/"start" must not count as "art"/visual, "Oscar" must not count as "car"/action
{const a=model.extractedTraits(movie('Heart Start',2025,{overview:'A heartfelt start for an Oscar winner.'}));const b=model.extractedTraits(movie('X',2025,{overview:''}));
assert.deepEqual(a,b,'substrings inside longer English words must not trigger traits');}
// keywords from TMDB feed traits
{const k=model.extractedTraits(movie('K',2026,{keywords:['superhero','explosion','spectacle']}));assert.ok(k.setpiece>=3&&k.motion>=3,'TMDB keywords must contribute to traits');}
// ties: a special format beats standard at the same score
assert.equal(model.pickBest([{key:'standard',score:4,verifiedVersion:true},{key:'dolby_cinema',score:4,verifiedVersion:false}]).key,'dolby_cinema','special format wins a tie against standard');
assert.equal(model.pickBest([{key:'standard',score:4},{key:'imax',score:3}]).key,'standard','standard still wins when strictly higher');
assert.equal(model.pickBest([{key:'standard',score:3},{key:'imax',score:4,verifiedVersion:false},{key:'dolby_cinema',score:4,verifiedVersion:true}]).key,'dolby_cinema','verified version wins ties between special formats');

// vehicles drive 4DX/MX4D fit
{const rows=score(movie('Sky Pilot',2026,{genres:['アクション','ドラマ'],overview:'伝説のパイロットが戦闘機で超低空飛行の極秘任務に挑む。'}));
assert.ok(by(rows,'motion').score>=4,'fighter-jet action must score 4DX/MX4D fit >= 4');
assert.equal(by(rows,'motion').recommendable,false,'4DX/MX4D without a confirmed version must not be the headline pick');
assert.notEqual(model.pickBest(rows).key,'standard','a vehicle-driven action film must not default to standard');}
{const rows=score(movie('Family Trip',2026,{genres:['ドラマ'],overview:'飛行機で故郷へ帰る家族の会話劇。'}));
assert.ok(by(rows,'motion').score<=3,'a passing vehicle mention in a drama must not make 4DX/MX4D a strong fit');}
{const rows=score(movie('Long Ride',2026,{genres:['アクション','アドベンチャー'],overview:'カーチェイスと戦闘機の空中戦が続く。',runtime:175}));
assert.ok(by(rows,'motion').score<=3,'very long films are capped for motion formats unless officially confirmed');
assert.ok(/疲れやすい/.test(by(rows,'motion').reason),'long-runtime caveat must be explained');}
{const db={default:evidence.default,films:{'9001':{official_4dx:true,official_screenx:false}}};
const rows=model.scoreMovie(movie('Race',2026,{id:9001,genres:['アクション'],overview:'カーチェイスとカーレースが連続する。'}),db);
assert.equal(model.pickBest(rows).key,'motion','confirmed 4DX version with strong ride fit becomes the headline pick');
assert.equal(by(rows,'motion').name,'4DX','confirmed 4DX-only release is labelled 4DX');
assert.equal(by(rows,'screenx').unavailable,true,'explicit official_screenx:false marks ScreenX as unavailable');
assert.equal(by(rows,'screenx').recommendable,false,'unavailable formats are never recommended');}

// product decision: animation never fits motion-seat formats
{const db={default:evidence.default,films:{'9002':{official_4dx:true}}};
const rows=model.scoreMovie(movie('Anime Race',2026,{id:9002,genres:['アニメーション','アクション'],overview:'カーチェイスと戦闘機の空中戦。'}),db);
assert.ok(by(rows,'motion').score<=2,'animation must stay <=2 for 4DX/MX4D');
assert.notEqual(model.pickBest(rows).key,'motion','animation must never get 4DX/MX4D as the headline pick');}

// curated Japanese release data
{const rows=score(movie('アベンジャーズ／ドゥームズデイ',2026,{id:1003596,genres:['サイエンスフィクション','アクション','アドベンチャー'],runtime:165}));
assert.equal(by(rows,'imax').unavailable,true,'Doomsday has no Japanese IMAX release');
assert.equal(model.pickBest(rows).key,'dolby_cinema','Doomsday headline pick is Dolby Cinema');}
{const rows=score(movie('デューン 砂の惑星PART3',2026,{id:1170608,genres:['サイエンスフィクション','アドベンチャー'],runtime:150}));
assert.equal(model.pickBest(rows).key,'imax','Dune: Part Three (Filmed For IMAX) headline pick is IMAX');}

// live formats from official theater schedules confirm authored versions
{const db={default:evidence.default,films:{},title_fixtures:{},live_formats:{titles:{[model.normTitle('Ride Hard')]:{formats:['4dx','screenx'],theaters:2,last_seen:'2026-12-01'}}}};
const rows=model.scoreMovie(movie('Ride Hard',2026,{genres:['アクション'],overview:'カーチェイスとカーレースが続く。'}),db);
assert.equal(by(rows,'motion').verifiedVersion,true,'4DX seen on an official schedule counts as a confirmed version');
assert.equal(by(rows,'screenx').verifiedVersion,true,'ScreenX seen on an official schedule counts as a confirmed version');
assert.ok(by(rows,'motion').sources.some(s=>/上映スケジュール/.test(s.label)),'live schedule is cited as a source');
assert.equal(model.normTitle('『ゴジラ－0.0』'),model.normTitle('ゴジラ-0.0'),'Japanese quote brackets are ignored');
{const db2={default:evidence.default,live_formats:{titles:{[model.normTitle('ザ・ファーザー・ミスアド')]:{formats:['imax'],theaters:1}}}};
assert.equal(model.evidenceFor(movie('ザ・ファーザー・ミスアドベンチャー・オブ・クリフ・ブース',2026),db2).official_imax_release,true,'truncated schedule titles match by unique prefix');}
assert.equal(model.normTitle('アベンジャーズ／ドゥームズデイ[4DX・字幕]'),model.normTitle('アベンジャーズ/ドゥームズデイ'),'schedule tags and full-width punctuation are normalised');}

r=score(movie('Quiet Romance',2025,{genres:['Romance','Drama'],overview:'Two people talk quietly in small rooms and cafes.'}));
assert.equal(by(r,'standard').score,4,'standard rises to 4 when no special format has a strong case');
for(const key of ['motion','screenx']) assert.ok(by(r,key).score>=2,'special formats must not drop below 2 merely from missing evidence');
assert.equal(by(r,'imax').score,0,'IMAX is the one exception: without IMAX capture/expanded-ratio evidence it is unscored, not 2');

for(const rows of [r]) for(const x of rows) assert.ok(!/おすすめ|評価します|一択|最優先/.test(x.reason||''),'reasons must be descriptive, not directive');

const idx=fs.readFileSync('index.html','utf8');
const search=fs.readFileSync('search.html','utf8');
for(const html of [idx,search]){
  assert.ok(html.includes('js/screening-model-v7.js'),'both pages must use the shared model');
  assert.ok(!html.includes('formatHeroTitle'),'top-level final verdict area must be removed');
}
console.log('screening v7 benchmark suite passed');

// scheduled showtime runs must only touch generated data, never receipt-covered source
{const guard=require('./verify-production-release.cjs');
assert.equal(guard.relevant('data/screening_live_formats.json'),false,'live formats are generated data');
assert.equal(guard.relevant('data/screening_format_evidence.json'),true,'curated evidence stays receipt-covered');
const wf=require('fs').readFileSync(require('path').join(__dirname,'..','.github/workflows/update-theaters.yml'),'utf8');
assert.ok(!/git add[^\n]*screening_format_evidence/.test(wf),'theater workflow must not commit curated evidence');}
console.log('live-format guard checks passed');

// product decision: IMAX is scored only for films with IMAX capture or an IMAX expanded aspect ratio.
{const mk=(e,genres=['Action','Science Fiction','Adventure'])=>{const db={default:evidence.default,films:{'9100':e}};return model.scoreMovie(movie('IMAX Policy',2026,{id:9100,genres,overview:'A large-scale spectacle with major action set pieces, explosions, deep bass and sweeping city destruction.'}),db)};
let rows=mk({imax_dmr_only:true,official_imax_release:true});
assert.equal(by(rows,'imax').score,0,'confirmed DMR-only IMAX gets no score');
assert.equal(by(rows,'imax').scored,false);
assert.notEqual(model.pickBest(rows).key,'imax','DMR-only IMAX must never be the headline pick');
assert.match(by(rows,'imax').availability,/拡大上映/,'DMR-only is labelled as upscaled presentation');
rows=mk({official_imax_release:true});
assert.equal(by(rows,'imax').score,0,'IMAX release alone (no capture/ratio evidence) gets no score');
assert.equal(by(rows,'imax').verifiedVersion,false,'IMAX release alone is not a verified IMAX-specific version');
assert.match(by(rows,'imax').availability,/根拠は未確認/);
assert.notEqual(model.pickBest(rows).key,'imax');
rows=mk({imax_dmr_only:true,filmed_for_imax:true,imax_camera:'imax_film',imax_expanded_ratio:'1.43'});
assert.equal(by(rows,'imax').score,0,'an explicit DMR-only flag overrides contradictory capture data');
rows=mk({imax_camera:'imax_certified_digital',imax_expanded_ratio:'1.90'});
assert.equal(by(rows,'imax').score,5,'IMAX-certified digital capture with expanded ratio is scored');
assert.equal(by(rows,'imax').verifiedVersion,true);
rows=mk({imax_expanded_ratio:'1.43'});
assert.ok(by(rows,'imax').score>=4,'an expanded IMAX ratio alone is scored');
assert.equal(by(rows,'standard').recommendable,true);
assert.equal(model.stars(0),'点数なし','zero score is rendered as no score, not as empty stars');
assert.equal(model.stars(4),'★★★★☆');}

// IMAX official "Filmed For IMAX" titles are scored; the evidence is matched by English title for Japanese releases.
{for(const [title,min] of [['Project Hail Mary',5],['The Bride!',5],['Stormbound',3],['Star Wars: The Mandalorian and Grogu',3]]){
 const rows=model.scoreMovie(movie(title,2026,{genres:['Science Fiction','Adventure'],overview:'large scale spectacle'}),evidence);
 assert.ok(by(rows,'imax').score>=min,title+' IMAX must be scored from official Filmed For IMAX evidence');
 assert.equal(by(rows,'imax').verifiedVersion,true,title+' has verified IMAX evidence');
 assert.ok(by(rows,'imax').sources.some(s=>/imax\.com/.test(s.url)),title+' cites an official IMAX source');}}

// Nolan's earlier IMAX-camera films are scored from IMAX official pages; 35mm-shot films with only an IMAX release are not.
{for(const [title,year,id] of [['Dunkirk',2017,374720],['Tenet',2020,577922]]){
 const rows=model.scoreMovie({...movie(title,year,{genres:['Action','Thriller'],overview:'large scale spectacle'}),tmdbId:id,id},evidence);
 assert.ok(by(rows,'imax').score>=3,title+' IMAX is scored from IMAX-camera evidence');
 assert.equal(by(rows,'imax').verifiedVersion,true,title+' has verified IMAX evidence');
 assert.ok(by(rows,'imax').sources.some(s=>/imax\.com/.test(s.url)),title+' cites an official IMAX source');}
 const dd=model.scoreMovie(movie('Disclosure Day',2026,{genres:['Science Fiction','Thriller'],overview:'first contact'}),evidence);
 assert.equal(by(dd,'imax').score,0,'Disclosure Day was shot on 35mm, so its IMAX release gets no score');
 assert.equal(by(dd,'imax').scored,false);}

// The Batman (2022) has no IMAX-camera scenes (Alexa LF, DMR only); Dune (2021) is Filmed for IMAX via an IMAX-certified camera.
{const bat=model.scoreMovie({...movie('The Batman',2022,{genres:['Crime','Action'],overview:'dark detective'}),tmdbId:414906,id:414906},evidence);
 assert.equal(by(bat,'imax').score,0,'The Batman IMAX release is an upscaled (DMR) showing, so no score');
 const dune=model.scoreMovie({...movie('Dune',2021,{genres:['Science Fiction','Adventure'],overview:'large scale desert epic'}),tmdbId:438631,id:438631},evidence);
 assert.ok(by(dune,'imax').score>=3,'Dune (2021) is Filmed for IMAX');
 assert.equal(by(dune,'imax').verifiedVersion,true);}
