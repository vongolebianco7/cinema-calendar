import additions from "../../data/best10-manual-additions.json";
import theatrical from "../../data/manual-theatrical.json";
import literal from "../../data/title-literal.json";
import personNames from "../../data/person-names.json";
import posters from "../../data/poster-ja.json";
import collected from "../../data/ja-titles.json";
import swaps from "../../data/poster-swaps.json";
/* TMDB has no Japanese title for some films released in Japan and answers with the original one (얼굴 for 顔 -かお-).
   Use the title we checked by hand, or the one collected in data/ja-titles.json (English when there is no Japanese one), until TMDB has one. Same rule as pick_title in scripts/manual_theatrical.py. */
const checked=new Map<number,string>([
  ...Object.entries((collected as any).films||{}).map(([id,row]:any)=>[Number(id),row.title] as [number,string]),
  ...((theatrical as any).movies||[]).map((m:any)=>[Number(m.id),m.title_hint] as [number,string]),
  ...((additions as any).films||[]).map((f:any)=>[Number(f.tmdbId),f.title] as [number,string]),
].filter(([id,title])=>id&&title));
// No Japanese title anywhere: the English one, only in place of the exact title it was collected for.
const english=new Map<string,string>([...Object.entries((literal as any).films||{}).map(([id,row]:any)=>[id+"|"+row.from,row.title] as [string,string]),...Object.entries((collected as any).films||{}).filter(([,row]:any)=>row.en&&!row.title).map(([id,row]:any)=>[id+"|"+row.from,row.en] as [string,string])]);
export function jaTitle(id:unknown,title:string):string{
  return /[\u3040-\u30ff]/.test(String(title||""))?title:checked.get(Number(id))||english.get(Number(id)+"|"+title)||title;
}
/* While TMDB has no Japanese poster, a listed stand-in replaces the default one in another script. */
const standIns=new Map<string,string>([
  ...Object.values((swaps as any).films||{}).flatMap((row:any)=>Object.entries(row)),
  ...Object.entries((posters as any).interim||{}),
] as [string,string][]);
export function readablePoster(path:string|null|undefined):string|null{
  return (path&&standIns.get(path))||path||null;
}
/* A title or name in Korean, Cyrillic, Thai ... or simplified Chinese, with no kana in it. */
const OTHER_SCRIPT=/[\u0370-\u1dff\ua000-\ud7ff]/,KANA=/[\u3040-\u30ff]/;
export function unreadableTitle(m:any):boolean{
  const title=String(m?.title||"");
  if(!title||KANA.test(title))return false;
  return OTHER_SCRIPT.test(title)&&!/[\u4e00-\u9fff]/.test(title)||["zh","cn"].includes(m.original_language)&&title===m.original_title&&/[\u4e00-\u9fff]/.test(title);
}
export const unreadableName=(name:unknown):boolean=>OTHER_SCRIPT.test(String(name||""));
const people=(personNames as any).names||{};
/* "김태용" or "김태용, 박훈정" -> the names we hold for them. */
export function jaPeople(names:unknown):string{
  return String(names||"").split(/([,、]\s*)/).map(name=>people[name]||name).join("");
}
/* Gives every film of a TMDB list a title Japanese readers can read: ours first, then the English one, which costs one more
   request for the same list and only when it is needed. A failure leaves the original titles. */
export async function readableTitles<T extends {id:number,title?:string}>(rows:T[],load:()=>Promise<any[]>):Promise<T[]>{
  for(const m of rows)if(m)m.title=jaTitle(m.id,String(m.title||(m as any).original_title||""));
  if(!rows.some(unreadableTitle))return rows;
  try{
    const twin=new Map((await load()).map((m:any)=>[Number(m.id),String(m.title||"")]));
    for(const m of rows)if(unreadableTitle(m)){const title=twin.get(Number(m.id));if(title&&!unreadableTitle({...m,title}))m.title=title;}
  }catch{/* keep the original titles */}
  return rows;
}
/* One film's own title from its TMDB record: the Japanese release title, else the English one, else "". */
export function releaseTitle(detail:any):string{
  const usable=(title:unknown)=>{const t=String(title||"").trim();return t&&!unreadableTitle({title:t,original_language:detail?.original_language,original_title:detail?.original_title})?t:"";};
  const jp=(detail?.alternative_titles?.titles||[]).filter((x:any)=>x.iso_3166_1==="JP"&&/[\u3040-\u30ff\u4e00-\u9fff]/.test(x.title||"")&&usable(x.title));
  const plain=jp.find((x:any)=>!x.type)||jp[0];
  if(plain)return usable(plain.title);
  return usable((detail?.translations?.translations||[]).find((x:any)=>x.iso_639_1==="en")?.data?.title);
}
