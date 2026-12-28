import FilmMedium from "../../../../js/cinelva-film-medium.js";
const { isFilmMedium, isDocumentaryOrShort, filmMediumMetadata } = FilmMedium;
import { json, rateLimited, options } from "../../../lib/http";
import { jaPeople, readablePoster, readableTitles, unreadableName, unreadableTitle } from "../../../lib/ja-title";
import PersonNameJa from "../../../../js/cinelva-person-name-ja.js";
// Uncredited cameos and archive footage are not appearances a filmography should list.
const isAppearance=(x:any)=>!/uncredited|archive footage|ノンクレジット/i.test(String(x.character||""))&&!/^\s*(self|himself|herself|themselves)\b|本人/i.test(String(x.character||""));
const JOBS:Record<string,string>={"Screenplay":"脚本","Writer":"脚本","Story":"原案","Novel":"原作","Characters":"キャラクター原案","Producer":"製作","Executive Producer":"製作総指揮","Co-Producer":"共同製作","Director of Photography":"撮影","Cinematography":"撮影","Original Music Composer":"音楽","Music":"音楽","Editor":"編集","Production Design":"美術","Visual Effects Supervisor":"視覚効果監修","Costume Design":"衣装","Second Unit Director":"第二班監督"};
// Lenient Japanese-name matching: ignores separators, dakuten/handakuten,
// long-vowel marks and hiragana/katakana differences, so "ブラットピット" can
// find "ブラッド・ピット" and "ララランド" can find "ラ・ラ・ランド".
const foldKana = (value: unknown): string =>
  String(value ?? "")
    .normalize("NFKC")
    .toLocaleLowerCase()
    .replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60))
    .replace(/[\s\p{P}\p{S}]+/gu, "")
    .normalize("NFD")
    .replace(/[゙゚]/g, "")
    .normalize("NFC")
    .replace(/ー/g, "");

const isKanaOnly = (value: string): boolean => /^[ァ-ヶー]+$/.test(foldKana(value) || "x");

// TMDB tokenises on separators that people usually omit. Try bounded split
// points near the start of the word (at most two splits, at most 10 variants).
function splitVariants(query: string): string[] {
  const s = String(query || "").normalize("NFKC").replace(/[\s・･·]+/g, "");
  if (s.length < 3 || s.length > 14) return [];
  const cuts = [1, 2, 3, 4].filter((i) => i < s.length - 1);
  const out = new Set<string>();
  const cut = (idx: number[]) => { let prev = 0; const parts: string[] = []; for (const i of idx) { parts.push(s.slice(prev, i)); prev = i; } parts.push(s.slice(prev)); return parts.join(" "); };
  for (const a of cuts) out.add(cut([a]));
  for (const a of cuts) for (const b of cuts) if (b > a) out.add(cut([a, b]));
  return [...out].slice(0, 10);
}

