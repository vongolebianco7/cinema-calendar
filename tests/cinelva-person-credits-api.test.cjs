const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const medium=require('../js/cinelva-film-medium.js');
test('uncredited cameos are not appearances and crew work is listed as staff',async()=>{
 const code=require('node:module').stripTypeScriptTypes(fs.readFileSync('backend/app/api/people/route.ts','utf8'),{mode:'transform'}).replace(/^import .*;\n/gm,'').replaceAll('export ','');
 const credits={cast:[{id:1,title:'Cameo',character:'Popcorn-Eating Man (uncredited)'},{id:2,title:'Acted',character:'Hero'}],crew:[{id:1,title:'Cameo',job:'Director',runtime:120},{id:3,title:'Produced',job:'Producer'},{id:3,title:'Produced',job:'Screenplay'},{id:4,title:'Thanked',job:'Thanks'}]};
 const ctx={...require('./helpers/ja-title.cjs'),PersonNameJa:require('../js/cinelva-person-name-ja.js'),...medium,FilmMedium:medium,URL,AbortSignal,console,process:{env:{TMDB_API_KEY:'test'}},json:(body)=>({body}),rateLimited:()=>null,options:()=>null,fetch:async url=>({ok:true,json:async()=>String(url).includes('/discover/')?{results:[],total_pages:1}:{id:7,name:'P',movie_credits:credits}})};
 vm.runInNewContext(code+';globalThis.get=GET',ctx);
 const {body}=await ctx.get({url:'https://local/api/people?id=7&profile=1'});
 assert.deepEqual(Array.from(body.credits.cast,x=>x.id),[2]);
 assert.deepEqual(Array.from(body.credits.director,x=>x.id),[1]);
 assert.deepEqual(Array.from(body.credits.staff,x=>[x.id,x.jobs.join()]),[[3,'製作,脚本']]);
});
