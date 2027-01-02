/* PCのマウス操作用: 横に並ぶ棚に左右の矢印ボタンを付ける。タッチ端末では何もしない。 */
(function(){
 'use strict';
 if(!window.matchMedia||!matchMedia('(min-width:900px) and (hover:hover) and (pointer:fine)').matches)return;
 var SELECTOR='#theatricalPopularGrid,#catalogPopularGrid,.presetShelfGrid,.wnGrid,.qpGrid,.nowRail,.filmography,.works,.peopleStrip,.sdRail,.designPicker .themeChoices,.formatTry,.presetPick .presetGroup';
 var still=matchMedia('(prefers-reduced-motion: reduce)'),rails=new Map();
 function button(dir){
  var b=document.createElement('button');b.type='button';b.className='railNav';b.hidden=true;
  b.setAttribute('aria-label',dir<0?'左の作品を見る':'右の作品を見る');
  b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+(dir<0?'M15 5l-7 7 7 7':'M9 5l7 7-7 7')+'"/></svg>';
  return b;
 }
 function attach(rail){
  var parent=rail.parentElement;if(!parent)return;
  var state=rails.get(rail);
  if(!state){
   state={left:button(-1),right:button(1),queued:false};rails.set(rail,state);
   var move=function(dir){return function(e){e.preventDefault();e.stopPropagation();rail.scrollBy({left:dir*rail.clientWidth*.85,behavior:still.matches?'auto':'smooth'})}};
   state.left.addEventListener('click',move(-1));state.right.addEventListener('click',move(1));
   state.run=function(){if(state.queued)return;state.queued=true;requestAnimationFrame(function(){state.queued=false;place(rail,state)})};
   rail.addEventListener('scroll',state.run,{passive:true});
   new ResizeObserver(state.run).observe(rail);
   new MutationObserver(state.run).observe(rail,{childList:true});
  }
  /* 親の中身が描き直されて矢印が消えたら、もう一度付ける */
  if(state.left.parentElement!==parent){parent.append(state.left,state.right);state.run()}
 }
 function place(rail,state){
  var max=rail.scrollWidth-rail.clientWidth,on=rail.clientWidth>0&&max>8&&/auto|scroll/.test(getComputedStyle(rail).overflowX);
  if(!on){state.left.hidden=state.right.hidden=true;return}
  var parent=rail.parentElement;if(!parent)return;
  if(getComputedStyle(parent).position==='static')parent.style.position='relative';
  /* 最初のポスターの中央に合わせる。ポスターがない棚は棚の中央 */
  var base=parent.getBoundingClientRect(),box=rail.getBoundingClientRect(),art=rail.querySelector('img'),a=art&&art.getBoundingClientRect();
  var y=(rail.matches('.qpGrid')||!a||a.height<60?box.top+box.height/2:a.top+a.height/2)-base.top-parent.clientTop+parent.scrollTop-20;
  var x=box.left-base.left-parent.clientLeft;
  state.left.style.top=state.right.style.top=Math.round(y)+'px';
  state.left.style.left=Math.round(x+4)+'px';state.right.style.left=Math.round(x+box.width-44)+'px';
  state.left.hidden=rail.scrollLeft<=4;state.right.hidden=rail.scrollLeft>=max-4;
 }
 function scan(){
  document.querySelectorAll(SELECTOR).forEach(attach);
  rails.forEach(function(state,rail){if(!rail.isConnected){state.left.remove();state.right.remove();rails.delete(rail)}});
 }
 var queued=false;
 new MutationObserver(function(){if(queued)return;queued=true;requestAnimationFrame(function(){queued=false;scan()})}).observe(document.body||document.documentElement,{childList:true,subtree:true});
 scan();
 window.CinelvaRailNav={scan:scan};
})();
