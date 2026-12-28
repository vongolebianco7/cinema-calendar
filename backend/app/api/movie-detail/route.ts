import FilmMedium from "../../../../js/cinelva-film-medium.js";
const { isFilmMedium, filmMediumMetadata } = FilmMedium;
import PersonNameJa from "../../../../js/cinelva-person-name-ja.js";
import { json, rateLimited, options } from "../../../lib/http";
import { pickPoster } from "../../../lib/poster-pick";
import { jaPeople, jaTitle, readablePoster, readableTitles, releaseTitle, unreadableName, unreadableTitle } from "../../../lib/ja-title";
import featureIndex from "../../../../data/director-feature-index.json";
export const dynamic="force-dynamic";
const BASE="https://api.themoviedb.org/3";
/* Works shown under an approved title and poster instead of TMDB's default ones (see keep_poster in data/best10-manual-additions.json).
   Their trailer and related works are left out: TMDB ties them to the adult edition. */
const WORK_OVERRIDES:Record<number,{title:string,poster_path:string,release_date:string,runtime:number}>={
 1572053:{title:"誘惑エンジェル危機一発",poster_path:"/bqVHNm2yX9TuUIhBMCyvVILJ95T.jpg",release_date:"2025-11-30",runtime:70},
};
function auth(url:URL){const token=process.env.TMDB_READ_ACCESS_TOKEN||process.env.TMDB_API_TOKEN,key=process.env.TMDB_API_KEY;const headers:Record<string,string>={accept:"application/json"};if(token)headers.Authorization=`Bearer ${token}`;else if(key)url.searchParams.set("api_key",key);return token||key?headers:null}
async function loadDetail(request:Request){const limited=rateLimited(request,60);if(limited)return limited;
 const params=new URL(request.url).searchParams;
 const id=Number(params.get("id"));if(!Number.isSafeInteger(id)||id<1)return json({error:"invalid id"},{status:400});
 try{
  const url=new URL(BASE+`/movie/${id}`);url.searchParams.set("language","ja-JP");
  const posterOnly=params.get("view")==="poster",postersView=params.get("view")==="posters",part=params.get("part")||"",needExtras=part!=="core";
  if(postersView){url.searchParams.set("append_to_response","images");url.searchParams.set("include_image_language","ja,en,null")}
  else if(!posterOnly)url.searchParams.set("append_to_response","credits,videos,watch/providers,release_dates");
  const headers=auth(url);if(!headers)return json({error:"TMDB not configured"},{status:503});
  const r=await fetch(url,{headers,next:{revalidate:86400}});if(!r.ok)return json({error:"movie not found"},{status:r.status});
  const m:any=await r.json();
  m.title=jaTitle(id,m.title);m.poster_path=readablePoster(m.poster_path);
  /* Extra TMDB lookups for titles and names in another script; made only when something is unreadable. */
  const extra=async(path:string,params:Record<string,string>)=>{const eu=new URL(BASE+path);for(const [k,v] of Object.entries(params))eu.searchParams.set(k,v);const eh=auth(eu);if(!eh)return {};const er=await fetch(eu,{headers:eh,next:{revalidate:86400},signal:AbortSignal.timeout(3000)});return er.ok?er.json():{};};
  if(unreadableTitle(m)){try{const title=releaseTitle(await extra(`/movie/${id}`,{append_to_response:"alternative_titles,translations"}));if(title)m.title=title;}catch{/* keep the original title */}}
  const override=WORK_OVERRIDES[id];
  if(override){Object.assign(m,override,{original_title:override.title,backdrop_path:null,videos:{results:[]}});if(postersView)m.images={posters:[{iso_639_1:"ja",file_path:override.poster_path}]}}
  /* Language variants of the poster (Japanese / English release art): the most voted one per language. posterRule marks this rule so clients can ignore answers cached under the old one. */
  if(postersView){const ps:any[]=m.images?.posters||[];
   return json({movie:{id:m.id,tmdbId:m.id,original_language:m.original_language||null,posterRule:2,posters:{ja:pickPoster(ps,"ja"),en:pickPoster(ps,"en")}}})}
  if(posterOnly)return json({movie:{
   id:m.id,tmdbId:m.id,title:m.title,original_title:m.original_title,
   release_date:m.release_date,year:(m.release_date||"").slice(0,4),runtime:m.runtime||null,score:m.vote_average,votes:m.vote_count,
   poster:m.poster_path?`https://image.tmdb.org/t/p/w500${m.poster_path}`:null,
  }});
  const jp=m["watch/providers"]?.results?.JP||{},crew=m.credits?.crew||[],cast=(m.credits?.cast||[]).filter((x:any)=>!/uncredited|archive footage|ノンクレジット/i.test(String(x.character||"")));
  const illegible=(x:any)=>x?.name&&(unreadableName(x.name)||PersonNameJa.foreign(x.name));
  for(const x of [...crew,...cast])if(x?.name)x.name=jaPeople(x.name);
  let englishNames:Promise<Map<number,string>>|null=null;
  const englishName=()=>englishNames??=extra(`/movie/${id}/credits`,{language:"en-US"}).then((c:any)=>new Map<number,string>([...(c.crew||[]),...(c.cast||[])].map((x:any)=>[Number(x.id),String(x.name||"")] as [number,string])),()=>new Map<number,string>());
  const legible=async(rows:any[])=>{if(!rows.some(illegible))return;const names=await englishName();for(const x of rows)if(illegible(x)){const name=names.get(Number(x.id));if(name&&!illegible({name}))x.name=name;}};
  await legible(crew.filter((x:any)=>x.job==="Director").slice(0,6));
  const directorObj=crew.find((x:any)=>x.job==="Director"),director=directorObj?.name||"",directorOriginalName=directorObj?.original_name||director,directorIsJapanese=(m.production_countries||[]).some((c:any)=>c.iso_3166_1==="JP");
  const pick=(jobs:string[])=>crew.filter((x:any)=>jobs.includes(x.job)).slice(0,6).map((x:any)=>({id:x.id,name:x.name,job:x.job,profile_path:x.profile_path||null}));
  const dna={directors:pick(["Director"]),producers:pick(["Producer","Executive Producer"]),writers:pick(["Screenplay","Writer","Story"]),cinematography:pick(["Director of Photography","Cinematography"]),music:pick(["Original Music Composer","Music"]),editing:pick(["Editor"]),production:(m.production_companies||[]).slice(0,6).map((x:any)=>({id:x.id,name:x.name})),genres:(m.genres||[]).map((x:any)=>({id:x.id,name:x.name}))};
  const castPeople=cast.slice(0,12).map((x:any)=>({id:x.id,name:x.name,character:x.character,profile_path:x.profile_path||null}));
  // The three TMDB lookups below do not depend on each other, so they run together and are awaited before the response is built.
  const localized=!needExtras?Promise.resolve():PersonNameJa.localize([...dna.producers,...dna.writers,...dna.cinematography,...dna.music,...dna.editing,...castPeople],async(personId:number)=>{const pu=new URL(BASE+`/person/${personId}`);pu.searchParams.set("language","ja-JP");const ph=auth(pu);if(!ph)return null;const pr=await fetch(pu,{headers:ph,next:{revalidate:86400},signal:AbortSignal.timeout(3000)});return pr.ok?pr.json():null;}).then(()=>legible([...dna.producers,...dna.writers,...dna.cinematography,...dna.music,...dna.editing,...castPeople]));
  let directorWorks:any[]=[];
  const indexed=(featureIndex.directors as Record<string,{ids?:number[]}>)[String(directorObj?.id)];
  const verifiedFeatureIds=new Set(indexed?.ids||[]);
  // TMDB person credits generally omit runtime; do not treat unknown-length shorts as features.
  const verifiedFeature=(work:any)=>verifiedFeatureIds.has(Number(work.id))||Number(work.runtime)>=40;
  const directorTask=(async()=>{if(needExtras&&!override&&directorObj?.id){try{const cu=new URL(BASE+`/person/${directorObj.id}/movie_credits`);cu.searchParams.set("language","ja-JP");const ch=auth(cu);if(ch){const cr=await fetch(cu,{headers:ch,next:{revalidate:86400}});if(cr.ok){const cd:any=await cr.json();directorWorks=(cd.crew||[]).filter((x:any)=>x.job==="Director"&&x.id!==m.id&&isFilmMedium(x)&&verifiedFeature(x)).filter((x:any,i:number,a:any[])=>a.findIndex((y:any)=>y.id===x.id)===i).sort((a:any,b:any)=>(b.release_date||"").localeCompare(a.release_date||"")).slice(0,16).map((x:any)=>({...filmMediumMetadata(x),id:x.id,tmdbId:x.id,title:x.title||x.original_title,original_title:x.original_title,original_language:x.original_language,release_date:x.release_date||"",release_date_source:"tmdb_primary",year:(x.release_date||"").slice(0,4),poster:x.poster_path?`https://image.tmdb.org/t/p/w342${readablePoster(x.poster_path)}`:null,score:x.vote_average,source:"tmdb",catalog:true}))}}}catch(e){console.warn("director credits unavailable")}}})();
  let related:any[]=[];const relatedTask=(async()=>{if(!needExtras||override)return;try{const ru=new URL(BASE+`/movie/${id}/recommendations`);ru.searchParams.set("language","ja-JP");const rh=auth(ru);if(rh){const rr=await fetch(ru,{headers:rh,next:{revalidate:86400}});if(rr.ok){const rd:any=await rr.json();related=(rd.results||[]).slice(0,12).map((x:any)=>({id:x.id,tmdbId:x.id,title:x.title||x.original_title,original_title:x.original_title,original_language:x.original_language,overview:x.overview||"",release_date:x.release_date||"",release_date_source:"tmdb_primary",year:(x.release_date||"").slice(0,4),poster:x.poster_path?`https://image.tmdb.org/t/p/w342${readablePoster(x.poster_path)}`:null,score:x.vote_average,genre_ids:Array.isArray(x.genre_ids)?x.genre_ids:[]}))}}}catch(e){console.warn("recommendations unavailable")}})();
  await Promise.all([localized,directorTask,relatedTask]);
  await Promise.all([readableTitles(directorWorks,async()=>((await extra(`/person/${directorObj?.id}/movie_credits`,{language:"en-US"})) as any).crew||[]),readableTitles(related,async()=>((await extra(`/movie/${id}/recommendations`,{language:"en-US"})) as any).results||[])]);
  const vids=(m.videos?.results||[]).filter((x:any)=>x.site==="YouTube"),trailer=vids.find((x:any)=>x.type==="Trailer"&&x.official)||vids.find((x:any)=>x.type==="Trailer")||vids[0];
  const providers=(xs:any[]=[])=>[...new Set(xs.map((x:any)=>x.provider_name).filter(Boolean))];
  const movieOut:any={...filmMediumMetadata(m),id:m.id,tmdbId:m.id,title:m.title,original_title:m.original_title,overview:m.overview,date:m.release_date,release_date:m.release_date||"",release_date_source:"tmdb_primary",year:(m.release_date||"").slice(0,4),runtime:m.runtime||null,genres:(m.genres||[]).map((x:any)=>x.name),countries:(m.production_countries||[]).map((x:any)=>x.name),director,director_original_name:directorOriginalName,director_is_japanese:directorIsJapanese,director_id:directorObj?.id||null,director_works:directorWorks,dna,cast_people:castPeople,cast:castPeople.map((x:any)=>x.name),related,score:m.vote_average,votes:m.vote_count,poster:m.poster_path?`https://image.tmdb.org/t/p/w500${m.poster_path}`:null,backdrop:m.backdrop_path?`https://image.tmdb.org/t/p/w780${m.backdrop_path}`:null,tmdb:`https://www.themoviedb.org/movie/${m.id}`,trailer_url:trailer?`https://www.youtube.com/watch?v=${trailer.key}`:null,event:"catalog",source:"tmdb",catalog:true,availability:{logos:Object.fromEntries([...(jp.flatrate||[]),...(jp.ads||[]),...(jp.free||[]),...(jp.rent||[]),...(jp.buy||[])].filter((x:any)=>x.provider_name&&typeof x.logo_path==="string"&&/^\/[a-zA-Z0-9_-]+\.(png|jpg|webp)$/.test(x.logo_path)).map((x:any)=>[x.provider_name,x.logo_path])),ads:providers(jp.ads),free:providers(jp.free),flatrate:providers(jp.flatrate),rent:providers(jp.rent),buy:providers(jp.buy),source_url:jp.link||null}};
  /* part=core: everything the top of the page needs after one TMDB request (the people, director works and related lists are still empty and marked extras_pending). part=extras: only those lists, with names made Japanese. No part: everything, as before. */
  if(part==="extras")return json({movie:{id:m.id,tmdbId:m.id,dna,cast_people:castPeople,cast:castPeople.map((x:any)=>x.name),director_works:directorWorks,related}});
  if(part==="core")movieOut.extras_pending=true;
  return json({movie:movieOut});
 }catch(e){console.warn("TMDB detail unavailable");return json({error:"detail unavailable"},{status:502})}
}
/* Every look at a work used to go to TMDB again (about one to two seconds, and it swings). The Worker now keeps each finished answer in Cloudflare's free edge cache for five minutes (the freshness this API already declared) and serves repeats from there. Only successful answers are kept, and the cache is skipped where it does not exist (local tests). */
const EDGE_SECONDS=300;
export async function GET(request:Request){
 const edge=(globalThis as any).caches?.default,q=new URL(request.url).searchParams,id=q.get("id")||"",view=q.get("view")||"",part=q.get("part")||"";
 if(!edge||!/^\d{1,9}$/.test(id)||!/^[a-z]{0,12}$/.test(view)||!/^(core|extras)?$/.test(part))return loadDetail(request);
 const key=new Request(`https://edge-cache.cinelva.invalid/movie-detail/${id}/${view}/${part}`);
 try{const hit=await edge.match(key);if(hit){const h=new Headers(hit.headers);h.set("Cache-Control","public, max-age=300, s-maxage=300, stale-while-revalidate=600");h.set("X-Cinelva-Edge","hit");return new Response(hit.body,{status:200,headers:h})}}catch{}
 const res=await loadDetail(request);
 if(res.status===200){try{const h=new Headers(res.headers);h.set("Cache-Control",`public, max-age=${EDGE_SECONDS}`);await edge.put(key,new Response(res.clone().body,{status:200,headers:h}))}catch{}}
 return res;
}
export async function OPTIONS(request:Request){return options(request)}


// deploy-v0.5.2
