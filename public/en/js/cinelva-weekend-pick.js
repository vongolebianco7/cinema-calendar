/* 今週末これ観よう: three films that are showing in Japan now, chosen from the viewer's own ratings. Everything runs in the browser; nothing is sent anywhere. */
(function(root,factory){
 'use strict';
 const api=factory(root);
 if(typeof module==='object'&&module.exports)module.exports=api;
 root.CinelvaWeekendPick=api;
 if(root.document){
  const start=()=>{const el=root.document.getElementById('weekendPick');if(el)api.mount(el);};
  if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',start,{once:true});else start();
 }
})(typeof globalThis==='object'?globalThis:this,function(root){
 'use strict';
 const POSITIVE=4,NEGATIVE=2.5,SHOW=3;
 let state_details=new Map();
 const idOf=m=>String(m?.tmdbId??m?.id??'');
 const list=v=>Array.isArray(v)?v.filter(x=>typeof x==='string'&&x):[];
 /* Compare each showing film with the films the viewer rated, one by one. Genre alone is never a reason. */
 function tasteProfile(records,details){
  const liked=[],disliked=[];
  for(const r of records||[]){
   if(r.watched===false||typeof r.rating!=='number')continue;
   if(r.rating<POSITIVE&&r.rating>NEGATIVE)continue;
   const d=details?.get(idOf(r))||{};
   (r.rating>=POSITIVE?liked:disliked).push({id:idOf(r),title:String(r.title||''),rating:r.rating,
    director:String(r.director||d.director||'').trim(),genres:list(r.genres),cast:list(d.cast),keywords:d.keywords||[]});
  }
  liked.sort((a,b)=>b.rating-a.rating);
  return {liked,disliked,rated:liked.length+disliked.length};
 }
 function link(movie,seen,common){
  const id=Number(seen.id),dir=String(movie.director||'').trim();
  if((movie.related||[]).includes(id))return {kind:'related',score:3};
  if(dir&&dir===seen.director)return {kind:'director',score:2.5,label:dir};
  const keys=new Set(seen.keywords),shared=(movie.keywords||[]).filter(k=>keys.has(k)&&!common?.has(k)).length;
  if(shared>=2)return {kind:'theme',score:Math.min(shared,4)*0.6};
  const actor=list(movie.cast).find(name=>seen.cast.includes(name));
  if(actor)return {kind:'cast',score:1,label:actor};
  return null;
 }
 function affinity(movie,profile,common){
  const reasons=[];let score=0,genre=0;
  for(const seen of profile.liked){
   const hit=link(movie,seen,common);
   if(hit){const weight=hit.score*(seen.rating-3);reasons.push({...hit,title:seen.title,rating:seen.rating,weight});}
   if(list(movie.genres).some(g=>seen.genres.includes(g)))genre++;
  }
  reasons.sort((a,b)=>b.weight-a.weight);
  reasons.forEach((r,i)=>{score+=r.weight/(i+1);});
  for(const seen of profile.disliked){const hit=link(movie,seen,common);if(hit)score-=hit.score*(3-seen.rating);}
  if(profile.liked.length)score+=0.3*genre/profile.liked.length;
  return {score,reasons};
 }
 /* "Sequel", "based on a novel" and the like join everything to everything: words that many films share are no reason. */
 function commonKeywords(movies,details){
  const count=new Map(),rows=[...(details?.values?.()||[]),...(movies||[])],seen=new Set();let total=0;
  for(const row of rows){const id=idOf(row);if(seen.has(id)||!(row.keywords||[]).length)continue;seen.add(id);total++;for(const k of new Set(row.keywords))count.set(k,(count.get(k)||0)+1);}
  const limit=Math.max(3,total*0.03);return new Set([...count].filter(([,n])=>n>limit).map(([k])=>k));
 }
 /* A link to a loved film counts less when the film itself is poorly rated. */
 const liking=m=>{const votes=Number(m.votes)||0,rating=(votes*(Number(m.score)||0)+25*6.3)/(votes+25);return Math.min(1,Math.max(0.3,(rating-5.3)/1.7));};
 /* How much a film in cinemas is worth this weekend, whoever asks: its rating (trusted more with more votes), how lately it opened,
    the director's earlier films, and a little for being talked about. Few votes but very good ones: a small film people love. One already on a subscription, or an old film back for a few days, can wait. */
 function worth(m,now){
  const votes=Number(m.votes)||0,rating=(votes*(Number(m.score)||0)+25*6.3)/(votes+25),age=m.date?(now-Date.parse(m.date+'T00:00:00+09:00'))/864e5:60;
  const fresh=age<=28?1:Math.max(0,1-(age-28)/28),record=Math.min(1.5,Math.max(0,(Number(m.record)||0)-6.5)),talked=Math.min(1,Math.log10(1+(Number(m.popularity)||0))/2.6);
  return (rating-6)*1.1-(votes>=100&&rating<6.8?(6.8-rating)*2:0)+fresh*0.7+record+talked*0.3-(votes<20?1.5:0)+(votes>=20&&votes<300&&Number(m.score)>=7.5?0.6:0)-(m.streaming||m.revival?2:0);
 }
 /* movies: now-playing rows already joined with catalog details. watchedIds: ids to leave out. */
 function pick(movies,records,{watchedIds,count=SHOW,offset=0,maxRuntime=0,details,now=Date.now()}={}){
  const watched=watchedIds||new Set((records||[]).filter(r=>r.watched!==false).map(idOf));
  const profile=tasteProfile(records,details);
  const seen=new Set(),pool=[],common=commonKeywords(movies,details),likesFamily=profile.liked.some(x=>x.genres.includes('ファミリー'));
  for(const m of movies||[]){
   const id=idOf(m);if(!id||seen.has(id)||watched.has(id)||!m.title)continue;seen.add(id);
   if(maxRuntime&&Number(m.runtime)>maxRuntime)continue;
   const aff=affinity(m,profile,common);
   /* Many weak links must not outrank a good film that has just opened. */
   pool.push({movie:m,reasons:aff.reasons,total:(profile.rated?Math.max(-2.5,Math.min(2.5,aff.score*0.7))*liking(m):0)+worth(m,now)-(!likesFamily&&list(m.genres).includes('ファミリー')?0.7:0)});
  }
  pool.sort((a,b)=>b.total-a.total||String(a.movie.title).localeCompare(String(b.movie.title),'ja'));
  const start=pool.length?(offset*count)%pool.length:0;
  const rotated=[...pool.slice(start),...pool.slice(0,start)];
  const picks=rotated.slice(0,count);
  return {picks,personal:picks.some(p=>p.reasons.length>0),rated:profile.rated>0,poolSize:pool.length};
 }
 function reasonText(item){
  const r=item.reasons[0];
  if(r){
   const seen=`「${r.title}」を★${r.rating}にしたあなたに`;
   if(r.kind==='director')return `${seen}。同じ${r.label}監督`;
   if(r.kind==='theme')return `${seen}。題材が近い作品`;
   if(r.kind==='cast')return `${seen}。${r.label}が出演`;
   return r.title?seen:'高く評価した作品の関連作';
  }
  const m=item.movie,s=Number(m.score);
  if(m.work&&m.director&&Number(m.record)>=7)return `『${m.work}』の${m.director}監督`;
  if(s>=7.5&&Number(m.votes)>=20&&Number(m.votes)<300)return `観た人の評価が高い作品・${s.toFixed(1)}`;
  if(s>0&&Number(m.votes)>=30)return `話題作・評価 ${s.toFixed(1)}`;
  return 'いま上映中';
 }
 async function loadJson(name){
  // One download per file per page when the shared loader is present (read-only use below).
  if(typeof root.cinelvaSharedJson==='function'){const data=await root.cinelvaSharedJson('data/'+name);if(data==null)throw Error(name);return data;}
  const r=await root.fetch('data/'+name,{signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error(name);return r.json();}
 async function loadCandidates(){
  const [np,notes,theatrical]=await Promise.all([loadJson('now_playing.json'),loadJson('weekend-notes.json').then(d=>d.notes||{}).catch(()=>({})),(typeof root.cinelvaTheatrical==='function'?root.cinelvaTheatrical():loadJson('theatrical.json')).catch(()=>({movies:[]}))]);
  const state=root.CinelvaNowPlaying?.snapshotState?.(np);
  if(state!=='fresh')return [];
  const details=new Map();for(const row of theatrical.movies||[])if(row.id!=null)details.set(String(row.id),row);
  state_details=details;
  return (np.movies||[]).map(m=>{const d=details.get(String(m.id))||{},note=notes[m.id]||{};return {...m,date:note.date||d.date||'',record:note.record||0,work:note.work||'',streaming:note.streaming||0,revival:note.revival||0,director:m.director||d.director||'',genres:list(m.genres).length?m.genres:list(d.genres),runtime:m.runtime||d.runtime||0};});
 }
 function readRecords(){try{return root.CinelvaLibraryRecords?.all?.()||[];}catch{return [];}}
 function el(doc,tag,cls,text){const e=doc.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;}
 const STYLE=`#weekendPick{position:relative;isolation:isolate;overflow:hidden;margin:16px 0 24px;padding:16px 16px 16px;border:1px solid rgba(255,255,255,.14);border-radius:16px;background:#131313;color:#f4f2ed;min-width:0}
#weekendPick::before{content:"";position:absolute;inset:-30px;z-index:-2;background:var(--wp-bg,none) center/cover;filter:blur(34px) saturate(1.3);opacity:.5;transition:opacity .5s}
#weekendPick::after{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(180deg,rgba(9,9,9,.35),rgba(9,9,9,.82))}
@media (max-width:599px){#weekendPick{min-height:640px}}
#weekendPick h2{font-size:22px;margin:0 0 4px;line-height:1.25}
#weekendPick .wpLead{font-size:13px;line-height:1.6;color:#cfd2d8;margin:0 0 16px}
#weekendPick .wpHero{display:grid;grid-template-columns:38% minmax(0,1fr);gap:16px;align-items:end;margin:0 0 16px;animation:wpIn .45s cubic-bezier(.2,.8,.2,1) both}
#weekendPick .wpHeroPoster{width:100%;aspect-ratio:2/3;border-radius:12px;object-fit:cover;display:block;background:#1c2128;box-shadow:0 14px 32px rgba(0,0,0,.55),0 0 0 1px rgba(255,255,255,.08)}
#weekendPick .wpBadge{display:inline-block;font-size:11px;font-weight:700;color:#1a1408;background:#e6c27a;border-radius:24px;padding:4px 8px;margin:0 0 8px}
#weekendPick .wpHeroTitle{display:block;font-size:20px;line-height:1.3;font-weight:700;color:#fff;text-decoration:none;overflow-wrap:anywhere}
#weekendPick .wpMeta{font-size:13px;color:#cfd2d8;margin:8px 0 0}
#weekendPick .wpWhy{font-size:15px;line-height:1.55;margin:8px 0 0;color:#f4f2ed}
#weekendPick .wpGo{display:inline-flex;align-items:center;gap:8px;margin-top:12px;min-height:44px;padding:0 16px;border-radius:24px;background:#f4f2ed;color:#111;font-weight:700;font-size:15px;text-decoration:none}
#weekendPick .wpList{display:grid;gap:8px;margin:0 0 12px;padding:0;list-style:none}
#weekendPick .wpItem{display:grid;grid-template-columns:56px minmax(0,1fr) auto;gap:12px;align-items:center;padding:8px;border-radius:12px;background:rgba(255,255,255,.07);backdrop-filter:blur(6px);animation:wpIn .45s cubic-bezier(.2,.8,.2,1) both}
#weekendPick .wpItem:nth-child(2){animation-delay:.08s}
#weekendPick .wpPoster{width:56px;aspect-ratio:2/3;border-radius:8px;object-fit:cover;display:block;background:#1c2128}
#weekendPick .wpTitle{display:block;font-size:15px;font-weight:700;line-height:1.35;color:inherit;text-decoration:none;overflow-wrap:anywhere}
#weekendPick .wpItem .wpMeta{margin:2px 0 0;font-size:12px}#weekendPick .wpItem .wpWhy{font-size:12px;margin:2px 0 0;color:#cfd2d8}
#weekendPick .wpChev{font-size:17px;color:#cfd2d8}
#weekendPick .wpTools{display:flex;gap:8px;flex-wrap:wrap}
#weekendPick button{font:inherit;font-size:15px;min-height:44px;padding:8px 16px;border-radius:24px;border:1px solid rgba(255,255,255,.28);background:rgba(0,0,0,.3)!important;color:#f4f2ed!important;cursor:pointer}
#weekendPick button[aria-pressed="true"]{border-color:#e6c27a;background:rgba(230,194,122,.18)!important}
#weekendPick a:focus-visible,#weekendPick button:focus-visible{outline:2px solid #e6c27a;outline-offset:2px}
@keyframes wpIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){#weekendPick .wpHero,#weekendPick .wpItem{animation:none}#weekendPick::before{transition:none}}`;
 function href(m){return 'search.html?'+new URLSearchParams({id:idOf(m),search:m.title});}
 function posterOf(m){return root.CinelvaMovieIdentity?.posterFor?.(m)||m.poster||'';}
 function metaOf(m){return [m.year||'',Number(m.runtime)>0?`${Number(m.runtime)}分`:''].filter(Boolean).join('・');}
 function render(section,state){
  const doc=section.ownerDocument;
  section.replaceChildren();
  section.append(el(doc,'h2','','今週末これ観よう'));
  const res=state.result;
  if(!res||!res.picks.length){section.append(el(doc,'p','wpLead',state.loaded?'いま候補を出せる上映中の作品がありません。':'読み込み中…'));return;}
  section.append(el(doc,'p','wpLead',res.personal?'上映中の作品を、高く評価した作品と比べて選びました。':res.rated?'評価した作品とつながる上映作がないため、話題作を出しています。':'上映中の話題作です。作品に評価を付けると、好みに合わせて選びます。'));
  const [first,...rest]=res.picks,fm=first.movie,fp=posterOf(fm);
  section.style.setProperty('--wp-bg',fp?`url("${String(fp).replace(/["\\\n]/g,'')}")`:'none');
  const hero=el(doc,'div','wpHero');
  const img=el(doc,'img','wpHeroPoster');img.alt='';img.decoding='async';img.width=160;img.height=240;if(fp)img.src=fp;
  const info=el(doc,'div');
  const a=el(doc,'a','wpHeroTitle',fm.title);a.href=href(fm);
  info.append(el(doc,'span','wpBadge','いちばんのおすすめ'),a);
  const hm=metaOf(fm);if(hm)info.append(el(doc,'div','wpMeta',hm));
  info.append(el(doc,'p','wpWhy',reasonText(first,res.personal)));
  const go=el(doc,'a','wpGo','詳しく見る →');go.href=href(fm);info.append(go);
  hero.append(img,info);section.append(hero);
  if(rest.length){
   const ul=el(doc,'ol','wpList');
   for(const item of rest){
    const m=item.movie,li=el(doc,'li','wpItem'),box=el(doc,'div');
    const p=el(doc,'img','wpPoster');p.alt='';p.loading='lazy';p.decoding='async';p.width=56;p.height=84;const u=posterOf(m);if(u)p.src=u;
    const t=el(doc,'a','wpTitle',m.title);t.href=href(m);
    box.append(t);const mm=metaOf(m);if(mm)box.append(el(doc,'div','wpMeta',mm));box.append(el(doc,'div','wpWhy',reasonText(item,res.personal)));
    const chev=el(doc,'span','wpChev','›');chev.setAttribute('aria-hidden','true');
    li.append(p,box,chev);ul.append(li);
   }
   section.append(ul);
  }
  const tools=el(doc,'div','wpTools');
  const short=el(doc,'button','','2時間以内');short.type='button';short.setAttribute('aria-pressed',String(!!state.maxRuntime));
  short.onclick=()=>{state.maxRuntime=state.maxRuntime?0:120;state.offset=0;update(section,state);};
  const other=el(doc,'button','','別の候補を見る');other.type='button';other.hidden=res.poolSize<=SHOW;
  other.onclick=()=>{state.offset++;update(section,state);};
  tools.append(other,short);section.append(tools);
 }
 function update(section,state){
  state.result=pick(state.movies,state.records,{offset:state.offset,maxRuntime:state.maxRuntime,details:state_details});
  if(!state.result.picks.length&&state.maxRuntime){state.maxRuntime=0;state.offset=0;state.result=pick(state.movies,state.records,{details:state_details});}
  render(section,state);
 }
 async function mount(section){
  const doc=section.ownerDocument;
  if(!doc.getElementById('weekendPickStyle')){const s=doc.createElement('style');s.id='weekendPickStyle';s.textContent=STYLE;doc.head.append(s);}
  const state={movies:[],records:readRecords(),offset:0,maxRuntime:0,loaded:false,result:null};
  render(section,state);
  try{state.movies=await loadCandidates();}catch{state.movies=[];}
  state.loaded=true;
  if(!state.movies.length){section.hidden=true;return;}
  update(section,state);
 }
 return {tasteProfile,pick,worth,commonKeywords,reasonText,mount,loadCandidates};
});
