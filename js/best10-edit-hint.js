/* My Best 10: make the long-press reorder discoverable.
   Draws a pulsing dashed frame over each film slot of the preview plus a small "編集" label.
   Display-only DOM overlay (never part of the exported image); it stops (for this visit) once a drag has been completed. */
(function(){
  const canvas=document.getElementById('artCanvas'),wrap=document.getElementById('art');
  if(!canvas||!wrap)return;
  const style=document.createElement('style');
  style.textContent='.cvEditHint{position:absolute;inset:0;pointer-events:none;z-index:3}'
   +'.cvEditHint i{position:absolute;box-sizing:border-box;border:2px dashed #b18e60;border-radius:8px;background:rgba(177,142,96,.06);animation:cvEditBlink 1.5s ease-in-out infinite}'
   +'.cvEditHint b{position:absolute;transform:translate(-50%,-50%);padding:3px 10px;border-radius:999px;background:#1a1a1a;color:#fff;font:700 12px/1.4 system-ui,sans-serif;white-space:nowrap;box-shadow:0 2px 8px #0005}'
   +'@keyframes cvEditBlink{0%,100%{opacity:.55}50%{opacity:1}}'
   +'@media(prefers-reduced-motion:reduce){.cvEditHint i{animation:none;opacity:.8}}';
  document.head.append(style);
  const layer=document.createElement('div');layer.className='cvEditHint';layer.setAttribute('aria-hidden','true');
  wrap.style.position='relative';wrap.append(layer);
  let last='',timer=0;
  function stop(){clearInterval(timer);layer.remove();observer.disconnect()}
  function paint(){
    /* Another script may rebuild #art; put the overlay back instead of silently losing it. */
    if(!layer.isConnected){wrap.append(layer);last=''}
    const cells=(window.artworkCells||[]).slice(0,typeof picks!=='undefined'&&Array.isArray(picks)?picks.length:10),r=canvas.getBoundingClientRect(),w=wrap.getBoundingClientRect();
    /* A transient empty state (canvas swapped for a thumbnail, hidden while empty) keeps the last frames. */
    if(!cells.length||!r.width)return;
    const sig=JSON.stringify([cells,Math.round(r.width),Math.round(r.left-w.left),Math.round(r.top-w.top)]);
    if(sig===last)return;last=sig;layer.replaceChildren();
    const k=r.width/canvas.width,ox=r.left-w.left,oy=r.top-w.top;
    cells.forEach(c=>{const f=document.createElement('i');Object.assign(f.style,{left:ox+c.x*k+2+'px',top:oy+c.y*k+2+'px',width:c.w*k-4+'px',height:c.h*k-4+'px'});layer.append(f)});
    const first=cells[0],tag=document.createElement('b');tag.textContent='✎ 長押しで編集・並べ替え';
    Object.assign(tag.style,{left:ox+(first.x+first.w/2)*k+'px',top:oy+first.y*k+2+'px'});layer.append(tag);
  }
  /* Only a finished drag proves the visitor found the gesture; an accidental long press must not hide the hint. */
  let dragging=false;
  const observer=new MutationObserver(()=>{const now=canvas.classList.contains('cvDragging');if(dragging&&!now)stop();dragging=now});
  observer.observe(canvas,{attributes:true,attributeFilter:['class']});
  timer=setInterval(paint,400);paint();
})();
