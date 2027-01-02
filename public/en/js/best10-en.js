/* English My Best 10 only. The picked list is shared with the Japanese page: titles, posters, directors and years are
   shown in English here, but the list is always stored the way the Japanese page wrote it. */
(function(root){
  'use strict';
  const NAMES='/en/data/best10-names.json';
  const FIELDS=['title','poster','director','year'];
  const notLatin=/[^\x00-\u024f\u1e00-\u1eff\u2010-\u2030\u2150-\u218f]/;
  const latin=v=>typeof v==='string'&&v.trim()&&!notLatin.test(v)?v.trim():'';
  const idOf=m=>String(m?.tmdbId||m?.tmdb_id||m?.id||'');
  let names={},loading=null;
  function apply(movie){
    const known=names[idOf(movie)]||[],title=known[0]||movie.title_en||latin(movie.original_title||movie.originalTitle);
    if(title)movie.title=title;
    if(known[1])movie.poster='https://image.tmdb.org/t/p/w342'+known[1];
    return movie;
  }
  /* Keeps what the Japanese page needs in `ja`; applying it twice changes nothing. */
  function toEn(movie){
    if(!movie||typeof movie!=='object')return movie;
    const ja=movie.ja&&typeof movie.ja==='object'?movie.ja:Object.fromEntries(FIELDS.filter(k=>movie[k]!==undefined).map(k=>[k,movie[k]]));
    return apply({...movie,ja});
  }
  function toStore(movie){
    if(!movie||!movie.ja||typeof movie.ja!=='object')return movie;
    const {ja,title_en,...rest}=movie,out={...rest};
    for(const key of FIELDS)if(ja[key]!==undefined&&ja[key]!=='')out[key]=ja[key];
    return out;
  }
  const jaTitle=movie=>String(movie?.ja?.title||movie?.title||'');
  /* The name list is fetched only when a search or an existing pick needs it. */
  function ready(){
    if(!loading)loading=root.fetch(NAMES).then(r=>r.ok?r.json():{}).then(d=>{names=d&&typeof d==='object'?d:{}}).catch(()=>{loading=null});
    return loading;
  }
  root.CinelvaBest10En={toEn,toStore,jaTitle,ready};
  if(!root.document)return;
  root.document.addEventListener('DOMContentLoaded',()=>{
    if(typeof picks==='undefined'||!picks.length)return;
    ready().then(()=>{picks.forEach(apply);root.render?.()});
  });
})(typeof window==='undefined'?globalThis:window);
