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
 function cinelvaSharedJson(url){
  const key=String(url);
  if(!cache.has(key)){
   const options={cache:"no-cache"};
   const pending=(root?.cinelvaEarly?.take(key,options)||fetch(key,options)).then(response=>response.ok?response.json():null);
   // Do not keep failures: a later caller may retry.
   pending.catch(()=>cache.delete(key));
   cache.set(key,pending);
  }
  return cache.get(key);
 }
 if(typeof module==="object"&&module.exports)module.exports={cinelvaSharedJson};
 if(root)root.cinelvaSharedJson=cinelvaSharedJson;
})(typeof window!=="undefined"?window:null);
