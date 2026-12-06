/* Japanese display names for people TMDB lists only in Latin script. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CinelvaPersonNameJa=api;})(typeof window!=='undefined'?window:globalThis,function(){
 'use strict';
 const JAPANESE=/[ぁ-ゖァ-ヺ一-鿿々]/,KATAKANA=/[ァ-ヺ]/,HAN=/[一-鿿々]/;
 const ALLOWED=/^(?:[ぁ-ゖァ-ヺ一-鿿々ー・=＝.\- ]|(?<![A-Za-z])[A-Z](?![A-Za-z]))+$/;
 const clean=v=>String(v||'').normalize('NFKC').replace(/\s+/g,' ').trim();
 const hasJapanese=v=>JAPANESE.test(clean(v));
 // Han-only aliases may be Chinese, so they count only for people born in Japan.
 function japaneseName(person){
  const aliases=(person?.also_known_as||[]).map(clean).filter(a=>ALLOWED.test(a));
  const born=/japan|日本/i.test(person?.place_of_birth||'');
  return (born&&aliases.find(a=>HAN.test(a)))||aliases.find(a=>KATAKANA.test(a))||'';
 }
 // Looks up at most `limit` distinct people; any failure keeps the original name.
 async function localize(people,load,limit=16){
  const ids=[...new Set(people.filter(p=>p?.id&&p.name&&!hasJapanese(p.name)).map(p=>p.id))].slice(0,limit),names=new Map();
  await Promise.all(ids.map(async id=>{try{const name=japaneseName(await load(id));if(name)names.set(id,name);}catch{/* keep the original name */}}));
  for(const p of people)if(p&&names.has(p.id)&&!hasJapanese(p.name))p.name=names.get(p.id);
  return people;
 }
 return {hasJapanese,japaneseName,localize};
});
