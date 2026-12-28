import additions from "../../data/best10-manual-additions.json";
import theatrical from "../../data/manual-theatrical.json";
/* TMDB has no Japanese title for some films released in Japan and answers with the original one (얼굴 for 顔 -かお-).
   Use the title we checked by hand until TMDB has one. Same rule as pick_title in scripts/manual_theatrical.py. */
const checked=new Map<number,string>([
  ...((theatrical as any).movies||[]).map((m:any)=>[Number(m.id),m.title_hint] as [number,string]),
  ...((additions as any).films||[]).map((f:any)=>[Number(f.tmdbId),f.title] as [number,string]),
].filter(([id,title])=>id&&title));
export function jaTitle(id:unknown,title:string):string{
  return /[\u3040-\u30ff]/.test(String(title||""))?title:checked.get(Number(id))||title;
}
