/* My Best 10: make the long-press reorder discoverable.
   Draws a blinking (on/off) thin dashed frame over each film slot of the preview plus a small "編集" label.
   Display-only DOM overlay (never part of the exported image); it stays visible; it is only hidden while a drag is in progress. */
(function(){
  const canvas=document.getElementById('artCanvas'),wrap=document.getElementById('art');
  if(!canvas||!wrap)return;
  const style=document.createElement('style');
  style.textContent='.cvEditHint{position:absolute;inset:0;pointer-events:none;z-index:3}'
   +'.cvEditHint i,.cvEditHint em{position:absolute;box-sizing:border-box;border:1px dashed #b18e60;border-radius:8px;background:rgba(177,142,96,.06);animation:cvEditBlink 4.8s ease-in-out infinite}'
   +'.cvEditHint b{position:absolute;transform:translate(-50%,-50%);padding:4px 8px;border-radius:999px;background:#1a1a1a;color:#fff;font:700 12px/1.4 system-ui,sans-serif;white-space:nowrap;box-shadow:0 2px 8px #0005}'
   +'@keyframes cvEditBlink{0%,100%{opacity:1}50%{opacity:.08}}'
   +'@media(prefers-reduced-motion:reduce){.cvEditHint i,.cvEditHint em{animation:none;opacity:1}}';
  document.head.append(style);
  const layer=document.createElement('div');layer.className='cvEditHint';layer.setAttribute('aria-hidden','true');
  wrap.style.position='relative';wrap.append(layer);
  let last='',timer=0;
  function paint(){
    /* Another script may rebuild #art; put the overlay back instead of silently losing it. */
    if(!layer.isConnected){wrap.append(layer);last=''}
    const count=typeof picks!=='undefined'&&Array.isArray(picks)?picks.length:10,guide=document.querySelector('.cvHint');
    /* Nothing picked yet: no frames, no label, no usage text. */
    if(guide)guide.hidden=!count;
    if(!count){if(layer.firstChild)layer.replaceChildren();last='';return}
    const cells=(window.artworkCells||[]).slice(0,count),r=canvas.getBoundingClientRect(),w=wrap.getBoundingClientRect();
    /* A transient empty state (canvas swapped for a thumbnail, hidden while empty) keeps the last frames. */
    if(!cells.length||!r.width)return;
    const head=window.artworkHeaderBottom||0,text=window.artworkHeadingBox,sig=JSON.stringify([cells,head,text,Math.round(r.width),Math.round(r.left-w.left),Math.round(r.top-w.top)]);
    if(sig===last)return;last=sig;layer.replaceChildren();
    const k=r.width/canvas.width,ox=r.left-w.left,oy=r.top-w.top;
    /* The heading (title and note) is editable too: frame it the same way. */
    if(text&&text.right>text.left){const f=document.createElement('em');f.className='cvHeadFrame';Object.assign(f.style,{left:ox+(text.left-20)*k+'px',top:oy+(text.top-14)*k+'px',width:(text.right-text.left+40)*k+'px',height:(text.bottom-text.top+28)*k+'px'});layer.append(f)}
    cells.forEach(c=>{const f=document.createElement('i');Object.assign(f.style,{left:ox+c.x*k+2+'px',top:oy+c.y*k+2+'px',width:c.w*k-4+'px',height:c.h*k-4+'px'});layer.append(f)});
    const first=cells[0],tag=document.createElement('b');tag.textContent='✎ Hold to edit or reorder';
    Object.assign(tag.style,{left:ox+(first.x+first.w/2)*k+'px',top:oy+first.y*k+2+'px'});layer.append(tag);
  }
  /* Hide the frames only while a drag is in progress; they come back as soon as it ends. */
  const observer=new MutationObserver(()=>{layer.style.visibility=canvas.classList.contains('cvDragging')?'hidden':''});
  observer.observe(canvas,{attributes:true,attributeFilter:['class']});
  /* Re-check every frame for a moment after any control is used, so the frames follow a layout change at once instead of on the next 400 ms poll. */
  let burstId=0;
  const follow=()=>{const id=++burstId;let n=0;const tick=()=>{if(id!==burstId)return;paint();if(++n<45)requestAnimationFrame(tick)};requestAnimationFrame(tick)};
  ['click','change','input','pointerup'].forEach(t=>document.addEventListener(t,follow,true));
  timer=setInterval(paint,400);paint();
})();
