/* My Best 10: clear every pick at once, behind a confirmation dialog. */
(function(){
  'use strict';
  const doc=document;
  function init(){
    const hint=doc.querySelector('.cvHint');
    if(!hint||doc.getElementById('best10ClearRow'))return !!doc.getElementById('best10ClearRow');
    const row=doc.createElement('div');row.id='best10ClearRow';
    row.style.cssText='display:flex;justify-content:flex-end;margin:6px 0 0';
    const button=doc.createElement('button');button.type='button';button.id='best10ClearAll';button.textContent='すべてクリア';
    button.style.cssText='min-height:36px;padding:4px 10px;border:0;border-radius:8px;background:transparent;color:var(--muted,#6b665b);font-size:12px;font-weight:700;text-decoration:underline;cursor:pointer';
    row.append(button);const host=doc.querySelector('.best10MoreRow');if(host)host.after(row);else hint.after(row);
    const dialog=doc.createElement('dialog');dialog.id='best10ClearDialog';
    dialog.style.cssText='max-width:min(92vw,360px);border:1px solid #c9bda4;border-radius:14px;padding:20px;background:#fffefa;color:#292a27';
    dialog.innerHTML='<h2 style="margin:0 0 8px;font-size:17px">すべてクリアしますか？</h2><p style="margin:0 0 16px;font-size:14px;line-height:1.7"><span id="best10ClearCount"></span>の選択をすべて削除します。この操作は元に戻せません。</p><div style="display:flex;gap:8px;justify-content:flex-end"><button type="button" data-act="cancel" style="min-height:44px;padding:8px 16px;border:1px solid #cfc9bc;border-radius:10px;background:#fff;font-weight:700">キャンセル</button><button type="button" data-act="ok" style="min-height:44px;padding:8px 16px;border:0;border-radius:10px;background:#b3261e;color:#fff;font-weight:800">すべて削除</button></div>';
    doc.body.append(dialog);
    button.addEventListener('click',()=>{doc.getElementById('best10ClearCount').textContent=picks.length+'作品';dialog.showModal?dialog.showModal():dialog.setAttribute('open','')});
    dialog.addEventListener('click',event=>{
      const act=event.target?.dataset?.act;if(!act)return;
      if(act==='ok'){picks=[];persist()}
      dialog.close?dialog.close():dialog.removeAttribute('open');
    });
    const sync=()=>{row.hidden=!picks.length};sync();setInterval(sync,500);
    return true;
  }
  let tries=0;const timer=setInterval(()=>{if(init()||++tries>40)clearInterval(timer)},250);
})();
