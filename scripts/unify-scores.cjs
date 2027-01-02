'use strict';
// One audience score per film on every list. Each data file keeps the score TMDB gave on the day that file was made, so the
// same film could show 4.5 in one list and 4.3 in another, or nothing at all. At deploy time every row gets the most
// recently checked score. Rankings keep their own: their order was worked out from it.
const fs=require('node:fs');
const path=require('node:path');
const SKIP=/^(rankings|availability|community-scores|directors-extras|movies-synopses|best10|poster-|movie-map|chain-quiz|diagnosis|en-|person-)/;
const digits=value=>/^\d+$/.test(String(value??''))&&Number(value)>0?String(value):'';
const rowId=row=>digits(row.tmdbId)||digits(row.tmdb_id)||digits(row.id);
const when=value=>Date.parse(value||'')||0;
function scoreTable(availability,community){
 const table=new Map();
 const offer=(id,score,at,votes)=>{const known=table.get(id);if(Number(score)>0&&(!known||at>known.at))table.set(id,{score:Number(score),at,votes:votes??known?.votes});};
 for(const [id,row] of Object.entries(availability?.movies||{}))if(row.votes!==0)offer(id,row.score,when(row.details_checked_at),row.votes);
 for(const [key,entry] of Object.entries(community?.scores||{}))if(key.startsWith('id:')&&Array.isArray(entry))offer(key.slice(3),entry[0],when(entry[1]));
 return table;
}
// Films missing from both files (Ghibli, for one, is not streamed) borrow the score another list of ours has.
function addFallback(table,node){
 if(Array.isArray(node)){for(const item of node)addFallback(table,item);return;}
 if(!node||typeof node!=='object')return;
 const id=node.title&&rowId(node);
 if(id&&Number(node.score)>0&&node.votes!==0&&!table.has(id))table.set(id,{score:Number(node.score),at:0,votes:node.votes,fallback:true});
 for(const value of Object.values(node))if(value&&typeof value==='object')addFallback(table,value);
}
function applyScores(node,table){
 if(Array.isArray(node))return node.reduce((count,item)=>count+applyScores(item,table),0);
 if(!node||typeof node!=='object')return 0;
 let changed=0;
 const known=(node.title||node.film_title)&&table.get(rowId(node));
 if(known){
  if(Number(node.score)!==known.score&&!(known.fallback&&Number(node.score)>0)){node.score=known.score;changed++;}
  // Cards ignore a score that has zero votes; the zero dates from before the film opened.
  if(node.votes===0){if(known.votes)node.votes=known.votes;else delete node.votes;changed++;}
 }
 for(const value of Object.values(node))if(value&&typeof value==='object')changed+=applyScores(value,table);
 return changed;
}
function writeScores(root,output){
 const read=file=>{try{return JSON.parse(fs.readFileSync(file,'utf8'))}catch{return null}};
 const community=read(path.join(root,'data/community-scores.json')),table=scoreTable(read(path.join(root,'data/availability.json')),community);
 if(!table.size)return 0;
 for(const name of ['rankings_year.json','rankings.json','discover-features.json','directors.json'])addFallback(table,read(path.join(root,'data',name)));
 let total=0;
 for(const name of fs.readdirSync(path.join(output,'data'))){
  if(!name.endsWith('.json')||SKIP.test(name))continue;
  const file=path.join(output,'data',name),data=read(file),changed=data?applyScores(data,table):0;
  if(changed){fs.writeFileSync(file,JSON.stringify(data)+'\n');total+=changed;}
 }
 // Scores already written into the rows need not be downloaded again by the cards.
 if(community?.scores)fs.writeFileSync(path.join(output,'data/community-scores.json'),JSON.stringify({...community,scores:Object.fromEntries(Object.entries(community.scores).filter(([key,entry])=>!(key.startsWith('id:')&&entry?.[0]>0)))})+'\n');
 return total;
}
module.exports={scoreTable,addFallback,applyScores,writeScores};
