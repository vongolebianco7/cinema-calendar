/* 映画館を探す: result rows arrive in order. No data, no network. */
(()=>{
 'use strict';
 const doc=document;
 /* Result rows get an index so they arrive one after another (first 12 only). */
 const stagger=root=>{
  root.querySelectorAll('.theaterTable tbody tr,.card').forEach((el,i)=>{if(!el.style.getPropertyValue('--tf-i'))el.style.setProperty('--tf-i',Math.min(i,8));});
 };
 const grid=doc.getElementById('grid');
 if(grid){
  stagger(grid);
  new MutationObserver(()=>stagger(grid)).observe(grid,{childList:true,subtree:true});
 }
})();
