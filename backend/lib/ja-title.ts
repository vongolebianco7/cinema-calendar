import additions from "../../data/best10-manual-additions.json";
import theatrical from "../../data/manual-theatrical.json";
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
const english=new Map<string,string>(Object.entries((collected as any).films||{}).filter(([,row]:any)=>row.en&&!row.title).map(([id,row]:any)=>[id+"|"+row.from,row.en] as [string,string]));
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
