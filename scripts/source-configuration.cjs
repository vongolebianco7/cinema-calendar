const fs=require('node:fs'),path=require('node:path');
function readSourceConfiguration(name,{root=path.resolve(__dirname,'..')}={}){
 if(name!=='cloudflare')throw Error('Unsupported source configuration');
 const lines=fs.readFileSync(path.join(root,'_headers'),'utf8').split(/\r?\n/),headers=[];
 let active=false;
 for(const line of lines){if(!line.trim())continue;if(!line.startsWith('  ')){active=line.trim()==='/*';continue;}if(active){const colon=line.indexOf(':');if(colon>0)headers.push({key:line.slice(0,colon).trim(),value:line.slice(colon+1).trim()});}}
 const redirects=fs.readFileSync(path.join(root,'_redirects'),'utf8').split(/\r?\n/).filter(Boolean).map(line=>{const[source,destination,status]=line.trim().split(/\s+/);return{source:source.replace(/\/\*/g,'/:path*'),destination,permanent:status==='301'};});
 return{buildCommand:'node scripts/build-static.cjs',outputDirectory:'public',headers:[{source:'/(.*)',headers}],redirects};
}
module.exports={readSourceConfiguration};
