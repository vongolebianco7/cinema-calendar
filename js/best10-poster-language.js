/* My Best 10: with "原題" title display on, use the English release poster when TMDB has one.
   Asks the catalog API once per film (view=posters) and remembers the answer on this device for a week.
   Falls back silently to the poster already shown if the API or an English poster is unavailable. */
(()=>{
  const API='https://cinelva-api.vongole-bianco-7.workers.dev/api/movie-detail?view=posters&id=';
  const KEY='cinelva-poster-en2:',TTL=7*24*3600*1000,cache=new Map(),pending=new Set();
  const okPath=p=>typeof p==='string'&&/^\/[\w.-]+\.(?:jpg|jpeg|png|webp)$/i.test(p);
  const idOf=m=>{const v=Number(m?.tmdbId||m?.tmdb_id||m?.id);return Number.isSafeInteger(v)&&v>0?v:0};
  function stored(id){try{const o=JSON.parse(localStorage.getItem(KEY+id)||'null');if(o&&Date.now()-o.t<TTL)return o.p||''}catch{}return null}
  function save(id,p){try{localStorage.setItem(KEY+id,JSON.stringify({p:p||'',t:Date.now()}))}catch{}}
  function load(id){
    if(pending.has(id))return;pending.add(id);
    const run=fetchOne(id);if(window.b10Hold)window.b10Hold(run);return run;
  }
  async function fetchOne(id){
    try{
      const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),6000);
      const r=await fetch(API+id,{signal:ctl.signal});clearTimeout(timer);
      if(!r.ok)throw new Error('http');
      const d=await r.json(),posters=d?.movie?.posters;
      if(!posters||typeof posters!=='object'){cache.set(id,'');return}/* API without the posters view yet: do not remember a miss */
      const en=posters.en,p=okPath(en)?en:'';
      cache.set(id,p);
      if(d.movie.posterRule>=2)save(id,p);/* answers from the older "best average" rule are used for this visit only */
      const movies=typeof artworkMovies!=='undefined'?artworkMovies:[];
      if((document.getElementById('artworkPosterLang')?.value||'')==='english'||movies.some(m=>m&&m.posterLang==='en'))window.drawArtwork?.(movies);
    }catch{cache.set(id,'')}/* offline or no API: keep the current poster, retry on the next visit */
    finally{pending.delete(id)}
  }
  window.CinelvaPosterLang={
    /* True once the answer for a film is known (even when it is "no English poster"). */
    known(movie){const id=idOf(movie);return !!id&&(cache.has(id)||stored(id)!==null)},
    /* English poster path for a film, or '' while unknown / unavailable. */
    get(movie){
      const id=idOf(movie);if(!id)return '';
      if(cache.has(id))return cache.get(id);
      const s=stored(id);if(s!==null){cache.set(id,s);return s}
      load(id);return '';
    }
  };
})();
