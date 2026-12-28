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
 // Simplified Chinese names (张艺兴) and other scripts are not readable in Japanese, though they may contain kanji.
 const FOREIGN=/[\u0370-\u1dff\ua000-\ud7ff张艺兴刘陈杨赵吴孙马罗韩邓冯谢萧吕苏卢贾韦谭邹钟陆钱龙贺顾龚汤乔颜闻们说话这对开关门见车鸟鱼东乐师华从习书买仅众优伤传乡让谁谈铁长阳阴飞风齐决寻诀给济广庆运镖赛爱时间亲战场电贝剑军红绿纪]/;
 const foreign=v=>FOREIGN.test(clean(v))&&!KATAKANA.test(clean(v));
 // Looks up at most `limit` distinct people; any failure keeps the original name.
 async function localize(people,load,limit=16){
  const ids=[...new Set(people.filter(p=>p?.id&&p.name&&(foreign(p.name)||!hasJapanese(p.name))).map(p=>p.id))].slice(0,limit),names=new Map();
  await Promise.all(ids.map(async id=>{try{const name=japaneseName(await load(id));if(name)names.set(id,name);}catch{/* keep the original name */}}));
  for(const p of people)if(p&&names.has(p.id)&&(foreign(p.name)||!hasJapanese(p.name)))p.name=names.get(p.id);
  return people;
 }
 return {hasJapanese,foreign,japaneseName,localize};
});
