/* Shared same-origin JSON loader.
 * Several scripts on one page need the same large data files (for example
 * availability.json and movies.json on discover.html). Without sharing, each
 * script downloads and parses its own copy. This keeps one in-flight promise
 * per URL so a page downloads and parses each file once.
 * Resolves to the parsed JSON, or null when the response is not OK.
 * Callers must treat the returned object as read-only.
 */
(function(root){
 const cache=new Map();
 // Pages that never read the change history ask for this: the deploy-time lighter copy,
 // or the source file where no copy was built (local serving, fixtures).
 function cinelvaAvailability(){
  const full=()=>cinelvaSharedJson("/data/availability.json");
  return cinelvaSharedJson("/data/availability-lite.json").then(lite=>lite?.movies?lite:full(),full);
 }
 // Which service has a title, for every title, without names or artwork (scripts/build-lite-data.cjs).
 const KINDS=["flatrate","free","ads","rent","buy","services"],POSTER="https://image.tmdb.org/t/p/w500/";
 function decodeTags(file){
  const movies={};
  for(const [id,row] of Object.entries(file.movies)){
   const entry={flatrate:[],free:[],ads:[],rent:[],buy:[],source_url:"https://www.themoviedb.org/movie/"+id+"/watch?locale=JP"};
   if(row[0]>=0)entry.checked_at=file.times[row[0]]+":00:00Z";
   KINDS.forEach((kind,i)=>{if(row[i+1])entry[kind]=row[i+1].map(n=>file.names[n])});
   movies[id]=entry;
  }
  return {generated_at:file.generated_at,movies,partial:true};
 }
 let tags=null;
 function cinelvaAvailabilityTags(){
  if(!tags){
   tags=cinelvaSharedJson("/data/availability-tags.json").then(file=>file?.names&&file.movies?decodeTags(file):cinelvaAvailability(),cinelvaAvailability);
   tags.then(value=>{if(value==null)tags=null},()=>{tags=null});
  }
  return tags;
 }
 // part is "head" (enough for the first cards of any filter) or "rest".
 function cinelvaAvailabilityCards(part){
  return cinelvaSharedJson("/data/availability-cards-"+part+".json").then(file=>{
   if(!file?.movies)throw Error("availability cards missing");
   const cards={};
   for(const [id,[title,poster,year,runtime,jp_release_date,votes,score]] of Object.entries(file.movies))
    cards[id]={title,poster:poster?(/^https?:/.test(poster)?poster:POSTER+poster):null,...(year&&{year}),...(runtime&&{runtime}),...(jp_release_date&&{jp_release_date}),...(votes&&{votes}),...(score&&{score})};
   return cards;
  });
 }
 // Lists read these copies without synopses (scripts/build-lite-data.cjs), or the sources where none were built.
 const listOr=(list,source)=>cinelvaSharedJson("data/"+list).then(d=>d?.movies?d:cinelvaSharedJson("data/"+source),()=>cinelvaSharedJson("data/"+source));
 const cinelvaMovies=()=>listOr("movies-list.json","movies.json");
 const cinelvaCatalog=()=>listOr("discover-list.json","discover-catalog.json");
 // theatrical.json holds exactly the theatrical rows of movies.json, so the list already has them.
 let theatrical=null;
 function cinelvaTheatrical(){
  return theatrical||(theatrical=cinelvaSharedJson("/data/movies-list.json").catch(()=>null).then(d=>d?.movies?{...d,movies:d.movies.filter(m=>m.event==="theatrical")}:cinelvaSharedJson("/data/theatrical.json")).catch(error=>{theatrical=null;throw error}));
 }
 function cinelvaSharedJson(url){
  const key=String(url);
  if(!cache.has(key)){
   const options={cache:"no-cache"};
   const pending=(root?.cinelvaEarly?.take(key,options)||fetch(key,options)).then(response=>response.ok?response.json():null);
   // Do not keep failures: a later caller may retry.
   pending.then(value=>{if(value==null&&cache.get(key)===pending)cache.delete(key)},()=>cache.delete(key));
   cache.set(key,pending);
  }
  return cache.get(key);
 }
 if(typeof module==="object"&&module.exports)module.exports={cinelvaSharedJson,cinelvaMovies,cinelvaCatalog,cinelvaTheatrical,cinelvaAvailability,cinelvaAvailabilityTags,cinelvaAvailabilityCards,decodeTags};
 if(root){root.cinelvaSharedJson=cinelvaSharedJson;root.cinelvaMovies=cinelvaMovies;root.cinelvaCatalog=cinelvaCatalog;root.cinelvaTheatrical=cinelvaTheatrical;root.cinelvaAvailability=cinelvaAvailability;root.cinelvaAvailabilityTags=cinelvaAvailabilityTags;root.cinelvaAvailabilityCards=cinelvaAvailabilityCards;}
})(typeof window!=="undefined"?window:null);
