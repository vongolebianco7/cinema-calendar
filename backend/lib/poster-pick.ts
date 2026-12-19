/* Pick the best poster of one language from TMDB's image list.
   TMDB's vote_average alone is unreliable (one 10-point vote beats a widely used poster),
   so the number of votes comes first, then the average, then the larger image. */
export function pickPoster(posters:any[],lang:string):string|null{
  const list=(Array.isArray(posters)?posters:[]).filter((x:any)=>x&&x.iso_639_1===lang&&x.file_path);
  list.sort((a:any,b:any)=>(b.vote_count||0)-(a.vote_count||0)||(b.vote_average||0)-(a.vote_average||0)||(b.width||0)-(a.width||0));
  return list[0]?.file_path||null;
}
