/* 映画館を探す: small behaviours for the playful layer (stagger order, scroll reveal, hero tap and tilt). No data, no network. */
(()=>{
 'use strict';
 const doc=document,reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const hero=doc.querySelector('.tfHero');
 if(hero){
  /* Tap the marquee: the curtains close and open again. */
  hero.addEventListener('click',e=>{
   if(e.target.closest('a,button,input'))return;
   hero.classList.add('tfReplay');void hero.offsetWidth;hero.classList.remove('tfReplay');
  });
  /* The light beam leans toward the finger / pointer. */
  if(!reduce){
   const tilt=x=>{const r=hero.getBoundingClientRect();hero.style.setProperty('--tf-tilt',(((x-r.left)/r.width)-.5)*18);};
   hero.addEventListener('pointermove',e=>tilt(e.clientX),{passive:true});
   hero.addEventListener('touchmove',e=>{if(e.touches[0])tilt(e.touches[0].clientX)},{passive:true});
  }
 }
 /* Result rows get an index so they arrive one after another (first 12 only). */
 const stagger=root=>{
  root.querySelectorAll('.theaterTable tbody tr,.card').forEach((el,i)=>{if(!el.style.getPropertyValue('--tf-i'))el.style.setProperty('--tf-i',Math.min(i,12));});
 };
 const grid=doc.getElementById('grid');
 if(grid){
  stagger(grid);
  new MutationObserver(()=>stagger(grid)).observe(grid,{childList:true,subtree:true});
 }
 /* Sections slide in when they reach the screen. Content stays visible if IntersectionObserver is missing. */
 if(!reduce&&'IntersectionObserver' in window){
  const targets=[...doc.querySelectorAll('#discounts,.theaterTools')];
  const io=new IntersectionObserver(entries=>{
   for(const e of entries)if(e.isIntersecting){e.target.classList.add('tfIn');io.unobserve(e.target);}
  },{rootMargin:'0px 0px -8% 0px',threshold:.05});
  for(const t of targets){const r=t.getBoundingClientRect();if(r.top<innerHeight*.9)continue;t.classList.add('tfReveal');io.observe(t);}
 }
})();
