/* My Best 10: tap the title area of the preview image to edit the title and the optional note.
   Writes the existing #title / #sub inputs (read by drawArtwork) and remembers them on this device. */
(function(){
  const canvas=document.getElementById('artCanvas'),wrap=document.getElementById('art'),title=document.getElementById('title'),sub=document.getElementById('sub');
  if(!canvas||!wrap||!title||!sub)return;
  const KEY='cinelva-best10-heading-v1';
  try{const saved=JSON.parse(localStorage.getItem(KEY)||'null');if(saved&&typeof saved.title==='string'){/* The old default all-time title was replaced; carry saved headings over to the new one. */const legacy=/^私の?オールタイムベスト/.test(saved.title.trim())||/^私の\d{4}年ベスト10$/.test(saved.title.trim())||/^(\d{4} BEST 10|ALL-TIME BEST 10)$/.test(saved.title.trim());title.value=(legacy?(saved.title.match(/\d{4}/)?.[0]?'My Best 10 of '+saved.title.match(/\d{4}/)[0]:'My All-Time Best 10'):saved.title).slice(0,45);sub.value=String(saved.sub||'').slice(0,60);window.render?.()}}catch{}
  const save=()=>{try{localStorage.setItem(KEY,JSON.stringify({title:title.value,sub:sub.value}))}catch{}};
  window.CinelvaBest10Heading={save};
  const panel=document.createElement('form');panel.className='ttEdit';panel.hidden=true;panel.setAttribute('aria-label','Edit title');
  panel.innerHTML='<label>Title<input name="t" maxlength="45" enterkeyhint="done" autocomplete="off"></label><label>Note (optional)<input name="s" maxlength="60" enterkeyhint="done" autocomplete="off" placeholder="e.g. What a year for movies"></label><div class="ttActions"><button type="button" class="ttCancel">Cancel</button><button type="submit" class="ttOk">Done</button></div>';
  wrap.append(panel);
  const tip=document.createElement('div');tip.className='ttTap';tip.textContent='✎ Edit';tip.setAttribute('aria-hidden','true');wrap.append(tip);
  function headerRect(){const r=canvas.getBoundingClientRect(),k=r.width/canvas.width,bottom=(window.artworkHeaderBottom||300)*k;return {r,bottom}}
  function placeTip(){const {r}=headerRect(),w=wrap.getBoundingClientRect();tip.style.top=(r.top-w.top+8)+'px'}
  function open(){
    panel.t.value=title.value;panel.s.value=sub.value;panel.hidden=false;tip.hidden=true;
    const {r}=headerRect(),w=wrap.getBoundingClientRect();panel.style.top=(r.top-w.top+8)+'px';
    setTimeout(()=>{panel.t.focus();panel.t.select()},30);
  }
  function close(){panel.hidden=true;tip.hidden=false}
  panel.addEventListener('submit',e=>{e.preventDefault();title.value=panel.t.value.trim()||title.value;sub.value=panel.s.value.trim();save();close();window.render?.();const msg=document.getElementById('msg');if(msg)msg.textContent='Title updated.'});
  panel.querySelector('.ttCancel').onclick=close;
  canvas.addEventListener('click',e=>{if(Date.now()-(window.cvLastDragEnd||0)<500)return;const {r,bottom}=headerRect();if(e.clientY-r.top<=bottom&&panel.hidden)open()});

  /* Empty state: no 10-poster canvas full of blank space; show a compact note until the first film is chosen. */
  const countEl=document.getElementById('count');
  function syncEmpty(){const empty=!!countEl&&/^\s*0\s*\//.test(countEl.textContent||'');wrap.classList.toggle('isEmpty',empty);tip.hidden=empty||!panel.hidden;if(!empty)placeTip()}
  if(countEl){new MutationObserver(syncEmpty).observe(countEl,{childList:true,characterData:true,subtree:true});syncEmpty()}
  new ResizeObserver(placeTip).observe(canvas);window.addEventListener('load',placeTip);window.addEventListener('resize',placeTip);setTimeout(placeTip,500);
})();
