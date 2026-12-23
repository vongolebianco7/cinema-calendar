/* Runs the real Pages Function against an in-memory SQLite copy of the D1 schema. */
const fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');const root=path.resolve(__dirname,'../..');
exports.createBackupApi=async(origin='https://cinelva.app')=>{
 const source=fs.readFileSync(path.join(root,'functions/api/record-backup.js'),'utf8'),{onRequest}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
 const db=new DatabaseSync(':memory:');db.exec(fs.readFileSync(path.join(root,'functions/schema.sql'),'utf8'));
 const prepare=sql=>({args:[],bind(...args){return {...this,args};},async first(){const row=db.prepare(sql).get(...this.args);if(row?.data)row.data=Array.from(row.data);return row??null;},async run(){return db.prepare(sql).run(...this.args);}});
 const env={BACKUP_DB:{prepare,batch:async list=>{for(const x of list)await x.run();}}};
 const raw=({method='GET',body=null,headers={},env:e=env,search=''})=>onRequest({env:e,request:new Request(origin+'/api/record-backup'+search,{method,body,headers:{origin,'x-cinelva-backup':'1',...headers}})});
 const device=()=>{let jar='';return async(method,body=null,headers={},search='')=>{const response=await raw({method,body,search,headers:{...headers,...(jar?{cookie:jar}:{})}}),set=response.headers.get('set-cookie');if(set)jar=/Max-Age=0/.test(set)?'':set.split(';')[0];return response;};};
 return {db,raw,device,rows:()=>db.prepare('SELECT * FROM record_backup').all()};
};
