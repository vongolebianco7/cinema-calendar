/* My Best 10: after turning on 「個別」 in the ポスター row of the 表示 tab, a small JP / EN chip sits on each poster of the preview image; one tap switches that film's poster
   between the Japanese and the English release. The chips are page overlays, never part of the saved image.
   The choice lives on the pick (`posterLang`: 'en' | 'ja'); without one, a film follows the page-level ポスター setting.
   Films with no English poster on TMDB get no chip. */
(function(){
  const canvas=document.getElementById('artCanvas'),wrap=document.getElementById('art');
  if(!canvas||!wrap)return;
  const layer=document.createElement('div');layer.className='ppLayer';wrap.append(layer);
  let sig='',on=false;
  window.CinelvaPosterPick={isOn:()=>on,toggle(){on=!on;sig='';sync();return on}};
  function globalLang(){return document.getElementById('artworkPosterLang')?.value==='english'?'en':'ja'}
  function current(m){return m.posterLang==='en'||m.posterLang==='ja'?m.posterLang:globalLang()}
  function toggle(i){
    const m=picks[i];if(!m)return;const next=current(m)==='en'?'ja':'en';
    m.posterLang=next;persist();navigator.vibrate?.(8);
    const msg=document.getElementById('msg');if(msg)msg.textContent='「'+m.title+'」のポスターを'+(next==='en'?'英語版':'日本語版')+'にしました。';
  }
  function sync(){
    const cells=window.artworkCells||[],r=canvas.getBoundingClientRect(),w=wrap.getBoundingClientRect();
    const api=window.CinelvaPosterLang;
    const state=picks.map(m=>{const en=api?api.get(m):'';return current(m)+(en?'+':api?.known?.(m)?'-':'?')}).join(',');
    const next=[r.left|0,r.top|0,r.width|0,state,cells.map(c=>[c.x,c.y,c.w,c.h].join(':')).join('|')].join('/');
    if(next===sig)return;sig=next;
    layer.textContent='';
    if(!on||!r.width||wrap.classList.contains('isEmpty'))return;
    const k=r.width/canvas.width;
    picks.forEach((m,i)=>{
      const c=cells[i];if(!c)return;
      const en=api?api.get(m):'';
      if(!en&&current(m)!=='en')return;        /* no English poster (or still unknown): no chip */
      const b=document.createElement('button');b.type='button';b.className='ppChip';
      b.textContent=current(m)==='en'?'EN':'JP';b.setAttribute('aria-label',(i+1)+'位のポスターを'+(current(m)==='en'?'日本語版':'英語版')+'に切り替え');
      b.style.left=(r.left-w.left+(c.x+c.w)*k-4)+'px';b.style.top=(r.top-w.top+(c.y+c.h)*k-4)+"px";
      [['background','rgba(20,18,15,.82)'],['color','#fff'],['border','1px solid rgba(255,255,255,.8)'],['padding','0 8px']].forEach(([k,v])=>b.style.setProperty(k,v,'important'));b.onclick=e=>{e.stopPropagation();toggle(i)};
      layer.append(b);
    });
  }
  /* The page-level ポスター setting means "all films": choosing it clears the per-film choices so both controls agree. */
  document.addEventListener('change',e=>{if(e.target?.id!=='artworkPosterLang')return;if(picks.some(m=>m.posterLang)){picks.forEach(m=>{delete m.posterLang});persist()}sig=''});
  /* Tapping anywhere outside the posters (and the 個別 button) turns the chips off again. */
  document.addEventListener('click',e=>{
    if(!on)return;const t=e.target;
    if(t.closest?.('.ppChip,[aria-label="ポスターを作品ごとに変更"]'))return;
    if(t===canvas){const r=canvas.getBoundingClientRect(),k=canvas.width/r.width,x=(e.clientX-r.left)*k,y=(e.clientY-r.top)*k;
      if((window.artworkCells||[]).slice(0,picks.length).some(c=>x>=c.x&&x<=c.x+c.w&&y>=c.y&&y<=c.y+c.h))return}
    on=false;sig='';sync();
    document.querySelectorAll('[aria-label="ポスターを作品ごとに変更"]').forEach(b=>{b.classList.remove('on');b.setAttribute('aria-pressed','false')});
  });
  setInterval(sync,250);window.addEventListener('resize',()=>{sig=''});
})();
