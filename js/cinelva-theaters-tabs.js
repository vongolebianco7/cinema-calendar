/* 映画館を探す: 料金カレンダー / 映画館一覧 の2タブ。選択は URL のハッシュに残す。 */
(()=>{
 'use strict';
 const bar=document.getElementById('priceTabs'),main=document.querySelector('main.wrap');
 if(!bar||!main)return;
 const ids=['price','list'],alias={discounts:'price',directory:'list',calendar:'price'};
 const read=()=>{const h=decodeURIComponent((location.hash||'').slice(1));if(ids.includes(h))return h;
  /* 上映方式ガイドから ?format= で来たときは、絞り込んだ一覧を最初に見せる。 */
  return alias[h]||(new URLSearchParams(location.search).get('format')?'list':'price');};
 const show=id=>{
  main.setAttribute('data-ttab',id);
  bar.querySelectorAll('[role=tab]').forEach(b=>{const on=b.dataset.tab===id;b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1;});
 };
 bar.addEventListener('click',e=>{
  const b=e.target.closest('[role=tab]');if(!b)return;
  const id=b.dataset.tab;if(id===read()&&main.getAttribute('data-ttab')===id)return;
  try{history.pushState(null,'',location.pathname+location.search+'#'+id);}catch(_){}
  show(id);
 });
 bar.addEventListener('keydown',e=>{
  if(e.key!=='ArrowRight'&&e.key!=='ArrowLeft')return;
  const i=ids.indexOf(main.getAttribute('data-ttab')),n=ids[(i+(e.key==='ArrowRight'?1:ids.length-1))%ids.length];
  e.preventDefault();show(n);try{history.replaceState(null,'',location.pathname+location.search+'#'+n);}catch(_){}
  bar.querySelector('[data-tab='+n+']').focus();
 });
 window.addEventListener('popstate',()=>show(read()));
 window.addEventListener('hashchange',()=>show(read()));
 show(read());
})();
