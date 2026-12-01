/* My Best 10: long-press a film on the preview image, drag it to another slot, release to reorder.
   A normal swipe still scrolls the page. Uses window.artworkCells (canvas coordinates) from drawArtwork,
   and the page-level `picks` / `persist()`. */
(function(){
  const canvas=document.getElementById('artCanvas'),wrap=document.getElementById('art');
  if(!canvas||!wrap)return;
  const HOLD=300,SLOP=10;
  wrap.style.position='relative';
  const ghost=document.createElement('div'),target=document.createElement('div'),hint=document.createElement('p');
  ghost.className='cvGhost';target.className='cvTarget';hint.className='cvHint';hint.textContent='画像の作品を長押しして、ドラッグで順位を入れ替え・下のゴミ箱で削除';
  const trash=document.createElement('div');trash.className='cvTrash';trash.textContent='ここで離すと削除';trash.setAttribute('aria-hidden','true');
  ghost.hidden=target.hidden=trash.hidden=true;wrap.append(target,ghost);wrap.after(hint);document.body.append(trash);
  function overTrash(cx,cy){if(trash.hidden)return false;const r=trash.getBoundingClientRect();return cx>=r.left&&cx<=r.right&&cy>=r.top&&cy<=r.bottom}
  let press=null,drag=null;
  function cellAt(clientX,clientY){
    const r=canvas.getBoundingClientRect(),sx=canvas.width/r.width,sy=canvas.height/r.height;
    const x=(clientX-r.left)*sx,y=(clientY-r.top)*sy,cells=window.artworkCells||[];
    return cells.findIndex(c=>x>=c.x&&x<=c.x+c.w&&y>=c.y&&y<=c.y+c.h);
  }
  function place(el,index){
    const c=(window.artworkCells||[])[index];if(!c){el.hidden=true;return}
    const r=canvas.getBoundingClientRect(),w=wrap.getBoundingClientRect(),k=r.width/canvas.width;
    Object.assign(el.style,{left:(r.left-w.left+c.x*k)+'px',top:(r.top-w.top+c.y*k)+'px',width:c.w*k+'px',height:c.h*k+'px'});el.hidden=false;
  }
  function begin(){
    if(!press)return;const from=press.index;
    drag={from,to:from,pointer:press.pointer};press=null;
    const film=picks[from];ghost.textContent=(from+1)+'. '+(film?.title||'');
    place(target,from);ghost.hidden=false;moveGhost(drag.lastX??0,drag.lastY??0);
    canvas.classList.add('cvDragging');trash.hidden=false;trash.classList.remove('hot');navigator.vibrate?.(15);
  }
  function moveGhost(cx,cy){const w=wrap.getBoundingClientRect();ghost.style.left=(cx-w.left)+'px';ghost.style.top=(cy-w.top)+'px'}
  function finish(commit){
    clearTimeout(press?.timer);press=null;
    if(!drag)return;const {from,to,remove}=drag;drag=null;
    ghost.hidden=target.hidden=trash.hidden=true;canvas.classList.remove('cvDragging');
    if(commit&&remove&&from<picks.length){
      const [gone]=picks.splice(from,1);persist();
      const msg=document.getElementById('msg');if(msg)msg.textContent='「'+gone.title+'」を削除しました。';
      return;
    }
    if(commit&&to>=0&&to!==from&&from<picks.length&&to<picks.length){
      const [moved]=picks.splice(from,1);picks.splice(to,0,moved);persist();
      const msg=document.getElementById('msg');if(msg)msg.textContent='「'+moved.title+'」を'+(to+1)+'位に移動しました。';
    }
  }
  canvas.addEventListener('pointerdown',e=>{
    const index=cellAt(e.clientX,e.clientY);if(index<0||index>=picks.length)return;
    press={index,pointer:e.pointerId,x:e.clientX,y:e.clientY,timer:setTimeout(()=>{if(press){const p=press;begin();if(drag){drag.lastX=p.x;drag.lastY=p.y;moveGhost(p.x,p.y)}}},e.pointerType==='mouse'?120:HOLD)};
    try{canvas.setPointerCapture(e.pointerId)}catch{}
  });
  canvas.addEventListener('pointermove',e=>{
    if(press&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>SLOP){clearTimeout(press.timer);press=null;return}
    if(!drag||e.pointerId!==drag.pointer)return;
    e.preventDefault();moveGhost(e.clientX,e.clientY);
    drag.remove=overTrash(e.clientX,e.clientY);trash.classList.toggle('hot',drag.remove);
    if(drag.remove){target.hidden=true;return}
    const to=cellAt(e.clientX,e.clientY);if(to>=0&&to<picks.length){drag.to=to;place(target,to)}
  });
  canvas.addEventListener('pointerup',()=>finish(true));
  canvas.addEventListener('pointercancel',()=>finish(false));
  /* iOS: once a drag has started, stop the page from scrolling under the finger. */
  canvas.addEventListener('touchmove',e=>{if(drag)e.preventDefault()},{passive:false});
  canvas.addEventListener('contextmenu',e=>{if(press||drag)e.preventDefault()});
})();
