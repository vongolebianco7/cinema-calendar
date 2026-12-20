/* Horizontal movie rails start at the left edge whenever they show a different list
   or are opened again. Appending more cards to the same list keeps the position. */
(function(){
 'use strict';
 var SELECTOR='#theatricalPopularGrid,#catalogPopularGrid,.wnGrid,.qpGrid,.filmography,.works,.peopleStrip';
 var bound=new WeakSet();
 function key(rail){
  var first=rail.firstElementChild;if(!first)return '';
  var node=first.matches('[data-popular-id],[data-movie-id],a[href]')?first:first.querySelector('[data-popular-id],[data-movie-id],a[href]');
  return node?(node.getAttribute('data-popular-id')||node.getAttribute('data-movie-id')||node.getAttribute('href')):first.textContent;
 }
 function bind(rail){
  if(bound.has(rail))return;bound.add(rail);
  /* No clientWidth read here: it forced a full layout for every newly seen rail. The ResizeObserver below reports the first size anyway. */
  var last=key(rail),hidden=false;
  new MutationObserver(function(){var next=key(rail);if(next!==last){last=next;rail.scrollLeft=0}}).observe(rail,{childList:true});
  if(window.ResizeObserver)new ResizeObserver(function(){if(!rail.clientWidth){hidden=true}else if(hidden){hidden=false;rail.scrollLeft=0}}).observe(rail);
 }
 function scan(){document.querySelectorAll(SELECTOR).forEach(bind)}
 var queued=false;
 new MutationObserver(function(){if(queued)return;queued=true;requestAnimationFrame(function(){queued=false;scan()})}).observe(document.documentElement,{childList:true,subtree:true});
 scan();
})();
