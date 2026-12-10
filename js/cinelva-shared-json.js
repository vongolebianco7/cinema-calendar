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
  const full=()=>cinelvaSharedJson("data/availability.json");
  return cinelvaSharedJson("data/availability-lite.json").then(lite=>lite?.movies?lite:full(),full);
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
 if(typeof module==="object"&&module.exports)module.exports={cinelvaSharedJson,cinelvaAvailability};
 if(root){root.cinelvaSharedJson=cinelvaSharedJson;root.cinelvaAvailability=cinelvaAvailability;}
})(typeof window!=="undefined"?window:null);
