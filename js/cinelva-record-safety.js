/* Backup prompt for the records page. Everything here stays on the device. */
(function(root){
 'use strict';
 const STATE='cinelva-backup-state-v1',DAY=864e5,FIRST=5,LATER=10,SNOOZE=14*DAY;
 function readState(storage){try{const v=JSON.parse(storage.getItem(STATE)||'{}');return v&&typeof v==='object'&&!Array.isArray(v)?v:{};}catch{return {};}}
 function writeState(storage,next){try{storage.setItem(STATE,JSON.stringify({...readState(storage),...next}));}catch{/* A reminder must never block saving records. */}}
 // Films added or edited since the last backup. Without a backup every record counts.
 function pending(records,state){
  const at=Date.parse(state.at||'');
  if(!Number.isFinite(at))return records.length;
  return records.filter(r=>Date.parse(r.updatedAt||'')>at).length;
 }
 function shouldPrompt(records,state,now=Date.now()){
  if(Number(state.snoozeUntil)>now)return false;
  return pending(records,state)>=(Number.isFinite(Date.parse(state.at||''))?LATER:FIRST);
 }
 function markBackup(storage){writeState(storage,{at:new Date().toISOString(),snoozeUntil:0});}
 function download(){
  const data=root.CinemapBackup.exportData(root.localStorage),blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='cinelva-backup-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
  markBackup(root.localStorage);
  root.dispatchEvent(new CustomEvent('cinelva-backup-saved'));
  return data;
 }
 function mount(anchor){
  if(!anchor)return;
  let card=null;
  const sync=()=>{
   let show=false,state={},count=0;
   try{const records=root.CinelvaLibraryRecords.all();state=readState(root.localStorage);count=pending(records,state);show=shouldPrompt(records,state);}catch{/* Unreadable data has its own message on this page. */}
   if(!show){card?.remove();card=null;return;}
   if(!card){
    card=document.createElement('section');card.className='record-safety';card.setAttribute('aria-label','記録のバックアップ');
    card.innerHTML='<div><strong></strong><p>記録はこのブラウザの中だけにあります。Safariでは、しばらく開かないと自動で消えることがあります。</p></div><div class="record-safety-actions"><button type="button" class="primary" data-backup-now>バックアップを保存</button><button type="button" data-backup-later>あとで</button></div>';
    card.querySelector('[data-backup-now]').onclick=()=>{try{download();card?.remove();card=null;notify('バックアップを保存しました。ダウンロードしたファイルを残しておいてください。');}catch(error){notify('バックアップできませんでした：'+error.message);}};
    card.querySelector('[data-backup-later]').onclick=()=>{writeState(root.localStorage,{snoozeUntil:Date.now()+SNOOZE});sync();};
    anchor.before(card);
   }
   card.querySelector('strong').textContent='未バックアップの記録が'+count+'本あります';
  };
  const notify=text=>{const status=document.getElementById('status');if(status)status.textContent=text;};
  root.addEventListener('cinelva-record-updated',sync);root.addEventListener('cinelva-backup-saved',sync);
  sync();
 }
 root.CinelvaRecordSafety={STATE,pending,shouldPrompt,markBackup,download,mount};
})(typeof window==='undefined'?globalThis:window);
