/* Opt-in automatic backup. Nothing is sent until the visitor turns it on. */
(function(root){
 'use strict';
 if(root.CinelvaCloudBackup)return;
 const STATE='cinelva-cloud-backup-v1',API='/api/record-backup',RECORDS='cinelva-library-records-v2',DELAY=8000;
 const area=()=>root.localStorage;
 const read=()=>{try{return JSON.parse(area().getItem(STATE)||'null');}catch{return null;}};
 const write=value=>{if(value)area().setItem(STATE,JSON.stringify(value));else area().removeItem(STATE);root.dispatchEvent(new CustomEvent('cinelva-cloud-backup-changed'));};
 const enabled=()=>read()?.on===true;
 const parse=(text,fallback)=>{try{return JSON.parse(text)??fallback;}catch{return fallback;}};
 const call=(method,options={})=>fetch(API+(options.query||''),{method,credentials:'same-origin',cache:'no-store',...options,headers:{'X-Cinelva-Backup':'1',...options.headers}});
 const pipe=async(data,stream)=>new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(stream)).arrayBuffer());
 function snapshot(){
  const data=root.CinemapBackup.exportData(area()),count=Object.keys(parse(data.entries[RECORDS],{})).length+Object.keys(parse(data.entries['cinemap-viewing-records-v1'],{})).length+Object.keys(parse(data.entries['cinelva-want-to-watch-v1'],{})).length;
  return {text:JSON.stringify(data),count,mark:fingerprint(JSON.stringify(data.entries))};
 }
 function fingerprint(text){let a=5381,b=52711;for(let i=0;i<text.length;i++){const c=text.charCodeAt(i);a=a*33^c;b=b*33^c;}return (a>>>0).toString(36)+(b>>>0).toString(36)+text.length.toString(36);}
 // Add what the backup has and this browser lacks. For the same film the later edit wins; nothing here is removed.
 function merge(text){
  const incoming=root.CinemapBackup.inspect(text).entries,before=root.CinelvaLibraryRecords?.all().length||0;
  root.CinemapBackup.restore(area(),text);root.CinemapBackup.mergeBookmarks(area(),text);
  if(incoming[RECORDS]){
   const here=parse(area().getItem(RECORDS),{}),there=JSON.parse(incoming[RECORDS]),next={...here};
   for(const [id,row]of Object.entries(there))if(!next[id]||String(row.updatedAt||'')>String(next[id].updatedAt||''))next[id]=row;
   area().setItem(RECORDS,JSON.stringify(next));
  }
  root.dispatchEvent(new CustomEvent('cinelva-record-updated',{detail:{}}));root.dispatchEvent(new CustomEvent('cinelva-bookmarks-updated',{detail:{}}));
  return Math.max(0,(root.CinelvaLibraryRecords?.all().length||0)-before);
 }
 async function take(response){
  const text=new TextDecoder().decode(await pipe(await response.arrayBuffer(),new DecompressionStream('gzip'))),rev=Number(response.headers.get('X-Backup-Rev'));
  const added=merge(text);write({...read(),on:true,rev,mark:''});return added;
 }
 const isBackup=response=>response.ok&&/gzip/.test(response.headers.get('Content-Type')||'');
 let running=null,again=false;
 async function push(consent){
  const shot=snapshot(),state=read()||{};
  // An emptied browser must never replace a good backup.
  if(!consent&&(!shot.count||shot.mark===state.mark))return state;
  const body=await pipe(shot.text,new CompressionStream('gzip'));
  const response=await call('PUT',{body,keepalive:body.length<60000,headers:{'Content-Type':'application/gzip','X-Backup-Items':String(shot.count),'X-Backup-Rev':String(state.rev||0),...(consent?{'X-Backup-Consent':'1'}:{})}});
  if(response.status===409){const current=await call('GET');if(!isBackup(current))throw Error('unavailable');await take(current);return push(false);}
  const result=await response.json().catch(()=>({}));
  if(response.status===404&&!consent){write(null);return null;}
  if(!response.ok||!result.rev)throw Object.assign(Error(result.error||'unavailable'),{status:response.status});
  write({on:true,rev:result.rev,mark:shot.mark,at:new Date().toISOString()});return result;
 }
 function sync(consent=false){
  if(!consent&&!enabled())return Promise.resolve(null);
  if(running){again=true;return running;}
  running=push(consent).finally(()=>{running=null;if(again){again=false;schedule();}});return running;
 }
 let timer=0;
 function schedule(){if(!enabled())return;clearTimeout(timer);timer=setTimeout(()=>sync().catch(()=>{}),DELAY);}
 async function restoreHere(){const response=await call('GET');return isBackup(response)?take(response):null;}
 async function restoreCode(code){const response=await call('POST',{body:JSON.stringify({code}),headers:{'Content-Type':'application/json'}});if(response.status===404)return null;if(!isBackup(response))throw Error('unavailable');const added=await take(response);await sync().catch(()=>{});return added;}
 async function code(){const response=await call('GET',{query:'?code'}),value=(await response.json()).code;if(!value)throw Error('unavailable');return value.match(/.{1,4}/g).join('-');}
 async function remove(){const response=await call('DELETE'),result=await response.json().catch(()=>({}));if(!result.ok)throw Error('unavailable');write(null);}
 root.addEventListener('cinelva-record-updated',schedule);root.addEventListener('cinelva-bookmarks-updated',schedule);
 root.document?.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&timer&&enabled()){clearTimeout(timer);timer=0;sync().catch(()=>{});}});
 root.CinelvaCloudBackup={supported:typeof CompressionStream==='function'&&typeof DecompressionStream==='function',state:read,enabled,sync,restoreHere,restoreCode,code,remove,merge};
 schedule();
})(window);
