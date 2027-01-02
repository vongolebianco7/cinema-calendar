(function(root,factory){
 'use strict';const api=factory(root);
 if(typeof module==='object'&&module.exports)module.exports=api;
 root.CinelvaNowPlaying=api;
 if(root.document){const start=()=>{const section=root.document.getElementById('nowPlaying');if(section)api.mount(section);};if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',start,{once:true});else start();}
})(typeof globalThis==='object'?globalThis:this,function(root){
 'use strict';
 const AGE=36*3600000,FUTURE=300000;
 const positive=value=>Number.isSafeInteger(Number(value))&&Number(value)>0;
 const compact=value=>String(value||'').normalize('NFKC').toLocaleLowerCase().replace(/[\s\p{P}\p{S}]+/gu,'');
 function snapshotState(data,now=Date.now()){
  if(!data||data.schema_version!==1||data.region!=='JP'||data.source?.id!=='tmdb'||data.source?.endpoint!=='/movie/now_playing'||data.complete!==true||!Array.isArray(data.movies)||typeof data.generated_at!=='string'||!/(?:Z|[+-]\d{2}:\d{2})$/.test(data.generated_at))return 'unavailable';
  const time=Date.parse(data.generated_at);
  if(!Number.isFinite(time)||time>now+FUTURE||data.movies.some(m=>!positive(m.id)||typeof m.title!=='string'||!m.title.trim()))return 'unavailable';
  if(now-time>AGE)return 'stale';
  return data.movies.length?'fresh':'empty';
 }
 function selectMovies(movies,query='',sort='popular'){
  const seen=new Set(),term=compact(query);
  const selected=(movies||[]).filter(m=>{const id=String(m.id);if(seen.has(id))return false;seen.add(id);return !term||[m.title,m.original_title].some(x=>compact(x).includes(term));});
  return selected.sort(sort==='title'?(a,b)=>a.title.localeCompare(b.title,'ja')||Number(a.id)-Number(b.id):(a,b)=>(Number(b.popularity)||0)-(Number(a.popularity)||0)||a.title.localeCompare(b.title,'ja'));
 }
 // One page asks for this several times; the first answer serves them all.
 let snapshot=null;
 function readSnapshot(){
  if(!snapshot){
   snapshot=(async()=>{const early=root.cinelvaEarly?.take?.('data/now_playing.json',{cache:'no-cache'});const r=await(early||root.fetch('data/now_playing.json',{cache:'no-cache',signal:AbortSignal.timeout(8000)}));if(!r.ok)throw Error('snapshot unavailable');return r.json();})();
   snapshot.catch(()=>{snapshot=null});
  }
  return snapshot;
 }
 async function isCurrentlyPlaying(identity){
  if(!positive(identity))return false;
  try{const data=await readSnapshot();if(snapshotState(data)==='fresh'&&data.movies.some(m=>String(m.id)===String(identity)))return true;}catch{return false;}
  return recentBigRelease(identity);
 }
 // Revivals with a published run (午前十時の映画祭, limited reissues): in cinemas from the first day to the last, both included.
 function runIsOn(row,now=Date.now()){
  const day=new Date(now+9*3600e3).toISOString().slice(0,10),valid=v=>/^\d{4}-\d{2}-\d{2}$/.test(String(v))&&Number.isFinite(Date.parse(v)),weeks=Number(row?.limited_weeks);
  if(!valid(row?.date))return false;
  const end=valid(row.end_date)?row.end_date:Number.isInteger(weeks)&&weeks>0?new Date(Date.parse(row.date)+(weeks*7-1)*864e5).toISOString().slice(0,10):'';
  return !!end&&row.date<=day&&day<=end;
 }
 async function isRevivalRunning(identity){
  if(!positive(identity))return false;
  const read=async name=>{try{const r=await root.fetch('data/'+name,{signal:AbortSignal.timeout(8000)});return r.ok?(await r.json()).screenings||[]:[];}catch{return [];}};
  return (await Promise.all(['special_screenings.json','revival_screenings.json'].map(read))).flat().some(row=>String(row.tmdbId??row.tmdb_id??row.id)===String(identity)&&runIsOn(row));
 }
 // TMDB's now_playing window drops big releases after about a month, so a recent wide release with many votes still counts as showing.
 // Same rule as above, as a list: recent wide releases that TMDB's now_playing window has already dropped.
 // A small copy made at deploy time (scripts/build-lite-data.cjs); the source where none was built.
 const recentTheatrical=async()=>{const get=name=>root.fetch('data/'+name,{signal:AbortSignal.timeout(8000)}),r=await get('theatrical-recent.json').catch(()=>null);return r?.ok?r:get('theatrical.json')};
 async function recentBigRows(){
  try{
   const r=await recentTheatrical();if(!r.ok)return [];
   const d=await r.json(),rows=Array.isArray(d)?d:d.movies||[],today=new Date(Date.now()+9*3600e3).toISOString().slice(0,10),since=new Date(Date.now()+9*3600e3-56*864e5).toISOString().slice(0,10);
   return rows.filter(m=>positive(m.id)&&m.service==='劇場公開'&&Number(m.votes||0)>=300&&m.date>=since&&m.date<=today).map(m=>({...m,popularity:Math.min(Number(m.votes||0)/10,40),year:m.year||String(m.date).slice(0,4)}));
  }catch{return [];}
 }
 async function recentBigRelease(identity){
  try{
   const r=await recentTheatrical();if(!r.ok)return false;
   const d=await r.json(),rows=Array.isArray(d)?d:d.movies||[],today=new Date(Date.now()+9*3600e3).toISOString().slice(0,10),since=new Date(Date.now()+9*3600e3-56*864e5).toISOString().slice(0,10);
   return rows.some(m=>String(m.id)===String(identity)&&m.service==='劇場公開'&&Number(m.votes||0)>=300&&m.date>=since&&m.date<=today);
  }catch{return false;}
 }
 // When the detail API is slow or down, the site's own catalogs still know most films (title, poster, year, runtime, synopsis, score).
 async function localCatalogRow(identity){
  const read=async name=>{try{const r=await root.fetch('data/'+name,{signal:AbortSignal.timeout(8000)});if(!r.ok)return [];const d=await r.json();return Array.isArray(d)?d:d.movies||[];}catch{return [];}};
  for(const name of ['discover-catalog.json','theatrical.json','movies.json']){
   const row=(await read(name)).find(m=>String(m.tmdbId||m.id)===String(identity)||String(m.id)===String(identity));
   if(row&&row.title)return {...row,id:Number(row.tmdbId||row.id)||row.id,tmdbId:Number(row.tmdbId||row.id)||row.id,_localFallback:true};
  }
  return null;
 }
 async function detailFallback(identity){
  if(!positive(identity))return null;
  try{const data=await readSnapshot(),state=snapshotState(data);if(state==='unavailable')return null;const row=data.movies.find(m=>String(m.id)===String(identity));return row?{...row}:null;}catch{return null;}
 }
 // Detail-page fallback: the TMDB now-playing row if there is one, otherwise the site's own catalog row.
 async function localDetail(identity){
  if(!positive(identity))return null;
  return (await detailFallback(identity))||localCatalogRow(identity);
 }
 function buildCard(doc,movie,parent){
  root.CinelvaMovieIdentity?.ingest(movie);
  const wrap=doc.createElement('div');wrap.className='cinelva-discover-review-wrap';
  const card=doc.createElement('a');card.className='presetCard';card.dataset.nowPlayingId=String(movie.id);
  card.href='search.html?'+new URLSearchParams({id:String(movie.id),search:movie.title});
  const poster=doc.createElement('div');poster.className='presetCardPoster';
  const body=doc.createElement('div');body.className='presetCardBody';
  const title=doc.createElement('div');title.className='presetCardTitle';title.textContent=movie.title;body.append(title);
  const year=doc.createElement('div');year.className='presetCardMeta';year.textContent=[movie.year||'公開年未確認',Number(movie.runtime)>0?`${Number(movie.runtime)}分`:'上映時間未確認'].join(' · ');body.append(year);
  card.append(poster,body);wrap.append(card);
  const review=doc.createElement('div');review.className='cinelva-discover-review';wrap.append(review);
  root.CinelvaQuickRate?.mountInline(review,movie);
  parent.append(wrap);
  const artwork=root.CinelvaMovieIdentity?.posterFor(movie)||movie.poster;
  if(artwork)root.CinelvaMovieIdentity?.hydrateCard(poster,{...movie,poster:artwork});
  else{const missing=doc.createElement('span');missing.textContent='画像未提供';poster.append(missing);}
  return wrap;
 }
 // Fresh nationwide list for the calendar rail; null when the snapshot is stale, empty or unusable.
 let currentCache=null,currentAt=0;
 function loadCurrent(){
  if(currentCache&&Date.now()-currentAt<300000)return currentCache;
  currentAt=Date.now();
  currentCache=readSnapshot().then(data=>snapshotState(data)==='fresh'?selectMovies(data.movies):null).catch(()=>{currentCache=null;return null;});
  return currentCache;
 }
 // Horizontal rail that appends further cards as the reader nears its right end, so a long list stays light.
 function renderRail(rail,movies,batch=18){
  const doc=rail.ownerDocument;let next=0;
  const more=()=>{for(const movie of movies.slice(next,next+batch))buildCard(doc,movie,rail).classList.add('nowRailItem');next+=batch;};
  more();
  rail.addEventListener('scroll',()=>{if(next<movies.length&&rail.scrollLeft+rail.clientWidth>rail.scrollWidth-480)more();},{passive:true});
 }
 async function mount(section){
  const doc=section.ownerDocument,status=section.querySelector('[data-now-status]'),grid=section.querySelector('[data-now-grid]'),controls=section.querySelector('[data-now-controls]'),search=section.querySelector('[data-now-search]'),sort=section.querySelector('[data-now-sort]'),more=section.querySelector('[data-now-more]');
  let data,expanded=false;
  const unavailable=(message)=>{status.textContent=message;grid.replaceChildren();controls.hidden=true;more.hidden=true;};
  try{
   data=await readSnapshot();const state=snapshotState(data);
   if(state==='fresh'){const have=new Set(data.movies.map(m=>String(m.id))),extra=(await recentBigRows()).filter(m=>!have.has(String(m.id)));if(extra.length)data={...data,movies:[...data.movies,...extra]};}
   if(state==='stale'){unavailable('上映情報はありません');return;}
   if(state==='unavailable'){unavailable('上映情報を取得できません');return;}
   if(state==='empty'){unavailable('上映中の作品はありません');return;}
   controls.hidden=false;
   const render=()=>{
    const all=selectMovies(data.movies,search.value,sort.value),shown=expanded?all:all.slice(0,12);
    grid.replaceChildren();status.textContent='';
    if(!all.length){const empty=doc.createElement('p');empty.className='empty';empty.textContent='条件に合う上映中作品はありません。';grid.append(empty);}
    for(const movie of shown)buildCard(doc,movie,grid);
    more.hidden=all.length<=12;more.textContent=expanded?'閉じる':'すべて表示';more.setAttribute('aria-expanded',String(expanded));
   };
   search.addEventListener('input',()=>{expanded=false;render();});sort.addEventListener('change',render);more.addEventListener('click',()=>{expanded=!expanded;render();});render();
  }catch{unavailable('上映情報を取得できません');}
 }
 return {readSnapshot,forgetSnapshot:()=>{snapshot=null},snapshotState,selectMovies,detailFallback,localDetail,isCurrentlyPlaying,isRevivalRunning,runIsOn,recentBigRows,mount,loadCurrent,renderRail};
});
