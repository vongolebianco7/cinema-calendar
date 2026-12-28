const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const medium=require('../js/cinelva-film-medium.js');
const film=JSON.parse(fs.readFileSync('data/best10-manual-additions.json','utf8')).films.find(f=>f.keep_poster);
const path=film.poster.replace(/^.*\//,'/');
function route(seen){
 const code=require('node:module').stripTypeScriptTypes(fs.readFileSync('backend/app/api/movie-detail/route.ts','utf8'),{mode:'transform'}).replace(/^import .*;\n/gm,'').replaceAll('export ','');
 const pickPoster=(ps,lang)=>ps.find(p=>p.iso_639_1===lang)?.file_path||null;
 const upstream={id:Number(film.tmdbId),title:'TMDB title',original_title:'TMDB title',poster_path:'/default.jpg',backdrop_path:'/back.jpg',release_date:'2025-10-31',images:{posters:[{iso_639_1:'ja',file_path:'/default.jpg'},{iso_639_1:'en',file_path:'/en.jpg'}]},videos:{results:[{site:'YouTube',type:'Trailer',key:'x'}]},credits:{crew:[{id:7,name:'山本淳一',job:'Director'}],cast:[]},genres:[]};
 const fetch=async u=>{seen.push(String(u));return {ok:true,json:async()=>String(u).includes('/recommendations')?{results:[{id:8,title:'Other'}]}:structuredClone(upstream)}};
 const ctx={...require('./helpers/ja-title.cjs'),PersonNameJa:require('../js/cinelva-person-name-ja.js'),jaTitle:(id,t)=>t,readablePoster:p=>p||null,...medium,FilmMedium:medium,PersonNameJa:require('../js/cinelva-person-name-ja.js'),featureIndex:{directors:{}},pickPoster,URL,AbortSignal,console,process:{env:{TMDB_API_KEY:'test'}},fetch,json:(body,o)=>({body,status:o?.status||200}),rateLimited:()=>null,options:()=>null,Promise,setTimeout};
 vm.runInNewContext(code+';globalThis.get=GET',ctx);return ctx.get;
}
test('a work with an approved title and poster never shows the TMDB default ones',async()=>{
 const seen=[],get=route(seen),ask=async q=>(await get({url:'https://local/api/movie-detail?id='+film.tmdbId+q})).body.movie;
 for(const q of ['','&part=core','&view=poster']){const m=await ask(q);
  assert.equal(m.title,film.title);assert.equal(m.original_title,film.title);assert.ok(m.poster.endsWith(path),m.poster);
  assert.equal(m.release_date,film.date);assert.equal(m.runtime,Number(film.runtime));}
 const full=await ask('');
 assert.equal(full.trailer_url,null);assert.equal(full.backdrop,null);assert.equal(full.related.length,0);assert.equal(full.director_works.length,0);
 const posters=(await ask('&view=posters')).posters;
 assert.equal(posters.ja,path);assert.equal(posters.en,null);
 assert.ok(!seen.some(u=>u.includes('/recommendations')));
});
test('the English data uses the same approved poster',()=>{
 assert.equal(JSON.parse(fs.readFileSync('data/best10-en.json','utf8')).films[film.tmdbId].poster,path);
});
