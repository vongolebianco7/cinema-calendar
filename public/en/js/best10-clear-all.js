/* My Best 10: clear every pick at once, behind a confirmation dialog. */
(function(){
  'use strict';
  const doc=document;
  function init(){
    const bar=doc.querySelector('.qpBar'),count=bar&&bar.querySelector('.qpCount');
    if(!count||doc.getElementById('best10ClearAll'))return !!doc.getElementById('best10ClearAll');
    const button=doc.createElement('button');button.type='button';button.id='best10ClearAll';button.textContent='Clear all';button.setAttribute('aria-label','Clear all picked movies');
    button.style.cssText='min-height:40px;margin:0 auto 0 0;padding:0 8px;border:1px solid #f5f0e880!important;border-radius:8px;background:transparent!important;color:#f5f0e8!important;box-shadow:none!important;font-size:13px;font-weight:700;white-space:nowrap;cursor:pointer';
    count.after(button);
    const dialog=doc.createElement('dialog');dialog.id='best10ClearDialog';
    dialog.style.cssText='max-width:min(92vw,360px);border:1px solid #c9bda4;border-radius:12px;padding:20px;background:#ffffff;color:#292a27';
    dialog.innerHTML='<h2 style="margin:0 0 8px;font-size:17px">Clear everything?</h2><p style="margin:0 0 16px;font-size:15px;line-height:1.7">This removes <span id="best10ClearCount"></span> from your list and cannot be undone.</p><div style="display:flex;gap:8px;justify-content:flex-end"><button type="button" data-act="cancel" style="min-height:44px;padding:8px 16px;border:1px solid #cfc9bc;border-radius:12px;background:#fff;font-weight:700">Cancel</button><button type="button" data-act="ok" style="min-height:44px;padding:8px 16px;border:0;border-radius:12px;background:#b3261e;color:#fff;font-weight:700">Clear all</button></div>';
    doc.body.append(dialog);
    button.addEventListener('click',()=>{doc.getElementById('best10ClearCount').textContent=picks.length+(picks.length===1?' movie':' movies');dialog.showModal?dialog.showModal():dialog.setAttribute('open','')});
    dialog.addEventListener('click',event=>{
      const act=event.target?.dataset?.act;if(!act)return;
      if(act==='ok'){picks=[];persist()}
      dialog.close?dialog.close():dialog.removeAttribute('open');
    });
    return true;
  }
  let tries=0;const timer=setInterval(()=>{if(init()||++tries>40)clearInterval(timer)},250);
})();
