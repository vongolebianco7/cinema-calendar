/* Search page: in-page search box, empty-state home (recent searches + link to 映画作品を探す),
   result filters (すべて / 上映中 / 見放題配信) and a 24-card first page with "もっと見る". */
(function(root){
 'use strict';
 const doc=root.document,KEY='cinelva-recent-searches-v1',PAGE=24;
 const $=id=>doc.getElementById(id);
 const compact=v=>String(v||'').normalize('NFKC').toLocaleLowerCase().replace(/[\s\p{P}\p{S}]+/gu,'');
 // Same identity rule as the page's movieTmdbId: explicit TMDB ids, a TMDB URL, or the id of a TMDB/catalog row.
 const idOf=m=>String(root.movieTmdbId?.(m)||m?.tmdbId||m?.tmdb_id||String(m?.tmdb||'').match(/themoviedb\.org\/movie\/(\d+)/)?.[1]||((m?.catalog||m?.source==='tmdb')?m?.id:'')||'');
 let filter='all',expanded=false,term='',repaint=null;
 let nowIds=null,streamIds=null,streamLoading=null;
 let lastAll=null,lastNowCount=0;

 function readRecent(){try{const v=JSON.parse(root.localStorage.getItem(KEY)||'[]');return Array.isArray(v)?v.filter(x=>typeof x==='string').slice(0,8):[];}catch{return [];}}
 function remember(value){const v=String(value||'').trim();if(!v)return;try{root.localStorage.setItem(KEY,JSON.stringify([v,...readRecent().filter(x=>x!==v)].slice(0,8)));}catch{}}

 const nowReady=(root.CinelvaNowPlaying?.readSnapshot?root.CinelvaNowPlaying.readSnapshot():root.fetch('/data/now_playing.json').then(r=>r.ok?r.json():null)).then(d=>{
  const movies=Array.isArray(d?.movies)?d.movies:[];
  nowIds=new Set(movies.map(m=>String(m.id)));
  return Promise.resolve(root.CinelvaNowPlaying?.recentBigRows?.()).then(rows=>{for(const m of rows||[])nowIds.add(String(m.id));return movies;},()=>movies);
 }).catch(()=>{nowIds=new Set();return [];});
 function loadStreaming(){
  if(!streamLoading)streamLoading=root.fetch('/data/availability-tags.json').then(r=>r.ok?r:root.fetch('/data/availability.json')).catch(()=>root.fetch('/data/availability.json')).then(r=>r.ok?r.json():null).then(d=>{
   /* The small file keeps each title as [hour, flatrate, ...]; the source file keeps named fields. */
   streamIds=new Set(Object.entries(d?.movies||{}).filter(([,v])=>{const flat=Array.isArray(v)?v[1]:v?.flatrate;return Array.isArray(flat)&&flat.length;}).map(([k])=>String(k)));
  }).catch(()=>{streamIds=new Set();}).then(()=>repaint?.());
  return streamLoading;
 }
 const isNow=m=>nowIds?.has(idOf(m))||m?._currentlyPlaying===true;
 const isStreaming=m=>streamIds?.has(idOf(m));

 function begin(value){
  const next=String(value||'').trim();
  if(next!==term){term=next;filter='all';expanded=false;}
  const input=$('pageQ');if(input&&input.value!==next)input.value=next;
  const home=$('searchHome');if(home)home.hidden=true;
 }
 function apply(list){
  if(filter==='now')return list.filter(isNow);
  if(filter==='streaming')return streamIds?list.filter(isStreaming):[];
  return list;
 }
 function subline(m){
  // Same-title films (ゴジラ 1954 / 1984 / 1998) need something besides the year to tell them apart.
  const director=String(m?.director||'').trim();
  if(director)return '監督 '+director;
  const original=String(m?.original_title||m?.originalTitle||'').trim();
  return original&&compact(original)!==compact(m?.title)?original:'';
 }
 function after(all,shown,again){
  repaint=again;
  const filters=$('searchFilters'),grid=$('grid'),more=$('searchMore');
  if(!filters||!grid||!more)return;
  filters.hidden=!all.length;
  const count=(name,fn)=>'<button type="button" data-filter="'+name+'" aria-pressed="'+(filter===name)+'">'+fn+'</button>';
  lastAll=all;const nowCount=lastNowCount=all.filter(isNow).length,streamLabel=streamIds?'（'+all.filter(isStreaming).length+'）':'';
  filters.innerHTML=count('all','すべて（'+all.length+'）')+count('now','上映中（'+nowCount+'）')+count('streaming','見放題配信'+streamLabel);
  filters.querySelectorAll('button').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;expanded=false;if(filter==='streaming'&&!streamIds){loadStreaming();}repaint?.();});
  if(filter==='streaming'&&!streamIds){doc.getElementById('status').textContent='配信情報を読み込み中…';}
  const limited=!expanded&&shown.length>PAGE;
  grid.classList.toggle('isLimited',limited);
  more.hidden=!limited;
  more.textContent='もっと見る（残り'+(shown.length-PAGE)+'件）';
  more.onclick=()=>{expanded=true;grid.classList.remove('isLimited');more.hidden=true;};
 }

 function runSearch(value){
  const q=doc.querySelector('.gSearch');if(!q||typeof root.search!=='function')return;
  q.value=value;root.search();
 }
 async function renderHome(){
  const home=$('searchHome');if(!home)return;
  const params=new URLSearchParams(root.location.search);
  if(params.get('search')||params.get('id')||params.get('person')||params.get('type')||doc.body?.dataset.personSearch==='true')return;
  const recent=readRecent();
  let html='';
  if(recent.length)html+='<h2>最近の検索</h2><div class="searchRecent">'+recent.map(v=>'<button type="button" data-recent="'+v.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c])+'">'+v.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c])+'</button>').join('')+'</div>';
  if(!recent.length)html+='<h2>こんな検索ができます</h2><div class="searchRecent">'+['ゴジラ','是枝裕和','オードリー・ヘプバーン'].map(v=>'<button type="button" data-recent="'+v+'">'+v+'</button>').join('')+'</div>';
  home.innerHTML=html+'<a class="searchHomeLink" href="discover.html#watchNow">上映中・配信中から探す →</a>';
  home.hidden=false;
  home.querySelectorAll('[data-recent]').forEach(b=>b.onclick=()=>runSearch(b.dataset.recent));
 }
 function wireForm(){
  const form=$('pageSearchForm'),input=$('pageQ');if(!form||!input)return;
  const params=new URLSearchParams(root.location.search);input.value=params.get('search')||'';
  form.addEventListener('submit',e=>{e.preventDefault();const v=input.value.trim();if(v)runSearch(v);else input.focus();});
 }
 nowReady.then(()=>{if(repaint&&lastAll&&lastAll.filter(isNow).length!==lastNowCount)repaint();});
 root.CinelvaSearchPage={remember,begin,filter:apply,subline,after,readRecent};
 if(doc){const start=()=>{wireForm();renderHome();};if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',start,{once:true});else start();}
})(typeof globalThis==='object'?globalThis:this);
