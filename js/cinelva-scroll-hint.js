/* Fades the edge of horizontally scrollable chip/tab rows that still have hidden content. */
(function(){
 'use strict';
 var SELECTOR='.presets,.chips,.formatFilters,.conciergeExamples,.tabs';
 function update(el){
  var max=el.scrollWidth-el.clientWidth;
  var left=el.scrollLeft>4,right=max>4&&el.scrollLeft<max-4;
  el.classList.toggle('hint-l',left);el.classList.toggle('hint-r',right);
 }
 function bind(el){
  if(el.__scrollHint)return;el.__scrollHint=true;
  var run=function(){update(el)};
  el.addEventListener('scroll',run,{passive:true});
  if(window.ResizeObserver)new ResizeObserver(run).observe(el);
  if(window.MutationObserver)new MutationObserver(run).observe(el,{childList:true,subtree:true});
  run();
 }
 function init(){Array.prototype.forEach.call(document.querySelectorAll(SELECTOR),bind)}
 window.addEventListener('resize',init);
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
 window.addEventListener('load',init);
})();
