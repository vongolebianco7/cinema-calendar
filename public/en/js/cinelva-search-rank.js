/* Shared movie-search ordering and instant local matches for every search box.
   Order: now showing, then popularity. Films of one series stay together, newest first. */
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;root.CinelvaSearchRank=api;})(typeof window!=='undefined'?window:globalThis,function(root){
 'use strict';
 // Ignores separators, voicing marks, long vowels and hiragana/katakana differences.
 const fold=v=>String(v||'').normalize('NFKC').toLowerCase().replace(/[ぁ-ゖ]/g,c=>String.fromCharCode(c.charCodeAt(0)+0x60)).replace(/[\s\p{P}\p{S}]+/gu,'').normalize('NFD').replace(/[゙゚]/g,'').normalize('NFC').replace(/ー/g,'');
 // Same text apart from separators and kana type: ranks above voicing-insensitive matches.
 const strict=v=>String(v||'').normalize('NFKC').toLowerCase().replace(/[ぁ-ゖ]/g,c=>String.fromCharCode(c.charCodeAt(0)+0x60)).replace(/[\s\p{P}\p{S}]+/gu,'');
 const idOf=m=>Number(m&&(m.tmdbId||m.id))||0;
 const titles=m=>[window.CinelvaEn.translate(m.title||m.name),m.title,m.name,m.original_title,m.originalTitle,m.original_name,...(m.aliases||[])].filter(Boolean);
 const dateOf=m=>String(m.release_date||m.releaseDate||m.date||m.year||'').slice(0,10);
 function seriesKey(title){
  let t=String(title||'').normalize('NFKC').toLowerCase().trim();
  t=t.replace(/^[a-z0-9 ]+\/(?=.*[ぁ-んァ-ヶ一-龠])/,'').replace(/^(劇場版|映画)\s*/,'').replace(/[「」『』]/g,' ').trim();
  const head=t.split(/\s*[:\/~〜\-–—―]\s*|\s+(?=part\b|パート)/)[0];
  if(head.length>=3)t=head;
  t=t.replace(/\s*(?:part|パート|vol\.?|chapter)\s*(?:\d{1,2}|[ivx]{1,4}|one|two|three|four)$/,'').replace(/(?<=[^\d\s])\s*(?:\d{1,2}(?:\.\d)?|\s[ivx]{1,4})$/,'');
  return fold(t);
 }
 const script=root.document?.currentScript?.src||(root.location?new URL('/js/cinelva-search-rank.js',root.location.href).href:'');
 let nowShowing=new Map(),local=[],loading=null;
 function load(){
  if(loading)return loading;
  if(typeof root.fetch!=='function'||!root.document)return loading=Promise.resolve();
  const movieList=()=>typeof root.cinelvaMovies==='function'?root.cinelvaMovies().catch(()=>null):read('movies-list.json').then(d=>d?.movies?d:read('movies.json'));
  const catalogList=()=>typeof root.cinelvaCatalog==='function'?root.cinelvaCatalog().catch(()=>null):read('discover-list.json').then(d=>d?.movies?d:read('discover-catalog.json'));
  const read=name=>(typeof root.cinelvaSharedJson==='function'?root.cinelvaSharedJson('data/'+name):root.fetch(new URL('/data/'+name,script).href).then(r=>r.ok?r.json():null)).catch(()=>null);
  return loading=Promise.all([read('now_playing.json'),movieList(),catalogList(),read('best10-manual-additions.json'),read('search-ja-titles.json')]).then(([now,movies,popular,extra,named])=>{
   // A snapshot older than three days no longer says what is in theatres.
   const fresh=now&&Date.now()-Date.parse(now.generated_at)<3*86400000;
   setData({nowShowing:fresh?now.movies:[],local:[...(fresh?now.movies:[]),...((popular&&popular.movies)||[]),...((movies&&movies.movies)||(Array.isArray(movies)?movies:[])),...(((extra&&extra.films)||[]).map(f=>({...f,id:f.tmdbId}))),...((named&&named.films)||[])]});
  });
 }
 function setData(data){
  nowShowing=new Map((data.nowShowing||[]).map(m=>[idOf(m),Number(m.popularity)||0]));
  // One entry per film, keeping the richest values seen across the datasets.
  const byId=new Map();
  for(const m of data.local||[]){const id=idOf(m);if(!id)continue;const old=byId.get(id);if(!old){byId.set(id,{...m,id,tmdbId:id});continue}for(const [k,v] of Object.entries(m))if(!old[k]&&v)old[k]=v;}
  local=[...byId.values()];
 }
 const isNowShowing=m=>nowShowing.has(idOf(m));
 function matches(term,limit){const key=fold(term);if(!key)return[];return sort(local.filter(m=>titles(m).some(t=>fold(t).includes(key))),term).slice(0,limit||100);}
 function sort(list,term){
  const key=fold(term),exact=strict(term),known=new Map(local.map(m=>[idOf(m),m]));
  // A one-character title (顔) would drown among longer ones, so an exact match leads there.
  // Prefer the original release date, so a revival screening does not reorder a series.
  const rows=(list||[]).map((m,i)=>{
   const k=known.get(idOf(m))||{},votes=Math.max(Number(m.votes??m.vote_count)||0,Number(k.votes)||0);
   return {m,i,hit:exact.length===1&&[...titles(m),...titles(k)].some(t=>strict(t)===exact)?3:!key||titles(m).some(t=>strict(t).includes(exact))?2:titles(m).some(t=>fold(t).includes(key))?1:0,now:isNowShowing(m)?1:0,pop:nowShowing.get(idOf(m))||0,votes,date:String(k.release_date||m.release_date||'').slice(0,10)||dateOf(m)||dateOf(k),series:seriesKey(m.title||m.name)};
  });
  const better=(a,b)=>b.hit-a.hit||b.now-a.now||b.pop-a.pop||b.votes-a.votes||a.i-b.i;
  const groups=new Map();
  for(const r of rows){const g=r.hit+':'+(r.series||'#'+r.i);if(!groups.has(g))groups.set(g,[]);groups.get(g).push(r);}
  return [...groups.values()]
   .map(g=>({top:[...g].sort(better)[0],g:g.sort((a,b)=>b.date.localeCompare(a.date)||better(a,b))}))
   .sort((a,b)=>better(a.top,b.top)).flatMap(x=>x.g.map(r=>r.m));
 }
 // Warm the local index as soon as someone is about to type.
 if(root.document)root.document.addEventListener('focusin',e=>{if(e.target.matches&&e.target.matches('input[type="search"],input[type="text"],input:not([type])'))load();});
 return {fold,seriesKey,sort,matches,load,setData,isNowShowing};
});
