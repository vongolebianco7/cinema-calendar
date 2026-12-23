/* Opt-in backup of viewing records. Runs on Cloudflare Pages with a D1 binding (BACKUP_DB).
   Only a hash of the recovery code is stored; the code lives in the visitor's HttpOnly cookie. */
const COOKIE='__Host-cinelva_backup',MAX_AGE=34560000,MAX_BYTES=524288,NEW_PER_DAY=2000,KEEP_DAYS=400;
const ALPHABET='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const today=()=>Math.floor(Date.now()/864e5);
const newCode=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>ALPHABET[b%32]).join('');
const cleanCode=value=>{const code=String(value||'').toUpperCase().replace(/[\s-]/g,'');return /^[A-HJ-NP-Z2-9]{24}$/.test(code)?code:null;};
const hash=async code=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('cinelva-backup:'+code))),b=>b.toString(16).padStart(2,'0')).join('');
const cookieCode=request=>cleanCode((request.headers.get('cookie')||'').split(/;\s*/).find(x=>x.startsWith(COOKIE+'='))?.slice(COOKIE.length+1));
const setCookie=(code,age=MAX_AGE)=>`${COOKIE}=${code}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`;
const base={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const reply=(value,status=200,extra={})=>Response.json(value,{status,headers:{...base,...extra}});
async function readBody(request){
 if(Number(request.headers.get('content-length'))>MAX_BYTES)return null;
 const reader=request.body?.getReader(),parts=[];let size=0;if(!reader)return new Uint8Array();
 for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BYTES){reader.cancel().catch(()=>{});return null;}parts.push(value);}
 const out=new Uint8Array(size);let at=0;for(const p of parts){out.set(p,at);at+=p.byteLength;}return out;
}
const gzip=b=>b.length>18&&b[0]===0x1f&&b[1]===0x8b;
const find=async(db,code)=>db.prepare('SELECT rev,items,updated_day,data FROM record_backup WHERE id=?').bind(await hash(code)).first();
const found=(row,code)=>new Response(new Uint8Array(row.data),{headers:{...base,'Content-Type':'application/gzip','X-Backup-Rev':String(row.rev),'Set-Cookie':setCookie(code)}});

export async function onRequest({request,env}){
 const db=env.BACKUP_DB,url=new URL(request.url),method=request.method;
 try{
  if(!db)return reply({error:'unavailable'},503);
  if(method!=='GET'&&request.headers.get('origin')!==url.origin)return reply({error:'forbidden'},403);
  // Browsers mark who started the request; a backup is only ever read by this site's own pages.
  if(method==='GET'&&request.headers.get('x-cinelva-backup')!=='1')return reply({error:'forbidden'},403);
  const code=cookieCode(request);
  if(method==='GET'){
   if(!code)return reply({error:'none'},404);
   if(url.searchParams.has('code'))return reply({code});
   const row=await find(db,code);return row?found(row,code):reply({error:'none'},404,{'Set-Cookie':setCookie('',0)});
  }
  if(method==='POST'){ // Restore on another device with the recovery code.
   const body=await readBody(request);let input=null;try{input=cleanCode(JSON.parse(new TextDecoder().decode(body)).code);}catch{}
   const row=input&&await find(db,input);return row?found(row,input):reply({error:'none'},404);
  }
  if(method==='PUT'){
   const data=await readBody(request);if(!data)return reply({error:'too large'},413);if(!gzip(data))return reply({error:'invalid'},400);
   const items=Math.min(1e6,Math.max(0,parseInt(request.headers.get('x-backup-items'),10)||0)),day=today();
   if(code){
    // The revision check stops one device from silently replacing what another device saved.
    const rev=parseInt(request.headers.get('x-backup-rev'),10)||0;
    const done=await db.prepare('UPDATE record_backup SET rev=rev+1,items=?,updated_day=?,data=? WHERE id=? AND rev=? RETURNING rev').bind(items,day,data,await hash(code),rev).first();
    if(done)return reply({rev:done.rev},200,{'Set-Cookie':setCookie(code)});
    if(await find(db,code))return reply({error:'conflict'},409);
   }
   if(request.headers.get('x-backup-consent')!=='1')return reply({error:'none'},404);
   const made=await db.prepare('SELECT COUNT(*) AS n FROM record_backup WHERE created_day=?').bind(day).first();
   if(made.n>=NEW_PER_DAY)return reply({error:'busy'},429);
   const fresh=newCode();
   await db.batch([
    db.prepare('INSERT INTO record_backup (id,rev,items,created_day,updated_day,data) VALUES (?,1,?,?,?,?)').bind(await hash(fresh),items,day,day,data),
    db.prepare('DELETE FROM record_backup WHERE id IN (SELECT id FROM record_backup WHERE updated_day<? LIMIT 20)').bind(day-KEEP_DAYS)]);
   return reply({rev:1,code:fresh},201,{'Set-Cookie':setCookie(fresh)});
  }
  if(method==='DELETE'){
   if(code)await db.prepare('DELETE FROM record_backup WHERE id=?').bind(await hash(code)).run();
   return reply({ok:true},200,{'Set-Cookie':setCookie('',0)});
  }
  return reply({error:'method'},405);
 }catch{return reply({error:'unavailable'},503);}
}
