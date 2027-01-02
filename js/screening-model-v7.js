(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  root.ScreeningModelV7=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const ORDER=['standard','imax','dolby_cinema','motion','screenx'];
  const LABELS={standard:'通常上映',imax:'IMAX',dolby_cinema:'Dolby Cinema',motion:'4DX / MX4D',screenx:'ScreenX'};
  const clamp=(n,min=1,max=5)=>Math.max(min,Math.min(max,Math.round(n)));
  const stars=n=>n>0?'★'.repeat(n)+'☆'.repeat(5-n):'点数なし';
  const names=x=>(Array.isArray(x)?x:[]).map(v=>typeof v==='string'?v:(v&&v.name)||'').join(' ');
  const textOf=m=>[m.title,m.original_title,m.overview,names(m.genres),names(m.keywords),m.tagline].filter(Boolean).join(' ').toLowerCase();
    const level=(base,signals)=>clamp(base+signals.reduce((n,v)=>n+v,0));
  // English terms use word boundaries (so "art" no longer hits "heart"); Japanese terms are 2+ chars to avoid "海外"/"山田"-style false hits.
  const kw=(en,ja)=>new RegExp('\\b(?:'+en.join('|')+')(?:s|es)?\\b'+(ja&&ja.length?'|'+ja.join('|'):''),'i');
  const RE={
    action:kw(['action','battle','fight','war','explosion','chase','race','racing','car chase','vehicle','flight','fighter jet','superhero','super power','martial arts','shootout','heist'],['アクション','バトル','戦闘','戦争','爆発','追跡','カーチェイス','レース','乗り物','飛行','戦闘機','激闘','死闘','決戦','戦い','戦う','襲撃','逃走','脱出']),
    travel:kw(['journey','adventure','road trip','road','highway','wilderness','desert','mountain','ocean','sea','space','outer space','landscape','horizon','nature','planet','galaxy'],['旅路','旅立','荒野','砂漠','山脈','雪山','海洋','大海','宇宙','風景','地平線','大自然','惑星','銀河','の星','大地','絶景','孤島','冒険','アドベンチャー','海底','大海原','旅に','旅を','の旅']),
    sports:kw(['sport','basketball','soccer','football','baseball','boxing','court','stadium','tournament','match'],['スポーツ','バスケ','サッカー','野球','ボクシング','コート','スタジアム','試合','大会']),
    music:kw(['music','musical','concert','song','singer','band','opera','dance'],['音楽','劇伴','コンサート','ライブ','ミュージカル','歌手','バンド','ダンス']),
    dark:kw(['dark','night','noir','gotham','horror','thriller','rain','neon','zombie','infected'],['暗闇','暗黒','深夜','夜の','夜に','ノワール','ゴッサム','ホラー','スリラー','雨の','ネオン','ゾンビ','感染','悪魔','呪い','恐怖']),
    colorful:kw(['color','colour','animation','anime','fantasy','visual','animated','science fiction'],['色彩','アニメ','ファンタジー','美術','映像美','サイエンスフィクション','炎','神秘']),
    quiet:kw(['quiet','contemplative','romance','drama','conversation','everyday life','slice of life'],['静か','内省','恋愛','ドラマ','会話','日常']),
    crowd:kw(['crowd','audience','arena','stadium','court'],['群衆','観客','アリーナ','スタジアム','コート']),
    impact:kw(['impact','collision','jump','fall','explosion','crash','water','storm','wind','earthquake','tsunami','monster','kaiju','dinosaur'],['衝撃','衝突','ジャンプ','落下','爆発','クラッシュ','水中','嵐','暴風','地震','津波','怪獣','恐竜']),
    lateral:kw(['lateral','court','field','road','city','crowd','landscape','horizon','cityscape'],['横移動','コート','フィールド','道路','都市','群衆','風景','地平線','街並み']),
    speed:kw(['speed','sprint','dash','running','dribble','high speed'],['高速','疾走','ダッシュ','ドリブル','スピード']),
    spectacle:kw(['spectacle','climax','epic','blockbuster','large scale','apocalypse','end of the world','multiverse','alien invasion','giant monster'],['大規模','スペクタクル','クライマックス','壮大','世界の終わり','滅亡','マルチバース','侵略']),
    // Vehicles/rides map directly onto 4DX/MX4D seat motion (pitch, roll, acceleration).
    ride:kw(['car','cars','racing','race car','motorcycle','motorbike','bike chase','train','bullet train','airplane','plane','jet','fighter jet','pilot','aviation','helicopter','spaceship','starship','spacecraft','ship','boat','submarine','roller coaster','horse riding','dragon riding','skateboard','skateboarding','ski','skiing','snowboard','surfing','drift','street racing','tank'],['カーチェイス','カーレース','レース場','レーシング','レーサー','バイク','列車','電車','新幹線','機関車','飛行機','戦闘機','パイロット','ヘリコプター','宇宙船','戦艦','潜水艦','ボート','ジェットコースター','乗馬','騎乗','ドラゴンに乗','スケボー','スキー','サーフィン','ドリフト','暴走族','戦車','カーアクション']),
    aerial:kw(['flight','flying','aerial','sky','skydiving','pilot','fighter jet','airplane'],['飛行','空を飛','大空','上空','空中','スカイダイビング']),
    sound:kw(['sound','bass','atmos','roar','live','tour','concert film','horror','scream'],['音響','低音','轟音','歓声','ツアー','ライブ','ホラー','絶叫','音楽','ミュージカル'])
  };
  function extractedTraits(m){
    const t=textOf(m);
    const hitk=k=>RE[k].test(t)?1:0;
    const action=hitk('action'),travel=hitk('travel'),sports=hitk('sports'),music=hitk('music'),dark=hitk('dark'),colorful=hitk('colorful'),quiet=hitk('quiet'),crowd=hitk('crowd'),impact=hitk('impact'),lateral=hitk('lateral'),spectacle=hitk('spectacle');
    const g=names(m.genres).toLowerCase();
    const blockbuster=(/action|アクション/.test(g)&&/science fiction|サイエンスフィクション|adventure|アドベンチャー|fantasy|ファンタジー/.test(g))?1:0;
    const horror=/horror|ホラー/.test(g)?1:0;
    // A vehicle mention counts fully only in genres where it is likely to be an on-screen set piece, not a passing detail of a drama.
    const kinetic=/action|アクション|adventure|アドベンチャー|science fiction|サイエンスフィクション|thriller|スリラー|war|戦争|family|ファミリー/.test(g)?1:0;
    const ride=hitk('ride'),aerial=hitk('aerial');
    const concert=/music|音楽/.test(g)&&RE.sound.test(t)?1:0;
    return {
      scale:level(2,[action,travel,sports,blockbuster,aerial*kinetic]),
      spatial:level(2,[travel,crowd,lateral,aerial,concert]),
      motion:level(1,[action,sports,impact,hitk('speed'),blockbuster,ride]),
      physical:level(1,[impact,action,sports,blockbuster,horror]),
      setpiece:level(1,[action,sports,blockbuster,spectacle]),
      visual:level(2,[dark,colorful,travel,blockbuster]),
      audio:level(2,[music,action,sports,blockbuster,hitk('sound'),ride*kinetic]),
      contemplative:level(1,[quiet]),
      framing:2,
      lateral:level(1,[lateral,sports,travel,aerial]),
      sports:level(1,[sports]),
      ride:level(1,[ride,ride*kinetic,aerial*kinetic,hitk('speed')*kinetic]),
      horror:horror?4:1,
      animation:/animation|アニメーション|anime/.test(g)?4:1,
      concert:concert?4:1
    };
  }
  function mergeTraits(m,e){
    return {...extractedTraits(m),...((m&&m.cinematic_traits)||{}),...((e&&e.cinematic_traits)||{})};
  }
  // Must stay identical to norm_title() in scripts/sync_live_formats.py.
  const TAG_RE=/[\[［(（][^\]］)）]+[\]］)）]/g;
  const normTitle=t=>String(t||'').replace(TAG_RE,'').normalize('NFKC').replace(/[\s/:・\-~〜!?.,、。'"“”…『』「」【】〈〉《》]/g,'').toLowerCase();
  // Formats seen on official theater schedules confirm that version is released in Japan.
  function liveEvidence(m,db){
    const titles=(db.live_formats&&db.live_formats.titles)||{};
    const keys=[m.title,m.original_title].map(normTitle).filter(Boolean);
    let hit=keys.map(k=>titles[k]).find(Boolean);
    // Schedules sometimes truncate long titles: accept a unique prefix match of 6+ characters.
    if(!hit){
      const cands=Object.keys(titles).filter(t=>keys.some(k=>Math.min(k.length,t.length)>=6&&(k.startsWith(t)||t.startsWith(k))));
      if(cands.length===1)hit=titles[cands[0]];
    }
    if(!hit)return {};
    const f=new Set(hit.formats||[]),out={};
    if(f.has('imax'))out.official_imax_release=true;
    if(f.has('dolby_cinema'))out.dolby_cinema_release=true;
    if(f.has('4dx'))out.official_4dx=true;
    if(f.has('mx4d'))out.official_mx4d=true;
    if(f.has('screenx'))out.official_screenx=true;
    const map={imax:'imax',dolby_cinema:'dolby_cinema','4dx':'motion',mx4d:'motion',screenx:'screenx'};
    out._liveSource={label:'109シネマズ公式の上映予定',url:'',formats:[...new Set([...f].map(x=>map[x]).filter(Boolean))]};
    return out;
  }
  function evidenceFor(m,db){
    db=db||{};
    const def=db.default||{};
    const id=String(m.tmdbId||m.id||'');
    const year=String(m.year||String(m.date||'').slice(0,4)||'');
    const fixtures=db.title_fixtures||{};
    const candidates=[m.title,m.original_title].filter(Boolean).map(t=>fixtures[String(t)+'|'+year]||{});
    const merged=Object.assign({},def,(db.films||{})[id]||{},...candidates);
    const live=liveEvidence(m,db);
    if(live._liveSource){
      
      delete live._liveSource;
      Object.assign(merged,live);
    }
    return merged;
  }
  const known=v=>v!==undefined&&v!==null&&v!=='unknown';
  // IMAX gets a score only when the film itself has IMAX capture or an IMAX expanded aspect ratio.
  // A theatrical IMAX release alone (screen-size upscaling / DMR) is not evidence of anything film-specific.
  function imaxFilmValue(e){
    if(e.imax_dmr_only===true)return {captured:false,expanded:false,has:false};
    const expanded=known(e.imax_expanded_ratio)&&e.imax_expanded_ratio!=='none';
    const captured=['imax_film','imax_certified_digital'].includes(e.imax_camera)||e.filmed_for_imax===true;
    return {captured,expanded,has:captured||expanded};
  }
  // verified: an official version/release is confirmed. unavailable: official info explicitly says there is none.
  function officialStatus(key,e){
    if(key==='standard')return {verified:true,unavailable:false,label:'基本上映'};
    if(key==='imax'){
      const val=imaxFilmValue(e),v=val.has;
      const none=!v&&e.official_imax_release===false;
      const label=none?'日本でのIMAX上映なし':v?'IMAX撮影・拡張画角の作品情報あり':e.imax_dmr_only===true?'IMAX撮影・拡張画角なし（通常画面の拡大上映）':e.official_imax_release===true?'IMAX上映あり（撮影・拡張画角の根拠は未確認）':'IMAX撮影・拡張画角は未確認';
      return {verified:v,unavailable:none,label};
    }
    if(key==='dolby_cinema'){
      const v=e.dolby_vision_master===true||e.dolby_atmos_mix===true||e.dolby_cinema_release===true;
      const none=e.dolby_cinema_release===false;
      return {verified:v&&!none,unavailable:none,label:none?'日本でのDolby Cinema上映なし':v?'Dolby作品情報あり':'Dolby作品情報は未確認'};
    }
    if(key==='motion'){
      const v=e.official_4dx===true||e.official_mx4d===true;
      const none=e.official_4dx===false&&e.official_mx4d===false;
      return {verified:v,unavailable:none,label:none?'4DX/MX4D版なし':e.official_4dx===true&&e.official_mx4d===true?'公式4DX・MX4D版を確認':e.official_4dx===true?'公式4DX版を確認':e.official_mx4d===true?'公式MX4D版を確認':'公式4DX/MX4D版は未確認'};
    }
    const v=e.official_screenx===true,none=e.official_screenx===false;
    return {verified:v,unavailable:none,label:none?'ScreenX版なし':v?'公式ScreenX版を確認':'公式ScreenX版は未確認'};
  }
  function sourceList(key,e){return (e.sources||[]).filter(s=>(s.formats||[]).includes(key));}
  function imaxRow(tr,e){
    const {expanded,captured,has}=imaxFilmValue(e);
    const stat0=officialStatus('imax',e);
    // A confirmed official IMAX release still adds a larger screen and IMAX sound even without IMAX-specific framing.
    if(!has&&e.official_imax_release!==true&&e.imax_dmr_only!==true){
      const reason=e.imax_dmr_only===true?'IMAXカメラで撮影されておらず、IMAX拡張画角もない作品です。通常の画面を大型スクリーン向けに変換した上映のため、点数をつけません。':'IMAXカメラ撮影・IMAX拡張画角を確認できていないため、点数をつけません（画面の拡大上映の可能性があります）。';
      return {key:'imax',name:LABELS.imax,score:0,scored:false,reason,availability:stat0.label,verifiedVersion:false,sources:sourceList('imax',e),details:{expandedRatio:e.imax_expanded_ratio||'unknown',capture:e.imax_camera||'unknown'}};
    }
    const officialIntent=e.filmed_for_imax===true||e.official_imax_release===true;
    if(!has){
      // IMAX showing without IMAX-specific framing (enlarged standard picture): sound and screen size help, but rarely justify the surcharge.
      const stat=officialStatus('imax',e);
      return {key:'imax',name:LABELS.imax,score:3,reason:e.imax_dmr_only===true?'IMAXカメラ撮影・拡張画角はなく、通常の画面を拡大した上映です。大画面と音響の上乗せはありますが、割増料金に見合うかは作品次第です。':'IMAX専用の映像は未確認です。大画面と音響の上乗せはありますが、割増料金に見合うかは作品次第です。',availability:stat.label,verifiedVersion:stat.verified,sources:sourceList('imax',e),details:{expandedRatio:e.imax_expanded_ratio||'unknown',capture:e.imax_camera||'unknown'}};
    }
    const strongFit=Math.max(tr.scale,tr.audio,tr.motion,tr.setpiece)>=4;
    const clearlyLowFit=Math.max(tr.scale,tr.audio,tr.motion,tr.setpiece)<=2&&tr.contemplative>=4;
    let score=clearlyLowFit?2:3;
    let reason=clearlyLowFit?'小規模で静的な表現が中心で、大画面・音響による上乗せが比較的小さい作品です。':'IMAX固有の拡張画角は未確認ですが、大画面・音響による一定の上乗せを見込みます。';
    if(expanded&&captured){score=5;reason='IMAXカメラ撮影と拡張画角を作品固有情報で確認。通常上映より広い画面情報を含むシーンがあります。';}
    else if(expanded){score=4;reason='IMAXで拡張画角となる作品固有情報を確認。画面情報の広がりが明確です。';}
    else if(officialIntent&&strongFit){score=4;reason='公式IMAX展開を確認。大画面・低音・大規模な見せ場との相性も強く、IMAXでの上乗せが明確です。';}
    else if(strongFit){score=3;reason='拡張画角は未確認。一方、大画面・低音・大規模な見せ場を活かしやすい作品特性があります。';}
    const stat=officialStatus('imax',e);
    return {key:'imax',name:LABELS.imax,score,reason,availability:stat.label,verifiedVersion:stat.verified,sources:sourceList('imax',e),details:{expandedRatio:e.imax_expanded_ratio||'unknown',capture:e.imax_camera||'unknown'}};
  }
  function dolbyRow(tr,e){
    let picture=clamp(tr.visual,2,5),audio=clamp(tr.audio,2,5);
    if(e.dolby_vision_master===true)picture=Math.max(4,picture);
    if(e.dolby_atmos_mix===true)audio=Math.max(4,audio);
    let score=2;
    if(e.dolby_vision_master===true&&e.dolby_atmos_mix===true&&picture>=4&&audio>=4)score=5;
    else if((Math.max(picture,audio)>=4&&Math.min(picture,audio)>=2)||(picture>=3&&audio>=3))score=4;
    else if(Math.max(picture,audio)>=3)score=3;
    const p=picture>=4?'暗部・明暗差・色彩・撮影表現の強みが出やすい':'映像面の上乗せは中程度';
    const a=audio>=4?'空間音響・低音・音楽・環境音の強みが出やすい':'音響面の上乗せは中程度';
    const stat=officialStatus('dolby_cinema',e);
    return {key:'dolby_cinema',name:LABELS.dolby_cinema,score,reason:p+'。'+a+'。',availability:stat.label,verifiedVersion:stat.verified,sources:sourceList('dolby_cinema',e),subscores:{picture,audio}};
  }
  function motionRow(tr,e,m){
    const physical=Math.max(tr.motion,tr.physical),scene=Math.max(tr.setpiece,tr.sports),ride=tr.ride||1,horror=tr.horror||1;
    const official=e.official_4dx===true||e.official_mx4d===true;
    let score=2;
    if(official&&((physical>=5&&scene>=4)||(ride>=4&&physical>=4)))score=5;
    else if((physical>=4&&scene>=4)||ride>=4||(ride>=3&&physical>=3))score=4;
    else if((physical>=3&&scene>=3)||ride>=3||horror>=4)score=3;
    if(tr.contemplative>=4&&physical<4&&ride<3)score=2;
    const runtime=Number(m&&m.runtime)||0;
    const long=runtime>=160;
    if(long&&!official)score=Math.min(score,3);
    // Product decision: animation is not a fit for motion-seat formats, even when a 4DX/MX4D version exists.
    const anime=(tr.animation||1)>=4;
    if(anime)score=Math.min(score,2);
    const stat=officialStatus('motion',e);
    let reason=anime?'アニメーション作品のため、座席の動きや体感効果より通常・大画面・音響での鑑賞が向いています。':ride>=4?'乗り物の加速・旋回・振動など、座席の動きにそのまま変換しやすい場面が中心にあります。':
      score>=4?'移動・衝撃・加速など身体感覚に変換しやすい重要場面が複数あります。':
      horror>=4&&score===3?'驚かせる演出や風・水しぶきなど、ホラー演出と体感効果が噛み合う場面があります。':
      score===3?'体感演出が効く場面はありますが、作品全体を通した身体性は中程度です。':'座席の動きや体感効果が作品の中心になりやすい場面は多くありません。';
    if(long&&!anime)reason+=`上映時間が約${runtime}分と長く、体感上映では疲れやすい点に注意。`;
    const variant=e.official_4dx===true&&e.official_mx4d===true?'4DX / MX4D':e.official_4dx===true?'4DX':e.official_mx4d===true?'MX4D':LABELS.motion;
    return {key:'motion',name:variant,score,reason,availability:stat.label,verifiedVersion:stat.verified,authored:true,sources:sourceList('motion',e),details:{runtime:runtime||null,ride}};
  }
  function screenxRow(tr,e){
    const breadth=Math.max(tr.spatial,tr.lateral);
    const concert=tr.concert||1;
    let score=2;
    if(e.official_screenx===true&&breadth>=4)score=5;
    else if(breadth>=4||concert>=4)score=4;
    else if(breadth>=3)score=3;
    const stat=officialStatus('screenx',e);
    const reason=(score>=4?(concert>=4&&breadth<4?'ライブ会場の空間や観客の広がりを左右の画面で再現しやすい作品です。':'広い景観・競技空間・横方向の移動など、周辺視野まで広がることで活きる空間表現があります。'):score===3?'横方向への広がりが効く場面はありますが、作品全体の核とまでは言いにくい構成です。':'周辺視野への拡張が作品体験の中心になりやすい場面は多くありません。')+'（ScreenXの左右拡張は一部の場面のみの作品が一般的です）';
    return {key:'screenx',name:LABELS.screenx,score,reason,availability:stat.label,verifiedVersion:stat.verified,authored:true,sources:sourceList('screenx',e)};
  }
  function standardRow(maxSpecial,anySpecial){
    const score=maxSpecial>=4?3:4;
    const reason=!anySpecial?'特殊上映方式の公開を確認できていないため、通常上映を案内しています。':score===4?'特殊上映で大きく伸びる決定的な要素は少なく、通常上映でも作品の中心的な表現を十分に受け取りやすい構成です。':'特殊上映で伸びる要素がありますが、通常上映でも作品の基本的な映像・音響は楽しめます。';
    return {key:'standard',name:LABELS.standard,score,reason,availability:'基本上映',released:true,verifiedVersion:true,sources:[]};
  }
  // A special format is judged only when this film's release in that format is confirmed.
  // IMAX capture / expanded ratio and an announced upscaled (DMR) release both imply an IMAX release.
  function isReleased(key,e){
    if(officialStatus(key,e).unavailable)return false;
    if(key==='imax')return e.official_imax_release===true||e.imax_dmr_only===true||imaxFilmValue(e).has;
    if(key==='dolby_cinema')return e.dolby_cinema_release===true;
    if(key==='motion')return e.official_4dx===true||e.official_mx4d===true;
    return e.official_screenx===true;
  }
  function unreleasedRow(row,e){
    const none=officialStatus(row.key,e).unavailable;
    return {key:row.key,name:row.name,released:false,unavailable:none,recommendable:false,score:0,scored:false,verifiedVersion:false,sources:[],
      reason:none?'この方式では公開されていないため、判定しません。':'この方式での公開を確認できていないため、判定しません。',availability:none?'公開なし':'公開未確認',affinity:none?null:{score:row.score,reason:row.reason}};
  }
  // Whether a format may be the headline recommendation.
  // 4DX/MX4D and ScreenX need a per-film authored version, so they qualify only when that version is confirmed.
  // IMAX/Dolby Cinema without confirmation qualify only for large-scale/sound-driven films, which are the ones routinely given those releases.
  function recommendable(row,tr){
    if(row.key==='standard')return true;
    if(row.scored===false)return false;
    const stat=officialStatus(row.key,row._e);
    if(stat.unavailable)return false;
    if(stat.verified)return true;
    if(row.authored)return false;
    return tr.scale>=3||tr.setpiece>=3||tr.audio>=4;
  }
  function scoreMovie(m,db){
    const e=evidenceFor(m,db),tr=mergeTraits(m,e);
    const special=[imaxRow(tr,e),dolbyRow(tr,e),motionRow(tr,e,m),screenxRow(tr,e)];
    const judged=special.map(r=>{
      if(!isReleased(r.key,e))return unreleasedRow(r,e);
      r._e=e;r.recommendable=recommendable(r,tr);delete r._e;r.released=true;r.unavailable=false;return r;
    });
    const released=judged.filter(r=>r.released);
    const standard=standardRow(released.length?Math.max(...released.map(x=>x.score)):0,released.length>0);
    standard.recommendable=true;
    return [standard,...judged];
  }
  // Non-recommendable rows never win. Highest score wins. Ties prefer an officially verified version, then a special format over standard, then ORDER.
  function pickBest(rows){
    if(!rows||!rows.length)return null;
    const rank=r=>[r.recommendable===false?0:1,r.score,r.key!=='standard'&&r.verifiedVersion?1:0,r.key==='standard'?0:1,-ORDER.indexOf(r.key)];
    return rows.reduce((a,b)=>{const x=rank(a),y=rank(b);for(let i=0;i<x.length;i++){if(y[i]!==x[i])return y[i]>x[i]?b:a;}return a;});
  }
  // One line naming the formats that were not judged because no release is confirmed.
  function unconfirmedNote(rows){
    const names=(rows||[]).filter(r=>r.released===false&&!r.unavailable).map(r=>r.name);
    return names.length?'公開を確認できていない方式（判定していません）：'+names.join('、'):'';
  }
  // Formats whose release is unconfirmed but that suit the film's traits. Shown separately as a hint, never as the headline pick.
  function affinityHints(rows,limit){
    return (rows||[]).filter(r=>r.released===false&&!r.unavailable&&r.affinity&&Number(r.affinity.score)>=4)
      .sort((a,b)=>b.affinity.score-a.affinity.score).slice(0,limit||2).map(r=>({key:r.key,name:r.name,score:r.affinity.score,reason:r.affinity.reason}));
  }
  function renderReason(row){
    const linked=(row.sources||[]).filter(s=>s&&s.url);
    const src=linked.length?`<div class="screeningSources">${linked.map(s=>`<a target="_blank" rel="noopener noreferrer" href="${String(s.url)}">${String(s.label||'公式情報')} ↗</a>`).join('')}</div>`:'';
    return `<div class="screeningReason">${row.reason}</div><div class="screeningEvidenceState">${row.availability}</div>${src}`;
  }
  // The one detail-screen presentation, shared by the calendar and work search so both read identically.
  const escapeHtml=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  // Surcharge guide. Must match SURCHARGES in js/cinelva-format-guide.js.
  const PRICES={standard:'追加なし',imax:'+500〜800円',dolby_cinema:'+600〜700円',screenx:'+600〜700円','4dx':'+1,000〜1,200円',mx4d:'+1,100〜1,300円'};
  const O='#ef9f27',W='#f1efe8',G='#888780';
  const dots=(list,color)=>list.map(([x,y])=>`<circle cx="${x}" cy="${y}" r="2" fill="${color}"/>`).join('');
  const line=(d,color=O,width=1.8)=>`<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const screen=(y,h)=>`<rect x="3" y="${y}" width="50" height="${h}" fill="${W}"/>`;
  const seats=[17,24,31].map(y=>[17,24.5,32,39.5].map(x=>`<path d="M${x-2.5} ${y+2}v-3q0-2 2.5-2t2.5 2v3z" fill="${G}"/>`).join('')).join('');
  const speakers=`<rect x="14" y="3" width="28" height="3" fill="${W}"/>`+seats+dots([[8,6],[48,6],[6,19],[50,19],[6,31],[50,31]],W);
  const chair=(transform,color=W)=>`<path transform="${transform}" d="M22 11V25H35M28 25V32M21 32H34" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round"/>`;
  const ratio=text=>`<text x="28" y="23" text-anchor="middle" font-size="8" font-weight="700" fill="#2c2c2a">${text}</text>`;
  const ART={
    picture:{standard:screen(9.5,21)+ratio('2.39:1'),imax:screen(7,26)+ratio('1.90〜1.43:1'),
      dolby_cinema:`<rect x="3" y="9.5" width="50" height="21" fill="#000" stroke="${G}"/><circle cx="28" cy="20" r="5" fill="#fff"/>`,
      screenx:`<path d="M3 7L15 13V27L3 33ZM53 7L41 13V27L53 33Z" fill="#b4b2a9"/><rect x="15" y="13" width="26" height="14" fill="${W}"/>`},
    sound:{standard:speakers,imax:speakers+dots([[22,11],[34,11]],O),dolby_cinema:speakers+dots([[18,13],[28,11],[38,13],[20,37],[36,37]],O),screenx:speakers},
    motion:{'4dx':chair('rotate(-22 28 28)',G)+chair('rotate(22 28 28)')+line('M12 12Q28-2 44 12M12 6V12H18M44 6V12H38'),
      mx4d:chair('')+line('M13 35V29M10 32L13 29L16 32M44 35V29M41 32L44 29L47 32M10 12l3 3-3 3 3 3M46 12l-3 3 3 3-3 3')}
  };
  const ICONS={'水':'M8 2C5 6 4 8 4 10a4 4 0 0 0 8 0c0-2-1-4-4-8z','風':'M1 6h8a2 2 0 1 0-2-2M1 10h11a2 2 0 1 1-2 2','香り':'M5 14c-3-3 3-5 0-8M11 14c-3-3 3-5 0-8M8 8c-2-2 2-4 0-6','光':'M9 1L3 9h4l-1 6 7-9H9z','煙':'M4 12a3 3 0 0 1 0-6 4 4 0 0 1 8 0 3 3 0 0 1 0 6z','雪':'M8 1v14M2 4.5l12 7M14 4.5l-12 7'};
  const EFFECTS={'4dx':['水','風','香り','光','煙','雪'],mx4d:['水','風','香り','光']};
  const MOTION_LABEL={'4dx':'大きく<br>傾く',mx4d:'細かく<br>突き上げ'};
  const figure=(label,art)=>`<figure class="sfxFig"><svg viewBox="0 0 56 40" aria-hidden="true"><rect width="56" height="40" rx="3" fill="#2c2c2a"/>${art}</svg><figcaption>${label}</figcaption></figure>`;
  // Typical channel layout shown under the sound diagram (Dolby Atmos is object based, so it has no channel count).
  const CHANNELS={standard:'5.1/7.1ch',imax:'〜12ch',dolby_cinema:'Atmos',screenx:'5.1/7.1ch'};
  function traitsHtml(key){
    if(!EFFECTS[key])return `<div class="sfxPair">${figure(key==='dolby_cinema'||key==='screenx'?'画角・映像':'画角',ART.picture[key])}${figure('音響 '+CHANNELS[key],ART.sound[key])}</div>`;
    const icons=EFFECTS[key].map(n=>`<span><svg viewBox="0 0 16 16" aria-hidden="true"><path d="${ICONS[n]}" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>${n}</span>`).join('');
    return `<div class="sfxPair">${figure('揺れ方<br>'+MOTION_LABEL[key],ART.motion[key])}<div class="sfxFig sfxEffects" aria-label="演出">${icons}</div></div>`;
  }
  // One line about the format in general, shown apart from the verdict for this film.
  // Standard and IMAX have none: their framing diagram already carries the aspect ratio.
  const ABOUT={dolby_cinema:'深い黒と立体音響',screenx:'左右の壁にも映像','4dx':'劇場全体で演出',mx4d:'座席まわりで演出'};
  // Reasons use only release, capture, framing, sound-mix, score and price facts; never the film's content.
  function shortReason(row,rows,best,e){
    const imax=imaxFilmValue(e);
    if(row.key==='standard'){
      if(row!==best)return '特殊上映の方が高評価';
      if(!rows.some(r=>r.key!=='standard'&&r.released))return '特殊上映は公開未確認';
      return imax.has||e.dolby_vision_master===true||e.dolby_atmos_mix===true?'特殊上映との差は小さめ':'割増方式の大きな強みは\n見つけられず';
    }
    if(row.key==='imax'){
      if(imax.captured&&imax.expanded)return 'IMAX撮影で画角も広がる';
      if(imax.expanded)return 'IMAXで画角が広がる';
      if(imax.captured)return 'IMAXカメラで撮影';
      return e.imax_dmr_only===true?'IMAX専用画角なし':'IMAX専用画角は\n見つけられず';
    }
    if(row.key==='dolby_cinema'){
      const has=[e.dolby_vision_master===true?'Vision':'',e.dolby_atmos_mix===true?'Atmos':''].filter(Boolean);
      return has.length?'Dolby '+has.join('・')+'版あり':'Dolby Cinema上映あり\n専用の制作情報は\n見つけられず';
    }
    return row.score>=4?'割増に見合う場面が多そう':row.score===3?'割増に見合う場面は一部':'割増に見合う場面は少なそう';
  }
  // 4DX and MX4D share one score but are separate cards, each released only when confirmed.
  function displayRows(rows,e){
    return rows.flatMap(r=>r.key!=='motion'?[{...r,format:r.key,source:r}]:
      [['4dx','4DX','official_4dx'],['mx4d','MX4D','official_mx4d']].map(([format,name,flag])=>
        ({...r,format,name,source:r,released:e[flag]===true,unavailable:e[flag]===false})));
  }
  // Release-wide pick that is not a screening format (a theatre certification with exclusive footage).
  // When present it takes the single recommendation badge from the format cards.
  function releasePick(e){
    const n=e.release_notice;
    return n&&n.title&&n.reason&&/^https:\/\//.test(String(n.url||''))?n:null;
  }
  function releasePickHtml(n){
    if(!n)return '';
    const line=(cls,label,text)=>`<p class="${cls}"><span>${label}</span>${escapeHtml(text)}</p>`;
    return `<div class="sfxCard recommended sfxRelease"><div class="sfxHead"><b>${escapeHtml(n.title)}</b><span class="sfxLabels"><span class="sfxBadge">特殊上映</span><span class="sfxBadge">おすすめ</span></span></div>${line('sfxReason','判定の理由',n.reason)}${line('sfxAbout','認定の内容',n.about||'')}<a class="sfxMore" target="_blank" rel="noopener noreferrer" href="${escapeHtml(n.url)}">${escapeHtml(n.label||'公式情報')} ↗</a></div>`;
  }
  // Showtimes open on the partner site. The table holds film numbers only and is trusted for two weeks after its last check.
  // A film in cinemas without a number gets a cinema search instead, so a missing button never looks like "not showing".
  const CLOCK='<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
  function showtimesHtml(m,db,now){
    const table=(db&&db.showtime_links)||{},number=Number((table.films||{})[String(m.tmdbId||m.id||'')]);
    const button=(url,label)=>`<a class="sfxShowtimes" target="_blank" rel="noopener noreferrer" href="${url}">${CLOCK}<span>${label}</span></a>`;
    const age=((now||Date.now())-Date.parse(table.checked_at))/864e5,playing=m._currentlyPlaying===true||m._inCinemas===true;
    if(Number.isSafeInteger(number)&&number>0&&(playing||age<=14))return button(`https://eigaland.com/movie/${number}/booking`,'上映時間を見る（映画ランド）');
    return playing&&m.title?button('https://filmarks.com/search/movies?q='+encodeURIComponent(m.title).replace(/'/g,'%27'),'上映館を探す（Filmarks）'):'';
  }
  // Long-running films and revivals outside the now-showing list: the button alone, without the format cards.
  function showtimesSection(m,db,now){
    const link=showtimesHtml(m,db,now);
    return link?`<section class="section detailSection sfx" data-screening-section><h3>劇場で観る</h3>${link}</section>`:'';
  }
  function detailSection(m,db){
    const e=evidenceFor(m,db),rows=scoreMovie(m,db),best=pickBest(rows);
    const SHOW=['standard','imax','dolby_cinema','screenx','4dx','mx4d'];
    const all=displayRows(rows,e).sort((a,b)=>SHOW.indexOf(a.format)-SHOW.indexOf(b.format));
    const release=releasePick(e);
    const pick=release?null:all.find(r=>r.source===best&&r.released!==false);
    const card=r=>{
      const on=r.released!==false;
      const verdict=on?`<div class="sfxStars" aria-label="${r.score>0?r.score+' / 5':'点数なし'}">${stars(r.score)}</div>`:'';
      const badge=r===pick?'<span class="sfxBadge">おすすめ</span>':'';
      const line=(cls,label,text)=>`<p class="${cls}"><span>${label}</span>${escapeHtml(text)}</p>`;
      const reason=on?line('sfxReason','判定の理由',shortReason(r.source,rows,best,e)):'';
      // IMAX with no film-specific framing found: link to the guide's explanation of upscaled releases.
      const upscale=on&&r.format==='imax'&&!imaxFilmValue(e).has?'<a class="sfxMore" href="experience.html#imax-upscale">拡大上映とは？ →</a>':'';
      const about=ABOUT[r.format]?line('sfxAbout','方式の特徴',ABOUT[r.format]):'';
      return `<div class="sfxCard${r===pick?' recommended':''}${on?'':' unreleased'}" data-format-key="${r.format}" data-released="${on}"><div class="sfxHead"><b>${escapeHtml(r.name)}</b>${badge}</div>${verdict}<div class="sfxPrice">${PRICES[r.format]}</div>${reason}${upscale}${about}${traitsHtml(r.format)}<a class="sfxGuide" href="experience.html?format=${r.format}#aspect" aria-label="${escapeHtml(r.name)}をガイドで見る">ガイドで見る →</a></div>`;
    };
    const grid=list=>list.length?`<div class="sfxGrid">${list.map(card).join('')}</div>`:'';
    const group=(label,list)=>list.length?`<h4 class="sfxGroup">${label}</h4>${grid(list)}`:'';
    const seen=new Set();
    const links=all.filter(r=>r.released!==false).flatMap(r=>(r.sources||[]).filter(s=>/^https?:\/\//.test(String(s.url||''))).map(s=>[String(s.label||'').trim()||r.name+'の情報',s.url]))
      .filter(([,url])=>!seen.has(url)&&seen.add(url))
      .map(([name,url])=>`<a target="_blank" rel="noopener noreferrer" href="${escapeHtml(url)}">${escapeHtml(name)} ↗</a>`).join('');
    return `<section class="section detailSection sfx" data-screening-section><h3>劇場で観るなら、どの上映方式？</h3>${showtimesHtml(m,db)}${releasePickHtml(release)}${grid(all.filter(r=>r.released!==false))}${group('公開未確認',all.filter(r=>r.released===false&&!r.unavailable))}${group('この方式での公開なし',all.filter(r=>r.released===false&&r.unavailable))}<p class="sfxNote">料金は割増の目安（2026年12月時点）</p><div class="sfxLinks">${links}<a href="experience.html">上映方式の違いを見る →</a></div></section>`;
  }
  return {detailSection,showtimesHtml,showtimesSection,ORDER,LABELS,stars,normTitle,evidenceFor,extractedTraits,scoreMovie,pickBest,unconfirmedNote,affinityHints,renderReason};
});
