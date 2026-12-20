'use strict';
// Derives lighter per-screen copies of large data files. They are generated at
// deploy time from the sources, so they can never lag behind them.
const fs=require('node:fs');
const path=require('node:path');
const workUrl=id=>`https://www.themoviedb.org/movie/${id}`;

function directorFiles(full){
 const core={generated_at:full.generated_at,directors:{}};
 const extras={generated_at:full.generated_at,posters:{},biographies:{}};
 for(const [key,director] of Object.entries(full.directors||{})){
  const {biography_ja,works,...profile}=director;
  if(biography_ja!==undefined)extras.biographies[key]=biography_ja;
  core.directors[key]={...profile,works:(works||[]).map(work=>{
   const {poster,...slim}=work;
   if(poster!==undefined)(extras.posters[key]||(extras.posters[key]={}))[work.id]=poster;
   // Lets the page know which works have artwork still to come.
   if(poster)slim.p=1;
   // The usual TMDB page address is rebuilt by the page from the work id.
   if(slim.source_url===workUrl(slim.id)){delete slim.source_url;slim.u=1;}
   return slim;
  })};
 }
 return {core,extras};
}

// My Cinelva never shows synopses.
const moviesLite=full=>({...full,movies:(full.movies||[]).map(({overview,...movie})=>movie)});

// Discovery and search never show the provider change history (only the calendar detail does),
// and `services` repeats `flatrate` for almost every title.
function availabilityLite(full){
 const movies={};
 for(const [id,entry] of Object.entries(full.movies||{})){
  const {changes,poster_source,poster_checked_at,details_checked_at,services,...slim}=entry;
  // Same moment, fewer bytes: drop the fractional seconds and the title slug (TMDB resolves /movie/<id>/watch).
  if(typeof slim.checked_at==='string')slim.checked_at=slim.checked_at.replace(/\.\d+(?=(Z|[+-]\d\d:?\d\d)$)/,'');
  if(typeof slim.source_url==='string')slim.source_url=slim.source_url.replace(/(\/movie\/\d+)-[^/?#]*(?=\/)/,'$1');
  if(services!==undefined&&JSON.stringify(services)!==JSON.stringify(slim.flatrate))slim.services=services;
  movies[id]=slim;
 }
 return {...full,movies};
}

function writeLiteData(sourceRoot,outputRoot){
 const source=name=>path.join(sourceRoot,'data',name);
 const read=name=>JSON.parse(fs.readFileSync(source(name),'utf8'));
 const write=(name,value)=>fs.writeFileSync(path.join(outputRoot,'data',name),JSON.stringify(value)+'\n');
 // A fixture without a source gets no copy; pages then use the source files.
 if(fs.existsSync(source('directors-mobile.json'))){
  const {core,extras}=directorFiles(read('directors-mobile.json'));
  if(!Object.keys(core.directors).length)throw Error('Director catalog missing or empty');
  write('directors-core.json',core);
  write('directors-extras.json',extras);
 }
 if(fs.existsSync(source('movies.json')))write('movies-lite.json',moviesLite(read('movies.json')));
 if(fs.existsSync(source('availability.json')))write('availability-lite.json',availabilityLite(read('availability.json')));
}
module.exports={directorFiles,moviesLite,availabilityLite,writeLiteData,workUrl};
// Cloudflare Pages build command: add the copies next to the sources it serves.
if(require.main===module){const root=path.resolve(__dirname,'..'),output=path.resolve(process.argv[2]||root);writeLiteData(root,output);}
