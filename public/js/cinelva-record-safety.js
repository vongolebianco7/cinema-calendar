/* Backup prompt and automatic-backup dialog for the records page. */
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
 const cloud=()=>root.CinelvaCloudBackup?.supported?root.CinelvaCloudBackup:null;
 let dialog=null;
 function openCloud(){
  const api=cloud();if(!api)return;
  if(!dialog){dialog=document.createElement('dialog');dialog.className='cloud-backup';dialog.setAttribute('aria-labelledby','cloudBackupTitle');document.body.append(dialog);}
  const say=text=>{dialog.querySelector('[role=status]').textContent=text;};
  const run=async(button,work,failure)=>{button.disabled=true;say('');try{await work();}catch(error){say(error.status===429?'ただいま混み合っています。明日もう一度お試しください。':failure);}finally{button.disabled=false;}};
  const frame=body=>{dialog.innerHTML='<div class="cloud-backup-head"><h2 id="cloudBackupTitle">自動バックアップ</h2><button type="button" data-close aria-label="閉じる">×</button></div>'+body+'<p role="status" aria-live="polite"></p>';dialog.querySelector('[data-close]').onclick=()=>dialog.close();};
  const showCode=async()=>{const value=await api.code(),box=dialog.querySelector('[data-code-box]');box.hidden=false;box.querySelector('code').textContent=value;};
  const draw=()=>{
   if(api.enabled()){
    const at=api.state()?.at;
    frame('<p class="cloud-backup-lead">オンになっています。'+(at?'最後の保存は'+new Date(at).toLocaleString('ja-JP',{month:'numeric',day:'numeric',hour:'numeric',minute:'2-digit'})+'です。':'')+'</p><p>機種変更やブラウザの履歴を消したときは、復元コードで記録を戻せます。スクリーンショットなどで残しておいてください。コードを知っている人は記録を見られるため、人に教えないでください。</p><div class="cloud-backup-code" data-code-box hidden><code></code><button type="button" data-copy>コピー</button></div><button type="button" class="primary" data-code>復元コードを表示</button><button type="button" class="danger" data-delete>オフにしてサーバーの記録を削除</button>');
    const show=dialog.querySelector('[data-code]');show.onclick=()=>run(show,async()=>{await showCode();show.hidden=true;},'復元コードを表示できませんでした。時間をおいてお試しください。');
    dialog.querySelector('[data-copy]').onclick=async()=>{try{await navigator.clipboard.writeText(dialog.querySelector('code').textContent);say('コピーしました。');}catch{say('コピーできませんでした。画面を保存してください。');}};
    const del=dialog.querySelector('[data-delete]');del.onclick=()=>{if(!root.confirm('サーバーに保存した記録を削除します。この端末の記録は残ります。続けますか？'))return;run(del,async()=>{await api.remove();draw();say('サーバーの記録を削除しました。');},'削除できませんでした。時間をおいてお試しください。');};
    return;
   }
   frame('<p class="cloud-backup-lead">記録をCinelvaのサーバーにも保存し、この端末から消えたときに元へ戻します。登録は不要です。</p><dl><dt>送信するもの</dt><dd>鑑賞記録（評価・感想・鑑賞日・鑑賞方法）、見たい映画、作成したリスト、表示設定</dd><dt>送信しないもの</dt><dd>氏名やメールアドレスは求めません</dd><dt>使いみち</dt><dd>記録を戻すためだけに使い、公開や分析はしません</dd><dt>削除</dt><dd>いつでもオフにして削除できます。400日間使われない記録は自動で削除します</dd></dl><p><a href="../privacy.html#cloud-backup">プライバシーポリシー</a></p><button type="button" class="primary" data-on>同意してオンにする</button><details><summary>復元コードを持っている場合</summary><form data-restore><label for="cloudBackupCode">復元コード</label><input id="cloudBackupCode" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="40" required><p>復元すると、この端末でも自動バックアップがオンになります。</p><button type="submit">記録を戻す</button></form></details>');
   const on=dialog.querySelector('[data-on]');on.onclick=()=>run(on,async()=>{await api.sync(true);draw();await showCode();dialog.querySelector('[data-code]').hidden=true;say('自動バックアップをオンにしました。');},'オンにできませんでした。時間をおいてお試しください。');
   dialog.querySelector('[data-restore]').onsubmit=event=>{event.preventDefault();const button=event.target.querySelector('button');run(button,async()=>{const added=await api.restoreCode(event.target.querySelector('input').value);if(added===null){say('このコードの記録は見つかりませんでした。');return;}root.location.reload();},'復元できませんでした。時間をおいてお試しください。');};
  };
  draw();if(!dialog.open)dialog.showModal();
 }
 // Storage was cleared but the backup cookie survived: bring the records back without asking for the code.
 async function recover(){
  const api=cloud();if(!api||api.enabled())return;
  try{if(root.sessionStorage.getItem('cinelva-backup-checked'))return;root.sessionStorage.setItem('cinelva-backup-checked','1');}catch{return;}
  let added=null;try{added=await api.restoreHere();}catch{return;}
  if(added===null)return;
  try{root.sessionStorage.setItem('cinelva-backup-restored',String(added));}catch{}
  root.location.reload();
 }
 function mount(anchor){
  if(!anchor)return;
  let card=null;
  const menu=document.getElementById('cloudBackup');if(menu){if(cloud())menu.onclick=openCloud;else menu.hidden=true;}
  recover();
  const sync=()=>{
   let show=false,state={},count=0;
   try{const records=root.CinelvaLibraryRecords.all();state=readState(root.localStorage);count=pending(records,state);show=!cloud()?.enabled()&&shouldPrompt(records,state);}catch{/* Unreadable data has its own message on this page. */}
   if(!show){card?.remove();card=null;return;}
   if(!card){
    card=document.createElement('section');card.className='record-safety';card.setAttribute('aria-label','記録のバックアップ');
    card.innerHTML='<div><strong></strong><p>記録はこのブラウザの中だけにあります。Safariでは、しばらく開かないと自動で消えることがあります。</p></div><div class="record-safety-actions">'+(cloud()?'<button type="button" class="primary" data-backup-cloud>自動バックアップを使う</button><button type="button" data-backup-now>ファイルに保存</button>':'<button type="button" class="primary" data-backup-now>ファイルに保存</button>')+'<button type="button" data-backup-later>あとで</button></div>';
    const auto=card.querySelector('[data-backup-cloud]');if(auto)auto.onclick=openCloud;
    card.querySelector('[data-backup-now]').onclick=()=>{try{download();card?.remove();card=null;notify('バックアップを保存しました。ダウンロードしたファイルを残しておいてください。');}catch(error){notify('バックアップできませんでした：'+error.message);}};
    card.querySelector('[data-backup-later]').onclick=()=>{writeState(root.localStorage,{snoozeUntil:Date.now()+SNOOZE});sync();};
    anchor.before(card);
   }
   card.querySelector('strong').textContent='未バックアップの記録が'+count+'本あります';
  };
  const notify=text=>{const status=document.getElementById('status');if(status)status.textContent=text;};
  root.addEventListener('cinelva-record-updated',sync);root.addEventListener('cinelva-backup-saved',sync);root.addEventListener('cinelva-cloud-backup-changed',sync);
  try{const back=root.sessionStorage.getItem('cinelva-backup-restored');if(back!==null){root.sessionStorage.removeItem('cinelva-backup-restored');notify('自動バックアップから記録を戻しました（'+back+'本）。');}}catch{}
  sync();
 }
 root.CinelvaRecordSafety={STATE,pending,shouldPrompt,markBackup,download,mount,openCloud};
})(typeof window==='undefined'?globalThis:window);
