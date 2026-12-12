/* My Best 10: clear every pick at once, behind a confirmation dialog. */
(function(){
  'use strict';
  const doc=document;
  function init(){
    const bar=doc.querySelector('.qpBar'),count=bar&&bar.querySelector('.qpCount');
    if(!count||doc.getElementById('best10ClearAll'))return !!doc.getElementById('best10ClearAll');
    const button=doc.createElement('button');button.type='button';button.id='best10ClearAll';button.textContent='全件クリア';button.setAttribute('aria-label','選択した作品を全件クリア');
    button.style.cssText='min-height:40px;margin:0 auto 0 0;padding:0 9px;border:1px solid #f5f0e880!important;border-radius:8px;background:transparent!important;color:#f5f0e8!important;box-shadow:none!important;font-size:13px;font-weight:800;white-space:nowrap;cursor:pointer';
    count.after(button);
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
    return true;
  }
  let tries=0;const timer=setInterval(()=>{if(init()||++tries>40)clearInterval(timer)},250);
})();
