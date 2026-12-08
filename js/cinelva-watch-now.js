/* いま観られる（劇場／配信）: moved from the former streaming.html into 映画作品を探す. */
(()=>{
"use strict";
if(!document.getElementById("watchNow"))return;
const TARGETS=["Netflix","Prime Video","U-NEXT","Disney+","ABEMA","WOWOW","Hulu","FOD","Apple TV+","Lemino","DMM TV","TELASA"];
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
let all=[],theatrical=[],kind="flatrate",shown={theatrical:0,streaming:0};const PAGE=12;
const clean=s=>String(s||"").normalize("NFKC").toLocaleLowerCase("ja").trim();
const providerNames=m=>kind==="free_ads"?[...(m?.free||[]),...(m?.ads||[])]:Array.isArray(m?.[kind])?m[kind]:kind==="flatrate"?(m?.services||[]):[];
const matchesTarget=(name,target)=>aliases[target](name);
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
const MAIN_CHIPS={"Netflix":["Netflix","netflix"],"Prime Video":["Prime","prime"],"U-NEXT":["U-NEXT","unext"],"Hulu":["Hulu","hulu"],"Disney+":["Disney+","disney"]};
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
 const date=metaDate(m,section==="theatrical"?row.entry:null);
 const movie={...m,id:Number(id),tmdbId:String(id),title};
 return '<article class="wnCard" data-movie-id="'+escapeHtml(id)+'"><a class="cardMain" href="search.html?'+new URLSearchParams({id,search:title}).toString()+'" aria-label="'+escapeHtml(title)+'の作品詳細"><div class="poster" data-popular-id="'+escapeHtml(id)+'" data-fallback="ポスター未確認">'+(img?'<img loading="lazy" decoding="async" src="'+img.replace('/t/p/w500/','/t/p/w342/').replaceAll('"',"&quot;")+'" alt="'+escapeHtml(title)+'のポスター">':'ポスター未確認')+'</div><div class="wnBody"><div class="wnTitle">'+escapeHtml(title)+'</div><div class="wnMeta"><span>'+escapeHtml(runtime)+'</span><span>'+escapeHtml(date)+'</span></div></div></a>'+serviceChips(row,section,providers)+'<div class="cinelva-review-slot" data-review-id="'+escapeHtml(id)+'"></div></article>';
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
// Any stored artwork field already makes posterFor truthy; only rows without one need the shared lookup.
function hasPoster(row){try{const m=row.movie||{},e=row.entry;return (m.poster||m.poster_url||m.poster_path||e?.poster||e?.poster_path||posterFor(m,e))?1:0}catch(e){return 0}}
// Poster lookup is comparatively costly; look it up once per row, never inside the comparator.
function postersFirst(rows,compare){const has=new Map(rows.map(row=>[row,hasPoster(row)]));return rows.sort((a,b)=>(has.get(b)-has.get(a))||compare(a,b))}
function filtered(section){
 const q="",service=$("service").value;
 if(section==="theatrical")return postersFirst(theatrical.filter(row=>!q||clean(row.movie.title).includes(q)),(a,b)=>(Number(b.movie.popularity||0)-Number(a.movie.popularity||0))||a.movie.title.localeCompare(b.movie.title,"ja"));
 return postersFirst(all.filter(row=>{const names=providerNames(row.entry),targets=names.map(findTarget).filter(Boolean);return names.length>0&&(!q||clean(row.entry.title||row.movie?.title).includes(q))&&(!service||targets.includes(service));}),(a,b)=>(Number(b.movie?.votes||0)-Number(a.movie?.votes||0))||(a.entry.title||"").localeCompare(b.entry.title||"","ja"));
}
function mountCards(grid,rows,section){for(const slot of grid.querySelectorAll("[data-review-id]")){const row=rows.find(item=>String(item.id)===slot.dataset.reviewId);if(row)window.CinelvaQuickRate?.mountInline(slot,{...row.movie,id:Number(row.id),tmdbId:String(row.id),title:row.movie.title||row.entry?.title});}for(const card of grid.querySelectorAll(".wnCard[data-movie-id]")){const row=rows.find(item=>String(item.id)===card.dataset.movieId);const image=card.querySelector(".poster img");if(row&&image)window.CinelvaMovieIdentity?.hydratePoster(image,{...row.movie,id:Number(row.id),tmdbId:String(row.id),title:row.movie.title||row.entry?.title,poster:image.getAttribute("src")});}}
function render(section,reset=true){
 const isTheatrical=section==="theatrical",list=filtered(section),grid=$(isTheatrical?"theatricalGrid":"streamingGrid"),count=$(isTheatrical?"theatricalCount":"streamingCount"),status=$(isTheatrical?"theatricalStatus":"streamingStatus"),more=$(isTheatrical?"theatricalMore":"streamingMore");
 if(reset)shown[section]=0;const from=shown[section],visible=list.slice(0,from+PAGE);shown[section]=visible.length;
 if(reset){grid.innerHTML=visible.map(row=>cardHtml(row,section)).join("")||'<div class="wnEmpty">'+(isTheatrical?"現在表示できる劇場公開作品はありません。":"条件に合う作品はありません。")+'</div>';grid.scrollLeft=0;mountCards(grid,visible,section);}
 else{const added=visible.slice(from),box=document.createElement("div");box.innerHTML=added.map(row=>cardHtml(row,section)).join("");mountCards(box,added,section);grid.append(...box.children);}count.textContent=list.length.toLocaleString("ja-JP")+"作品";
 if(isTheatrical)status.textContent="";
 else{const coverage=TARGETS.map(target=>{const n=list.filter(row=>providerNames(row.entry).some(name=>findTarget(name)===target)).length;return n?target+" "+n:null;}).filter(Boolean).join("・");status.textContent=list.length.toLocaleString("ja-JP")+"作品 · "+({flatrate:"見放題",free_ads:"無料・広告つき",rent:"レンタル",buy:"購入"}[kind])+" · "+(coverage||"該当なし");}
 if(!isTheatrical){const days=visible.map(row=>Date.parse(row.entry.checked_at||"")).filter(Number.isFinite),md=t=>new Date(t).toLocaleDateString("ja-JP",{month:"numeric",day:"numeric"}),source=$("streamingSource");
  if(source){const a=days.length?md(Math.min(...days)):"",b=days.length?md(Math.max(...days)):"";source.textContent=days.length?"配信情報：TMDB／JustWatch（"+(a===b?a:a+"〜"+b)+"確認）":"";}}
 more.hidden=shown[section]>=list.length;more.textContent="さらに表示 ("+shown[section].toLocaleString("ja-JP")+" / "+list.length.toLocaleString("ja-JP")+")";
}
let theatricalGenerated="";
async function load(){
 const note=$("dataNote");
 try{
  // Shared loader: discover.html reads the same files; download/parse each once.
  const loadJson=window.cinelvaSharedJson||(url=>fetch(url).then(r=>r.ok?r.json():null));
  const [av,moviesJson,playing,theatricalJson]=await Promise.all([window.cinelvaAvailability?window.cinelvaAvailability():loadJson("data/availability.json"),...["data/movies.json","data/now_playing.json","data/theatrical.json"].map(loadJson)]);
  if(!av||!moviesJson||!playing||!theatricalJson)throw Error("data");
  // Copy records: the parsed JSON is shared with other scripts and must stay read-only.
  const movies=Array.isArray(moviesJson)?moviesJson:(moviesJson.movies||[]),byId=new Map(movies.map(m=>[String(m.tmdbId||m.tmdb_id||m.id||""),{...m}]));
  const jpRelease=new Map((theatricalJson.movies||[]).filter(item=>item.event==="theatrical"&&/^\d{4}-\d{2}-\d{2}$/.test(item.date||"")).map(item=>[String(item.tmdbId||item.tmdb_id||item.id||""),item.date]));
  theatricalGenerated=playing.generated_at||"";const playingAge=Date.now()-Date.parse(theatricalGenerated);
  theatrical=playing.complete===true&&playing.region==="JP"&&Number.isFinite(playingAge)&&playingAge>=0&&playingAge<=3*86400000?(playing.movies||[]).map(item=>{const id=String(item.tmdbId||item.id||"");const source=byId.get(id)||{};return{id,movie:{...source,...item,id:Number(id),tmdbId:id,title:item.title||source.title||"タイトル未確認",jp_release_date:jpRelease.get(id)||""}}}).filter(row=>/^\d+$/.test(row.id)):[];
  for(const [id,movie] of byId){if(jpRelease.has(id))movie.jp_release_date=jpRelease.get(id);}
  all=Object.entries(av.movies||{}).map(([id,entry])=>({id,entry,movie:withDetails(byId.get(id)||{id:Number(id),tmdbId:id,title:entry.title},entry)})).filter(row=>{const checked=Date.parse(row.entry.checked_at||"");const age=Date.now()-checked;const providers=[...(row.entry.flatrate||row.entry.services||[]),...(row.entry.free||[]),...(row.entry.ads||[]),...(row.entry.rent||[]),...(row.entry.buy||[])];return Number.isFinite(checked)&&age>=0&&age<=7*86400000&&providers.length>0;});
  const services=new Set(all.flatMap(row=>[...(row.entry.flatrate||row.entry.services||[]),...(row.entry.free||[]),...(row.entry.ads||[]),...(row.entry.rent||[]),...(row.entry.buy||[])].map(findTarget).filter(Boolean)));
  $("service").innerHTML='<option value="">すべてのサービス</option>'+TARGETS.map(s=>'<option value="'+s+'">'+s+(services.has(s)?"":"（直近データなし）")+'</option>').join("");
  note.textContent="";
  render("theatrical");render("streaming");
 }catch{
  note.textContent="作品情報を読み込めませんでした。時間をおいて再度お試しください。";
  $("theatricalStatus").textContent="データ取得に失敗しました。";$("streamingStatus").textContent="データ取得に失敗しました。";$("theatricalGrid").innerHTML="";$("streamingGrid").innerHTML="";
 }
}
$("service").addEventListener("change",()=>render("streaming"));
function setView(view){const theater=view==="theatrical";$("theatricalPanel").hidden=!theater;$("streamingPanel").hidden=theater;document.querySelectorAll(".streamingFilters").forEach(el=>el.hidden=theater);[["theatricalTab",theater],["streamingTab",!theater]].forEach(([id,active])=>{const b=$(id);b.setAttribute("aria-selected",String(active));b.setAttribute("aria-pressed",String(active));});}
$("theatricalTab").addEventListener("click",()=>setView("theatrical"));$("streamingTab").addEventListener("click",()=>setView("streaming"));
document.querySelectorAll("[data-kind]").forEach(button=>button.addEventListener("click",()=>{
 kind=button.dataset.kind;document.querySelectorAll("[data-kind]").forEach(b=>b.setAttribute("aria-pressed",String(b===button)));render("streaming");
}));
{const params=new URLSearchParams(location.search);setView(params.get("view")==="streaming"||location.hash==="#streaming"?"streaming":"theatrical");}
$("theatricalMore").addEventListener("click",()=>render("theatrical",false));
// Cards scroll sideways so the page height stays fixed; the next batch loads near the end of the row.
for(const section of ["theatrical","streaming"]){const grid=$(section+"Grid");grid.addEventListener("scroll",()=>{if(!$(section+"More").hidden&&grid.scrollLeft+grid.clientWidth*2>=grid.scrollWidth)render(section,false);},{passive:true});}
$("streamingMore").addEventListener("click",()=>render("streaming",false));
load();
})();
