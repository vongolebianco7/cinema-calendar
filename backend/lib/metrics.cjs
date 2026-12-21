'use strict';
const {readBody}=require('./feedback.cjs');
const allowedOrigins=new Set(['https://cinelva.app','https://cinema-calendar.pages.dev']);
// Search terms that found nothing, kept only as short title-like text so missing works can be added.
// Anything that looks personal (an email, a URL, a long number, a sentence) is rejected, not stored.
function cleanMissTerm(input){
 if(typeof input!=='string')return '';
 const term=input.normalize('NFKC').replace(/\s+/g,' ').trim().toLowerCase();
 if(term.length<2||term.length>40)return '';
 if(/[@:\/\\]|https?|www\./.test(term)||/\d{6,}/.test(term)||/[\u0000-\u001f<>{}]/.test(term))return '';
 return term;
}
function createMetricHandler({enabled,store}){
 return async request=>{
  const origin=request.headers.get('origin');
  const allowed=allowedOrigins.has(origin);
  const headers={'Cache-Control':'no-store','Vary':'Origin',...(allowed?{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST,OPTIONS','Access-Control-Allow-Headers':'Content-Type'}:{})};
  const response=status=>status===204?new Response(null,{status,headers}):Response.json({error:'現在集計できません。'},{status,headers});
  if(!allowed)return response(403);
  if(request.method==='OPTIONS')return response(204);
  if(request.method!=='POST')return response(405);
  if(!enabled)return response(503);
  let value;try{value=await readBody(request);}catch{return response(400);}
  if(value&&value.event==='search_miss'){
   const term=cleanMissTerm(value.term);
   if(!term||Object.keys(value).length!==2)return response(400);
   try{await store.recordMiss(term);return response(204);}catch{return response(503);}
  }
  if(!value||Object.keys(value).length!==1||!['search','record_saved','bookmark'].includes(value.event))return response(400);
  try{await store.increment(value.event);return response(204);}catch{return response(503);}
 };
}
function createMetricStore(prisma){return{
 async increment(event){await prisma.$executeRaw`INSERT INTO "FeatureMetric" ("day","event","count") VALUES (CURRENT_DATE,${event},1) ON CONFLICT ("day","event") DO UPDATE SET "count"="FeatureMetric"."count"+1 WHERE "FeatureMetric"."count"<10000`;},
 async recordMiss(term){await prisma.$executeRaw`INSERT INTO "SearchMiss" ("day","term","count") VALUES (CURRENT_DATE,${term},1) ON CONFLICT ("day","term") DO UPDATE SET "count"="SearchMiss"."count"+1 WHERE "SearchMiss"."count"<1000`;},
 async missSummary(){return prisma.$queryRaw`SELECT "term",SUM("count")::int AS "count" FROM "SearchMiss" WHERE "day">=CURRENT_DATE-29 GROUP BY "term" ORDER BY "count" DESC,"term" LIMIT 50`;},
 async summary(){return prisma.$queryRaw`SELECT "day","event","count" FROM "FeatureMetric" WHERE "day">=CURRENT_DATE-29 ORDER BY "day" DESC,"event"`;},
};}
module.exports={createMetricHandler,createMetricStore,cleanMissTerm};
