'use strict';
// Theme shelves favour films that can be watched now (owner choice 2027-01-02). A film that no streaming, free or rental
// service in Japan lists is left out of them. Worked out at deploy time from the daily availability file, so a film comes
// back by itself when a service adds it.
const fs=require('node:fs');
const path=require('node:path');
const KINDS=['flatrate','services','free','ads','rent','buy'];
// Kept although they are not streamed in Japan: every film of the Ghibli theme, and these by Takeshi Kitano and Juzo Itami.
const KEEP=new Set([
 5910,7500,27233,4291,45284, // HANA-BI, ソナチネ, キッズ・リターン, 菊次郎の夏, アウトレイジ
 42095,11830 // お葬式, タンポポ
]);
const SHORTEST=20,COVERAGE=5000;
const idOf=movie=>Number(movie.tmdbId||movie.id);
function notStreaming(features,catalog,availability){
 const known=availability?.movies||{};
 // A broken or cut-down availability file must not empty the shelves.
 if(Object.keys(known).length<COVERAGE)return [];
 const themes=features?.features||{},ghibli=new Set((themes.ghibli||[]).map(idOf));
 const offered=id=>KINDS.some(kind=>known[id]?.[kind]?.length);
 const off=new Set([...Object.values(themes).flat(),...(catalog?.movies||[])].map(idOf).filter(id=>id&&!KEEP.has(id)&&!ghibli.has(id)&&!offered(id)));
 // A theme never gets shorter than SHORTEST: its best rated films stay.
 for(const films of Object.values(themes)){
  const short=Math.min(SHORTEST,films.length)-films.filter(movie=>!off.has(idOf(movie))).length;
  if(short>0)films.filter(movie=>off.has(idOf(movie))).sort((a,b)=>(b.score||0)-(a.score||0)).slice(0,short).forEach(movie=>off.delete(idOf(movie)));
 }
 return [...off].sort((a,b)=>a-b);
}
function writeThemeStreaming(root,output){
 const read=file=>{try{return JSON.parse(fs.readFileSync(file,'utf8'))}catch{return null}};
 const features=read(path.join(root,'data/discover-features.json')),ids=notStreaming(features,read(path.join(root,'data/discover-catalog.json')),read(path.join(root,'data/availability.json')));
 for(const name of ['discover-features.json','discover-list.json']){
  const file=path.join(output,'data',name),data=read(file);if(data)fs.writeFileSync(file,JSON.stringify({...data,notStreaming:ids})+'\n');
 }
 return ids.length;
}
module.exports={notStreaming,writeThemeStreaming,KEEP,SHORTEST};
