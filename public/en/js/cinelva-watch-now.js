/* いま観られる（劇場／配信）: moved from the former streaming.html into 映画作品を探す. */
(()=>{
"use strict";
if(!document.getElementById("watchNow"))return;
const TARGETS=window.CinelvaRegion==="US"?["Netflix","Prime Video","Disney+","HBO Max","Hulu","Apple TV+","Peacock","Paramount+","Starz","MUBI","Criterion Channel","Tubi","Pluto TV","The Roku Channel"]:["Netflix","Prime Video","U-NEXT","Disney+","ABEMA","WOWOW","Hulu","FOD","Apple TV+","Lemino","DMM TV","TELASA"];
const aliases={
 "Netflix":n=>/^Netflix/i.test(n),
 "Prime Video":n=>/^(Prime Video|Amazon Prime Video with Ads|Amazon Video)$/i.test(n),
 "U-NEXT":n=>/U-Next/i.test(n),
 "Disney+":n=>/Disney\+/i.test(n),
 "ABEMA":n=>/^ABEMA$/i.test(n),
 "WOWOW":n=>/WOWOW/i.test(n),
 "Hulu":n=>/^Hulu$/i.test(n),
 "FOD":n=>/^FOD$/i.test(n),
 "Apple TV+":n=>/^Apple TV\+$/i.test(n),
 "Lemino":n=>/^Lemino$/i.test(n),
 "DMM TV":n=>/^DMM TV$/i.test(n),
 "TELASA":n=>/^TELASA$/i.test(n)
};
const $=id=>document.getElementById(id);
let all=[],rest=null,kind="flatrate",shown={streaming:0};const PAGE=12;
const clean=s=>String(s||"").normalize("NFKC").toLocaleLowerCase("ja").trim();
const providerNames=m=>kind==="free_ads"?[...(m?.free||[]),...(m?.ads||[])]:Array.isArray(m?.[kind])?m[kind]:kind==="flatrate"?(m?.services||[]):[];
const matchesTarget=(name,target)=>(window.CinelvaRegion==="US"?name===target:aliases[target](name));
// Thousands of titles share a few dozen provider names; match each name once.
const targetByName=new Map();
const findTarget=name=>{if(!targetByName.has(name))targetByName.set(name,TARGETS.find(target=>matchesTarget(name,target)));return targetByName.get(name)};
function posterFor(m,entry){
 const helper=window.CinelvaMovieIdentity;
 let url=helper?.posterFor?.(m)||m.poster||m.poster_url||entry?.poster||null;
 if(!url&&m.poster_path)url="https://image.tmdb.org/t/p/w342"+m.poster_path;
 if(!url&&entry?.poster_path)url="https://image.tmdb.org/t/p/w342"+entry.poster_path;
 return typeof url==="string"&&url.trim()?url:null;
}
function metaDate(movie, theatricalEntry){
 const raw=movie.jp_release_date||movie.release_date||theatricalEntry?.date||"";
 if(/^\d{4}-\d{2}-\d{2}$/.test(raw)){const d=new Date(raw+"T00:00:00Z");return d.getUTCFullYear()+"/"+(d.getUTCMonth()+1)+"/"+d.getUTCDate()+" 公開"}
 return /^\d{4}$/.test(movie.year||"")?movie.year+"年製作":"公開日未確認";
}
// Details filled in by scripts/enrich_movie_details.py; catalog values win when present.
function withDetails(movie,entry){const out={...movie};for(const key of ["runtime","jp_release_date","year","score","votes"])if(!out[key]&&entry[key])out[key]=entry[key];return out}
const MAIN_CHIPS={"HBO Max":["HBO Max","hbo"],"Peacock":["Peacock","peacock"],"Paramount+":["Paramount+","paramount"],"Apple TV+":["Apple TV+","appletv"],"Netflix":["Netflix","netflix"],"Prime Video":["Prime","prime"],"U-NEXT":["U-NEXT","unext"],"Hulu":["Hulu","hulu"],"Disney+":["Disney+","disney"]};
// Service tags; they link to the title's verified TMDB observation when there is one.
function serviceChips(row,section,providers){
 if(section!=="streaming")return "";
 const main=providers.filter(name=>MAIN_CHIPS[name]),shownNames=main.length?main:(providers.length?providers:providerNames(row.entry)).slice(0,3);
 const chips=shownNames.map(name=>'<span class="wnChip '+(MAIN_CHIPS[name]?.[1]||"other")+'">'+escapeHtml(MAIN_CHIPS[name]?.[0]||name)+'</span>').join("");
 const url=verifiedSourceUrl(row);
 if(!url)return '<div class="wnServices">'+chips+'</div>';
 const title=row.entry.title||row.movie?.title||"作品";
 return '<a class="sourceLink wnServices" href="'+escapeHtml(url)+'" target="_blank" rel="noopener noreferrer" aria-label="'+escapeHtml(title+'の配信情報の確認元（TMDB）')+'">'+chips+'</a>';
}
function verifiedSourceUrl(row){
 if(!row?.entry?.source_url)return "";
 try{
  const url=new URL(row.entry.source_url),match=url.pathname.match(new RegExp("^/movie/(\\d+)(?:-[^/]*)?/watch/?$","i"));
  if(url.protocol!=="https:"||url.hostname!=="www.themoviedb.org"||!match||match[1]!==String(row.id))return "";
  return url.href;
 }catch{return ""}
}
function cardHtml(row,section){
 const m=row.movie||{},title=row.entry?.title||m.title||m.name||"タイトル未確認",id=row.id;
 const providers=section==="streaming"?[...new Set(providerNames(row.entry).map(findTarget).filter(Boolean))]:[];
 const img=posterFor(m,row.entry);
 const runtime=Number(m.runtime)>0?Number(m.runtime)+"分":"上映時間未確認";
 const date=metaDate(m,null);
 const movie={...m,id:Number(id),tmdbId:String(id),title};
 return '<article class="wnCard" data-movie-id="'+escapeHtml(id)+'"><a class="cardMain" href="search.html?'+new URLSearchParams({id,search:title}).toString()+'" aria-label="'+escapeHtml(title)+'の作品詳細"><div class="poster" data-popular-id="'+escapeHtml(id)+'" data-fallback="ポスター未確認">'+(img?'<img loading="lazy" decoding="async" src="'+img.replace('/t/p/w500/','/t/p/w342/').replaceAll('"',"&quot;")+'" alt="'+escapeHtml(title)+'のポスター">':'ポスター未確認')+'</div><div class="wnBody"><div class="wnTitle">'+escapeHtml(title)+'</div><div class="wnMeta"><span>'+escapeHtml(runtime)+'</span><span>'+escapeHtml(date)+'</span></div></div></a>'+serviceChips(row,section,providers)+'<div class="cinelva-review-slot" data-review-id="'+escapeHtml(id)+'"></div></article>';
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
// Any stored artwork field already makes posterFor truthy; only rows without one need the shared lookup.
function hasPoster(row){try{const m=row.movie||{},e=row.entry;return (m.poster||m.poster_url||m.poster_path||e?.poster||e?.poster_path||posterFor(m,e))?1:0}catch(e){return 0}}
// Poster lookup is comparatively costly; look it up once per row, never inside the comparator.
function postersFirst(rows,compare){const has=new Map(rows.map(row=>[row,hasPoster(row)]));return rows.sort((a,b)=>(has.get(b)-has.get(a))||compare(a,b))}
// The order never depends on the chosen service or offer type, so thousands of titles are sorted once per data load.
function sortAll(){postersFirst(all,(a,b)=>(Number(b.movie?.votes||0)-Number(a.movie?.votes||0))||(a.entry.title||"").localeCompare(b.entry.title||"","ja"))}
// Services a title is offered on for the chosen offer type; null when it is not offered that way at all.
function rowTargets(row){
 const cache=row.targets||(row.targets={});
 if(!(kind in cache)){const names=providerNames(row.entry);cache[kind]=names.length?new Set(names.map(findTarget).filter(Boolean)):null;}
 return cache[kind];
}
function filtered(){const service=$("service").value;return all.filter(row=>{const targets=rowTargets(row);return targets&&(!service||targets.has(service))})}
function mountCards(grid,rows,section){for(const slot of grid.querySelectorAll("[data-review-id]")){const row=rows.find(item=>String(item.id)===slot.dataset.reviewId);if(row)window.CinelvaQuickRate?.mountInline(slot,{...row.movie,id:Number(row.id),tmdbId:String(row.id),title:row.movie.title||row.entry?.title});}for(const card of grid.querySelectorAll(".wnCard[data-movie-id]")){const row=rows.find(item=>String(item.id)===card.dataset.movieId);const image=card.querySelector(".poster img");if(row&&image)window.CinelvaMovieIdentity?.hydratePoster(image,{...row.movie,id:Number(row.id),tmdbId:String(row.id),title:row.movie.title||row.entry?.title,poster:image.getAttribute("src")});}}
function render(section,reset=true){
 const list=filtered();
 if(rest&&(!reset||list.slice(0,PAGE).some(row=>!row.entry.title&&!row.movie?.title))){
  loadRest().then(()=>render(section,reset)).catch(()=>{$("streamingStatus").textContent="続きを読み込めませんでした。もう一度お試しください。"});return;
 }
 const grid=$("streamingGrid"),count=$("streamingCount"),status=$("streamingStatus"),more=$("streamingMore");
 if(reset)shown[section]=0;const from=shown[section],visible=list.slice(0,from+PAGE);shown[section]=visible.length;
 if(reset){grid.innerHTML=visible.map(row=>cardHtml(row,section)).join("")||'<div class="wnEmpty">条件に合う作品はありません。</div>';grid.scrollLeft=0;mountCards(grid,visible,section);}
 else{const added=visible.slice(from),box=document.createElement("div");box.innerHTML=added.map(row=>cardHtml(row,section)).join("");mountCards(box,added,section);grid.append(...box.children);}count.textContent=list.length.toLocaleString("ja-JP")+"作品";
 {const totals=new Map();for(const row of list)for(const target of rowTargets(row))totals.set(target,(totals.get(target)||0)+1);const coverage=TARGETS.map(target=>{const n=totals.get(target);return n?target+" "+n:null;}).filter(Boolean).join("・");status.textContent=list.length.toLocaleString("ja-JP")+"作品 · "+({flatrate:"見放題",free_ads:"無料・広告つき",rent:"レンタル",buy:"購入"}[kind])+" · "+(coverage||"該当なし");}
 {const days=visible.map(row=>Date.parse(row.entry.checked_at||"")).filter(Number.isFinite),md=t=>new Date(t).toLocaleDateString("ja-JP",{month:"numeric",day:"numeric"}),source=$("streamingSource");
  if(source){const a=days.length?md(Math.min(...days)):"",b=days.length?md(Math.max(...days)):"";source.textContent=days.length?"配信情報：TMDB／JustWatch（"+(a===b?a:a+"〜"+b)+"確認）":"";}}
 more.hidden=shown[section]>=list.length;more.textContent="さらに表示 ("+shown[section].toLocaleString("ja-JP")+" / "+list.length.toLocaleString("ja-JP")+")";
}
// Providers for every title, plus names and artwork for the ones the first cards of any filter can show.
async function loadAvailability(loadJson){
 if(window.cinelvaAvailabilityTags)try{
  const tags=await window.cinelvaAvailabilityTags();
  if(tags&&!tags.partial)return tags;
  if(tags){const cards=await window.cinelvaAvailabilityCards("head");rest="waiting";return {...tags,cards};}
 }catch{}
 return window.cinelvaAvailability?window.cinelvaAvailability():loadJson("/data/availability.json");
}
// The remaining names and artwork, read once a visitor goes past the first cards.
let restLoading=null;
function loadRest(){
 return restLoading||(restLoading=window.cinelvaAvailabilityCards("rest").then(cards=>{
  for(const row of all)if(cards[row.id]){Object.assign(row.entry,cards[row.id]);if(!row.movie.title)row.movie.title=cards[row.id].title;row.movie=withDetails(row.movie,row.entry);}
  sortAll();rest=null;
 }).catch(error=>{restLoading=null;throw error}));
}
// Lets taps and scrolling through between the steps of a long load.
const breathe=()=>new Promise(resolve=>setTimeout(resolve,0));
async function load(){
 const note=$("dataNote");
 try{
  // Shared loader: discover.html reads the same files; download/parse each once.
  const loadJson=window.cinelvaSharedJson||(url=>fetch(url).then(r=>r.ok?r.json():null));
  const [av,moviesJson,theatricalJson]=await Promise.all([loadAvailability(loadJson),window.cinelvaMovies?window.cinelvaMovies():loadJson("/data/movies.json"),window.cinelvaTheatrical?window.cinelvaTheatrical():loadJson("/data/theatrical.json")]);
  if(!av||!moviesJson||!theatricalJson)throw Error("data");
  await breathe();
  // Copy records: the parsed JSON is shared with other scripts and must stay read-only.
  const movies=Array.isArray(moviesJson)?moviesJson:(moviesJson.movies||[]),byId=new Map(movies.map(m=>[String(m.tmdbId||m.tmdb_id||m.id||""),{...m}]));
  const jpRelease=new Map((theatricalJson.movies||[]).filter(item=>item.event==="theatrical"&&/^\d{4}-\d{2}-\d{2}$/.test(item.date||"")).map(item=>[String(item.tmdbId||item.tmdb_id||item.id||""),item.date]));
  for(const [id,movie] of byId){if(jpRelease.has(id))movie.jp_release_date=jpRelease.get(id);}
  // Drop stale and unavailable titles before building rows; most of the file ends here.
  const now=Date.now(),usable=entry=>{const checked=Date.parse(entry.checked_at||""),age=now-checked;return Number.isFinite(checked)&&age>=0&&age<=7*86400000&&[entry.flatrate||entry.services,entry.free,entry.ads,entry.rent,entry.buy].some(names=>names?.length>0)};
  all=Object.entries(av.movies||{}).filter(([,entry])=>usable(entry)).map(([id,source])=>{const entry=av.cards?{...source,...av.cards[id]}:source;return {id,entry,movie:withDetails(byId.get(id)||{id:Number(id),tmdbId:id,title:entry.title},entry)}});
  await breathe();
  sortAll();
  await breathe();
  const services=new Set(all.flatMap(row=>[...(row.entry.flatrate||row.entry.services||[]),...(row.entry.free||[]),...(row.entry.ads||[]),...(row.entry.rent||[]),...(row.entry.buy||[])].map(findTarget).filter(Boolean)));
  $("service").innerHTML='<option value="">すべてのサービス</option>'+TARGETS.map(s=>'<option value="'+s+'">'+s+(services.has(s)?"":"（直近データなし）")+'</option>').join("");
  note.textContent="";
  render("streaming");
 }catch{
  note.textContent="作品情報を読み込めませんでした。時間をおいて再度お試しください。";
  $("streamingStatus").textContent="データ取得に失敗しました。";$("streamingGrid").innerHTML="";
 }
}
$("service").addEventListener("change",()=>render("streaming"));
document.querySelectorAll("[data-kind]").forEach(button=>button.addEventListener("click",()=>{
 kind=button.dataset.kind;document.querySelectorAll("[data-kind]").forEach(b=>b.setAttribute("aria-pressed",String(b===button)));render("streaming");
}));
// Cards scroll sideways so the page height stays fixed; the next batch loads near the end of the row.
{const grid=$("streamingGrid");grid.addEventListener("scroll",()=>{if(!$("streamingMore").hidden&&grid.scrollLeft+grid.clientWidth*2>=grid.scrollWidth)render("streaming",false);},{passive:true});}
$("streamingMore").addEventListener("click",()=>render("streaming",false));
// The shelf sits below the first screens, so its data (availability, catalog) is fetched and parsed once the section is about to be seen.
{const host=document.getElementById("watchNow");
 if(host&&"IntersectionObserver" in window){const observer=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting)){observer.disconnect();load()}},{rootMargin:"700px 0px"});observer.observe(host)}
 else load();}
})();