export const dynamic="force-dynamic";const B="https://api.themoviedb.org/3";
function auth(u:URL){const t=process.env.TMDB_READ_ACCESS_TOKEN||process.env.TMDB_API_TOKEN,k=process.env.TMDB_API_KEY,h:Record<string,string>={accept:"application/json"};if(t)h.Authorization=`Bearer ${t}`;else if(k)u.searchParams.set("api_key",k);return t||k?h:null}
// The same TMDB request in English, for titles and names our readers could not read otherwise.
async function inEnglish(url:URL){const u=new URL(url);u.searchParams.set("language","en-US");const h=auth(u);if(!h)return {} as any;const r=await fetch(u,{headers:h,next:{revalidate:86400},signal:AbortSignal.timeout(4000)});return r.ok?r.json():{};}
// Person credits carry no runtime. Ask TMDB which of this person's films are 40 minutes or less;
// films with unknown runtime are not returned, so they stay listed.
async function knownShortIds(id:number){const ids=new Set<number>();try{for(let page=1,total=1;page<=Math.min(total,5);page++){const u=new URL(B+"/discover/movie");u.searchParams.set("with_crew",String(id));u.searchParams.set("with_runtime.gte","1");u.searchParams.set("with_runtime.lte","40");u.searchParams.set("page",String(page));const h=auth(u);if(!h)break;const r=await fetch(u,{headers:h,next:{revalidate:86400},signal:AbortSignal.timeout(8000)});if(!r.ok)break;const d=await r.json();total=Number(d.total_pages)||1;for(const x of d.results||[])ids.add(Number(x.id));}}catch{console.warn("short film lookup unavailable")}return ids}
export async function GET(req:Request){const limited=rateLimited(req,90);if(limited)return limited;const params=new URL(req.url).searchParams;
 if(params.get("profile")==="1"){
  const id=Number(params.get("id"));if(!Number.isSafeInteger(id)||id<1)return json({error:"invalid person id"},{status:400});
  const u=new URL(B+`/person/${id}`);u.searchParams.set("language","ja-JP");u.searchParams.set("append_to_response","movie_credits");const h=auth(u);if(!h)return json({error:"TMDB not configured"},{status:503});
  try{const r=await fetch(u,{headers:h,next:{revalidate:86400},signal:AbortSignal.timeout(8000)});if(!r.ok)return json({error:"person unavailable"},{status:r.status});const d=await r.json();if(Number(d.id)!==id||!d.movie_credits||!Array.isArray(d.movie_credits.cast)||!Array.isArray(d.movie_credits.crew))return json({error:"credits unavailable"},{status:502});
   const shorts=await knownShortIds(id);
   const films=(rows:any[],director=false)=>{const seen=new Set<number>();return rows.filter(x=>{const mid=Number(x.id);if(!isFilmMedium(x)||!Number.isSafeInteger(mid)||mid<1||x.adult||director&&(x.job!=="Director"||isDocumentaryOrShort(x)||shorts.has(mid))||seen.has(mid))return false;seen.add(mid);return true;}).map(x=>({...filmMediumMetadata(x),id:x.id,title:x.title||x.original_title,original_title:x.original_title,original_language:x.original_language,release_date:x.release_date||"",poster_path:readablePoster(x.poster_path),job:director?"Director":null,character:x.character||null,score:x.vote_average||0}));};
   const staffRows=d.movie_credits.crew.filter((x:any)=>x.job!=="Director"&&x.job!=="Thanks"&&!isDocumentaryOrShort(x)&&!shorts.has(Number(x.id)));
   const jobs=new Map<number,Set<string>>();for(const x of staffRows){const set=jobs.get(Number(x.id))||new Set<string>();set.add(JOBS[x.job]||String(x.job||""));jobs.set(Number(x.id),set);}
   const staff=films(staffRows).map(x=>({...x,jobs:[...(jobs.get(Number(x.id))||[])].filter(Boolean)}));
   const director=films(d.movie_credits.crew,true),cast=films(d.movie_credits.cast.filter((x:any)=>isAppearance(x)&&!isDocumentaryOrShort(x)&&!shorts.has(Number(x.id))));
   let twin:Promise<any>|null=null;const english=()=>twin??=inEnglish(u);
   const titles=async()=>{const c=(await english())?.movie_credits||{};return [...(c.crew||[]),...(c.cast||[])];};
   await Promise.all([director,cast,staff].map(rows=>readableTitles(rows as any[],titles)));
   let name=jaPeople(d.name);if(unreadableName(name)||PersonNameJa.foreign(name)){name=PersonNameJa.japaneseName(d)||await english().then((e:any)=>e?.name&&!unreadableName(e.name)&&!PersonNameJa.foreign(e.name)?e.name:name,()=>name);}
   return json({person:{id:d.id,name,profile_path:d.profile_path||null,birthday:d.birthday||null,place_of_birth:d.place_of_birth||null,biography_ja:d.biography||"",source_url:`https://www.themoviedb.org/person/${id}`},credits:{director,cast,staff},coverage:{source:"tmdb_movie_credits",truncated:false}});
  }catch{return json({error:"person unavailable"},{status:502})}
 }
 if(params.get("role")==="director"){
  const id=Number(params.get("id"));if(!Number.isSafeInteger(id)||id<1)return json({error:"invalid person id"},{status:400});
  const u=new URL(B+`/person/${id}/movie_credits`);u.searchParams.set("language","ja-JP");const h=auth(u);if(!h)return json({error:"TMDB not configured"},{status:503});
  try{const r=await fetch(u,{headers:h,next:{revalidate:86400},signal:AbortSignal.timeout(8000)});if(!r.ok)throw 0;const d=await r.json(),shorts=await knownShortIds(id);const ids=[...new Set((d.crew||[]).filter((x:any)=>x.job==="Director"&&isFilmMedium(x)&&!isDocumentaryOrShort(x)&&!shorts.has(Number(x.id))).map((x:any)=>Number(x.id)).filter((x:number)=>Number.isSafeInteger(x)&&x>0))];return json({ids})}catch{return json({error:"director credits unavailable"},{status:502})}
 }
 const q=(params.get("q")||"").normalize("NFKC").trim().slice(0,100);if(q.length<2)return json({people:[]});
 const normalize=(value:string)=>String(value||"").normalize("NFKC").toLocaleLowerCase().replace(/[\s\p{P}\p{S}]+/gu,"");
 const search=async(query:string)=>{const u=new URL(B+"/search/person");u.searchParams.set("query",query);u.searchParams.set("language","ja-JP");u.searchParams.set("include_adult","false");const h=auth(u);if(!h)return [];const r=await fetch(u,{headers:h,next:{revalidate:3600},signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error("person search unavailable");return (await r.json()).results||[];};
 try{let rows=await search(q);const key=normalize(q);
  // TMDB requires Japanese name separators. A bounded prefix lookup recovers
  // omitted separators while full normalized-name matching excludes other people.
  if(!rows.length&&key.length>2&&/^[ァ-ヶー]+$/.test(key)){rows=(await search(key.slice(0,2))).filter((x:any)=>normalize(x.name).includes(key)||normalize(x.original_name).includes(key));}
  // Spelling variants such as ブラットピット for ブラッド・ピット: look up bounded prefixes and match leniently.
  if(!rows.length&&isKanaOnly(q)&&foldKana(q).length>2){const fk=foldKana(q);for(const n of [3,2]){const found=(await search(key.slice(0,n))).filter((x:any)=>foldKana(x.name).includes(fk)||foldKana(x.original_name).includes(fk));if(found.length){rows=found;break}}}
  rows=rows.slice(0,8);const works=rows.flatMap((x:any)=>(x.known_for||[]).filter(isFilmMedium));
  for(const x of rows)x.name=jaPeople(x.name);
  const unknown=(x:any)=>unreadableName(x.name)||PersonNameJa.foreign(x.name);
  let twin:Promise<any[]>|null=null;const english=()=>twin??=(async()=>{const u=new URL(B+"/search/person");u.searchParams.set("query",q);u.searchParams.set("include_adult","false");return (await inEnglish(u))?.results||[];})();
  await readableTitles(works,async()=>(await english()).flatMap((x:any)=>x.known_for||[]));
  if(rows.some(unknown)){try{const names=new Map((await english()).map((x:any)=>[x.id,x.name]));for(const x of rows)if(unknown(x)){const name=names.get(x.id);if(name&&!unknown({name}))x.name=name;}}catch{/* keep the original names */}}
  return json({people:rows.map((x:any)=>({id:x.id,name:x.name,department:x.known_for_department,profile_path:x.profile_path||null,known_for:(x.known_for||[]).filter(isFilmMedium).map((m:any)=>m.title||m.name).filter(Boolean).slice(0,3)}))});
 }catch{return json({people:[]},{status:502})}}
export async function OPTIONS(request:Request){return options(request)}
