/* My Best 10: drag-to-reorder by the ⋮⋮ handle (touch and mouse).
   Reorders the page-level `picks` array and calls `persist()`; ↑↓× buttons keep working. */
(function(){
  const list=document.getElementById('list');
  if(!list)return;
  let drag=null;
  function rows(){return [...list.querySelectorAll(':scope>.item')]}
  function end(commit){
    if(!drag)return;
    const {row,from,to}=drag;drag=null;
    rows().forEach(r=>{r.style.transform='';r.classList.remove('dragging')});
    if(commit&&to!==from&&from>=0&&to>=0){
      const [moved]=picks.splice(from,1);picks.splice(to,0,moved);persist();
      const msg=document.getElementById('msg');if(msg)msg.textContent='Moved “'+moved.title+'” to #'+(to+1)+'.';
    }
    void row;
  }
  list.addEventListener('pointerdown',event=>{
    const handle=event.target.closest('.rkHandle');if(!handle)return;
    const row=handle.closest('.item');const all=rows(),from=all.indexOf(row);if(from<0)return;
    event.preventDefault();
    const rects=all.map(r=>r.getBoundingClientRect());
    drag={row,from,to:from,startY:event.clientY,rects,pointer:event.pointerId};
    row.classList.add('dragging');
    try{handle.setPointerCapture(event.pointerId)}catch{}
  });
  list.addEventListener('pointermove',event=>{
    if(!drag||event.pointerId!==drag.pointer)return;
    event.preventDefault();
    const dy=event.clientY-drag.startY,all=rows(),{rects,from}=drag;
    drag.row.style.transform='translateY('+dy+'px)';
    const center=rects[from].top+rects[from].height/2+dy;
    let to=from;
    for(let i=0;i<rects.length;i++){const mid=rects[i].top+rects[i].height/2;if(i<from&&center<mid){to=i;break}if(i>from&&center>mid)to=i}
    drag.to=to;
    const step=rects[from].height+6;
    all.forEach((r,i)=>{if(i===from)return;let shift=0;if(from<to&&i>from&&i<=to)shift=-step;if(to<from&&i>=to&&i<from)shift=step;r.style.transform=shift?'translateY('+shift+'px)':''});
  });
  list.addEventListener('pointerup',()=>end(true));
  list.addEventListener('pointercancel',()=>end(false));
})();
