'use strict';
// The backend's title and name helpers with their real data, for tests that run a route in a bare context.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),root=path.resolve(__dirname,'../..');
const source=fs.readFileSync(path.join(root,'backend/lib/ja-title.ts'),'utf8'),ctx={Map,Object,Number,String,Promise};
const code=require('node:module').stripTypeScriptTypes(source,{mode:'transform'}).replace(/^import (\w+) from "\.\.\/\.\.\/(data\/[^"]+)";\n/gm,(_,name,file)=>{ctx[name]=JSON.parse(fs.readFileSync(path.join(root,file),'utf8'));return '';});
const names=[...code.matchAll(/export (?:async )?(?:function|const) (\w+)/g)].map(m=>m[1]);
vm.runInNewContext(code.replaceAll('export ','')+`;this.out={${names}}`,ctx);
module.exports=ctx.out;
