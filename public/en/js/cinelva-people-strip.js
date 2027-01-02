/* Director and cast faces linked to Cinelva's person page. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CinelvaPeopleStrip=api;})(typeof window!=='undefined'?window:globalThis,function(){
 'use strict';
 const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const validId=v=>/^[1-9]\d*$/.test(String(v??''));
 const photo=path=>typeof path==='string'&&/^\/[a-zA-Z0-9_-]+\.(jpg|png|webp)$/.test(path)?'https://image.tmdb.org/t/p/w185'+path:'';
 const person=value=>typeof value==='string'?{name:value}:value||{};
 function href(value,role){const p=person(value),id=p.id||p.person_id||p.tmdb_id,name=String(p.name||'');return 'search.html?'+new URLSearchParams(validId(id)?{person:String(id),role,search:name}:{search:name,type:'person'});}
 function list(values,role){const seen=new Set(),items=(values||[]).map(person).filter(p=>{const key=String(p.id||p.name||'');if(!p.name||seen.has(key))return false;seen.add(key);return true;});
  if(!items.length)return '';
  return '<div class="peopleStrip">'+items.map(p=>'<a class="infoPerson peopleFace" href="'+E(href(p,role))+'"><span class="peopleFacePhoto">'+(photo(p.profile_path)?'<img src="'+E(photo(p.profile_path))+'" alt="" loading="lazy" decoding="async">':'<span aria-hidden="true">'+E(Array.from(p.name)[0])+'</span>')+'</span><span class="peopleFaceName">'+E(p.name)+'</span></a>').join('')+'</div>'+(items.some(p=>photo(p.profile_path))?'<p class="peopleCredit"><a href="https://www.themoviedb.org/" target="_blank" rel="noopener noreferrer">人物写真：TMDB</a></p>':'');
 }
 // Calendar rows carry names only; ids and photos come from the movie detail.
 function fromMovie(m){const directors=m?.dna?.directors?.length?m.dna.directors:m?.director?[{id:m.director_id,name:m.director}]:[];return {directors,cast:(m?.cast_people?.length?m.cast_people:m?.cast||[]).slice(0,12)};}
 function section(m){const {directors,cast}=fromMovie(m);return (directors.length?'<h4>監督</h4>'+list(directors,'director'):'')+(cast.length?'<h4>出演</h4>'+list(cast,'cast'):'');}
 const details=new Map();
 async function hydrate(host,m,api){const id=m?.tmdbId||m?.tmdb_id||String(m?.tmdb||'').match(/themoviedb\.org\/movie\/(\d+)/)?.[1]||(m?.catalog||m?.source==='tmdb'?m.id:'');if(!host||!validId(id))return;
  try{if(!details.has(String(id)))details.set(String(id),fetch(api+'/api/movie-detail?id='+id,{signal:AbortSignal.timeout(9000)}).then(r=>{if(!r.ok)throw Error('detail unavailable');return r.json();}).catch(error=>{details.delete(String(id));throw error;}));
   const movie=(await details.get(String(id)))?.movie;if(!host.isConnected||!movie)return;const html=section(movie);if(html)host.innerHTML=html;
  }catch{/* The names already on screen stay usable. */}
 }
 return {href,list,section,hydrate,photo};
});
