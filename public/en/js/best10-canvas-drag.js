/* My Best 10: long-press a film on the preview image, drag it to another slot, release to reorder.
   While dragging: the grabbed slot lifts off as a card that follows the finger, the image reflows live
   to show the new order, and a trash zone deletes on drop. A normal swipe still scrolls the page.
   Uses window.artworkCells (canvas coordinates) from drawArtwork, and the page-level `picks` / `persist()`. */
(function(){
  const canvas=document.getElementById('artCanvas'),wrap=document.getElementById('art');
  if(!canvas||!wrap)return;
  const HOLD=300,SLOP=10;
  wrap.style.position='relative';
  const ghost=document.createElement('div'),slot=document.createElement('div'),hint=document.createElement('p'),trash=document.createElement('div');
  const ghostCanvas=document.createElement('canvas'),badge=document.createElement('span');
  ghost.className='cvGhost';ghost.append(ghostCanvas,badge);badge.className='cvBadge';
  slot.className='cvSlot';hint.className='cvHint';hint.textContent='Press and hold a movie, then drag to reorder or drop it on the bin to remove. Change posters one by one with “Per film” in the Show tab.';
  trash.className='cvTrash';trash.textContent='Drop here to remove';trash.setAttribute('aria-hidden','true');
  ghost.hidden=slot.hidden=trash.hidden=true;wrap.append(slot);wrap.after(hint);document.body.append(ghost,trash);
  let press=null,drag=null,frame=0;
  const redraw=order=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>window.drawArtwork?.(order))};
  function scale(){const r=canvas.getBoundingClientRect();return {r,k:r.width/canvas.width}}
  function cellAt(clientX,clientY){
    const {r,k}=scale(),x=(clientX-r.left)/k,y=(clientY-r.top)/k,cells=window.artworkCells||[];
    return cells.findIndex(c=>x>=c.x&&x<=c.x+c.w&&y>=c.y&&y<=c.y+c.h);
  }
  function overTrash(cx,cy){if(trash.hidden)return false;const r=trash.getBoundingClientRect();return cx>=r.left-12&&cx<=r.right+12&&cy>=r.top-12&&cy<=r.bottom+12}
  function placeSlot(index){
    const c=(window.artworkCells||[])[index];if(!c){slot.hidden=true;return}
    const {r,k}=scale(),w=wrap.getBoundingClientRect();
    Object.assign(slot.style,{left:(r.left-w.left+c.x*k)+'px',top:(r.top-w.top+c.y*k)+'px',width:c.w*k+'px',height:c.h*k+'px'});slot.hidden=false;
  }
  function liftCard(index){
    /* Cut the grabbed slot out of the current image so the card looks exactly like the film being moved. */
    const c=(window.artworkCells||[])[index],{k}=scale();if(!c)return;
    const dpr=Math.min(window.devicePixelRatio||1,3),cw=c.w*k,ch=c.h*k;
    ghostCanvas.width=Math.round(cw*dpr);ghostCanvas.height=Math.round(ch*dpr);
    ghostCanvas.style.width=cw+'px';ghostCanvas.style.height=ch+'px';
    try{ghostCanvas.getContext('2d').drawImage(canvas,c.x,c.y,c.w,c.h,0,0,ghostCanvas.width,ghostCanvas.height)}catch{}
    badge.textContent=String(index+1);
  }
  function orderFor(from,to,remove){const order=picks.slice(),[m]=order.splice(from,1);if(!remove)order.splice(to,0,m);return order}
  function moveGhost(cx,cy){ghost.style.left=cx+'px';ghost.style.top=cy+'px'}
  function begin(x,y){
    if(!press)return;const from=press.index;
    drag={from,to:from,remove:false,pointer:press.pointer};press=null;
    liftCard(from);moveGhost(x,y);ghost.hidden=false;ghost.className='cvGhost';
    requestAnimationFrame(()=>ghost.classList.add('lifted'));
    placeSlot(from);trash.hidden=false;trash.classList.remove('hot');
    canvas.classList.add('cvDragging');document.documentElement.classList.add('cvDragActive');navigator.vibrate?.(15);
  }
  function finish(commit){
    clearTimeout(press?.timer);press=null;
    if(!drag)return;const {from,to,remove}=drag;drag=null;window.cvLastDragEnd=Date.now();
    slot.hidden=trash.hidden=true;canvas.classList.remove('cvDragging');document.documentElement.classList.remove('cvDragActive');
    ghost.classList.remove('lifted');ghost.classList.add(remove&&commit?'dropDelete':'dropping');setTimeout(()=>{ghost.hidden=true;ghost.className='cvGhost'},180);
    const msg=document.getElementById('msg');
    if(commit&&remove&&from<picks.length){const [gone]=picks.splice(from,1);persist();if(msg)msg.textContent='Removed “'+gone.title+'”.';return}
    if(commit&&to>=0&&to!==from&&from<picks.length&&to<picks.length){const [moved]=picks.splice(from,1);picks.splice(to,0,moved);persist();if(msg)msg.textContent='Moved “'+moved.title+'” to #'+(to+1)+'.';return}
    redraw(picks);
  }
  canvas.addEventListener('pointerdown',e=>{
    const index=cellAt(e.clientX,e.clientY);if(index<0||index>=picks.length)return;
    const x=e.clientX,y=e.clientY;
    press={index,pointer:e.pointerId,x,y,timer:setTimeout(()=>begin(x,y),e.pointerType==='mouse'?120:HOLD)};
    try{canvas.setPointerCapture(e.pointerId)}catch{}
  });
  canvas.addEventListener('pointermove',e=>{
    if(press&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>SLOP){clearTimeout(press.timer);press=null;return}
    if(!drag||e.pointerId!==drag.pointer)return;
    e.preventDefault();moveGhost(e.clientX,e.clientY);
    const remove=overTrash(e.clientX,e.clientY);
    if(remove!==drag.remove){drag.remove=remove;trash.classList.toggle('hot',remove);ghost.classList.toggle('deleting',remove);badge.textContent=remove?'×':String(drag.to+1);navigator.vibrate?.(remove?20:0);
      if(remove){slot.hidden=true;redraw(orderFor(drag.from,drag.to,true))}else{placeSlot(drag.to);redraw(orderFor(drag.from,drag.to,false))}}
    if(remove)return;
    const to=cellAt(e.clientX,e.clientY);
    if(to>=0&&to<picks.length&&to!==drag.to){drag.to=to;placeSlot(to);badge.textContent=String(to+1);redraw(orderFor(drag.from,to,false));navigator.vibrate?.(8)}
  });
  canvas.addEventListener('pointerup',()=>finish(true));
  canvas.addEventListener('pointercancel',()=>finish(false));
  /* iOS: once a drag has started, stop the page from scrolling under the finger. */
  canvas.addEventListener('touchmove',e=>{if(drag)e.preventDefault()},{passive:false});
  canvas.addEventListener('contextmenu',e=>{if(press||drag)e.preventDefault()});
})();
