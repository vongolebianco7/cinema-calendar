/* My Best 10: style dock directly under the preview image.
   Tabs (テンプレート / フォント / レイアウト / 表示) with horizontal choices, so the look can be changed
   while watching the image. It drives the existing controls (#theme buttons, #fontStyle, #layout,
   #artworkTitleMode, #showMyRating), which stay in the DOM but are hidden.
   Template thumbnails are the user's own ranking rendered in each template. */
(function(){
  const art=document.getElementById('art');
  if(!art)return;
  const dock=document.createElement('section');dock.className='styleDock';dock.setAttribute('aria-label','Change the design');
  const TABS=[['layout','Layout'],['template','Template'],['display','Show'],['font','Font']];
  dock.innerHTML='<div class="sdTabs" role="tablist">'+TABS.map(([k,l],i)=>'<button type="button" role="tab" class="sdTab'+(i?'':' on')+'" data-tab="'+k+'" aria-selected="'+(i?'false':'true')+'">'+l+'</button>').join('')+'</div><div class="sdRail" role="tabpanel"></div>';
  const hint=art.nextElementSibling&&art.nextElementSibling.classList.contains('cvHint')?art.nextElementSibling:art;
  /* Editing controls sit directly under the preview; save/share comes after them. */
  hint.after(dock);
  const rail=dock.querySelector('.sdRail');let tab='layout',thumbTimer=0,thumbSeq=0,thumbSig='';const thumbCache=new Map();/* theme -> canvas, reused so a repaint never blanks the thumbnails */
  const $=id=>document.getElementById(id);
  const SAVED='cinemap-en-my-saved-list';
  /* The save/load buttons left with the middle edit area, so design settings are saved on every change
     (same snapshot format as before) and restored when the page opens. */
  function saveSettings(){try{if(typeof snapshot==='function')localStorage.setItem(SAVED,JSON.stringify(snapshot()))}catch{}}
  function restoreSettings(){
    let s=null;try{s=JSON.parse(localStorage.getItem(SAVED)||'null')}catch{}
    if(!s||typeof s!=='object')return;
    const mode=$('artworkTitleMode'),plang=$('artworkPosterLang'),rk=$('showRank'),layout=$('layout'),format=$('format'),theme=$('theme');
    if(rk&&typeof s.showRank==='boolean')rk.checked=s.showRank;
    if(plang&&[...plang.options].some(o=>o.value===s.artworkPosterLang))plang.value=s.artworkPosterLang;
    if(mode&&[...mode.options].some(o=>o.value===s.artworkTitleMode))mode.value=s.artworkTitleMode;
    if(layout&&[...layout.options].some(o=>o.value===s.layout))layout.value=s.layout;
    if(format)format.value='portrait';
    let cinemaSaved=false;try{cinemaSaved=!!localStorage.getItem('cinemap-my-cinema-theme')}catch{}
    if(theme&&!cinemaSaved&&/^(minimal|noir|christmas|cinema-projector|cinema-theater|cinema-archive)$/.test(String(s.theme||''))){theme.value=s.theme;if(typeof syncThemeChoices==='function')syncThemeChoices()}
    window.render?.();
  }
  restoreSettings();
  const fire=el=>{el.dispatchEvent(new Event('change',{bubbles:true}));window.render?.()};
  function themeButtons(){return [...document.querySelectorAll('#themeChoices button[data-theme]')].filter(b=>getComputedStyle(b).display!=='none')}
  function choice(label,active,onPick,extra,single){
    const b=document.createElement('button');b.type='button';b.className='sdChoice'+(active?' on':'');b.setAttribute('aria-pressed',active?'true':'false');
    if(extra)b.append(extra);const t=document.createElement('span');t.className='sdLabel';t.textContent=label;b.append(t);
    b.onclick=()=>{onPick();saveSettings();if(single){(b.closest('.sdGroup')||rail).querySelectorAll('.sdChoice').forEach(x=>{const on=x===b;x.classList.toggle('on',on);x.setAttribute('aria-pressed',on?'true':'false')})}else paint()};return b;
  }
  const scrollByTab={};
  function paint(){
    const prev=rail.dataset.tab;if(prev)scrollByTab[prev]=rail.scrollLeft;
    rail.replaceChildren();rail.dataset.tab=tab;
    dock.querySelectorAll('.sdTab').forEach(t=>{const on=t.dataset.tab===tab;t.classList.toggle('on',on);t.setAttribute('aria-selected',on?'true':'false')});
    if(tab==='template'){
      const current=$('theme')?.value;
      themeButtons().forEach(btn=>{
        let thumb=thumbCache.get(btn.dataset.theme);if(!thumb){thumb=document.createElement('canvas');thumb.className='sdThumb';thumb.width=160;thumb.height=200;thumb.dataset.theme=btn.dataset.theme;thumbCache.set(btn.dataset.theme,thumb)}
        const name=[...btn.querySelectorAll('b')].map(b=>b.textContent.trim()).find(t=>t.length>2)||btn.dataset.theme;
        const card=choice(name,btn.dataset.theme===current,()=>btn.click(),thumb,true);if(btn.dataset.badge){const badge=document.createElement('span');badge.className='sdBadge';badge.textContent=btn.dataset.badge;card.append(badge)}rail.append(card);
      });
      scheduleThumbs();
    }else if(tab==='font'){
      const select=$('fontStyle');if(!select)return;
      const fonts=typeof artFonts!=='undefined'?artFonts:{};
      [...select.options].forEach(o=>{
        const sample=document.createElement('span');sample.className='sdFontSample';sample.textContent='Aa Film';
        const f=fonts[o.value];if(f){sample.style.fontFamily=f.title;sample.style.fontWeight=String(f.titleWeight||500)}
        rail.append(choice(o.textContent,select.value===o.value,()=>{select.value=o.value;fire(select)},sample,true));
      });
    }else if(tab==='layout'){
      const select=$('layout');if(!select)return;
      [...select.options].forEach(o=>{
        const icon=document.createElement('span');icon.className='sdLayoutIcon '+({double:'two',mosaic:'mos',tiers:'tier'}[o.value]||'one');icon.innerHTML='<i></i>'.repeat(10)+(/mosaic|tiers/.test(o.value)?'<b></b>':'');
        rail.append(choice(o.textContent,select.value===o.value,()=>{select.value=o.value;fire(select)},icon,true));
      });
    }else{
      /* Display tab: every setting is a labelled two-way row, all visible at once (no sideways scrolling). */
      const group=(label,opts)=>{
        const row=document.createElement('div');row.className='sdGroup';
        const t=document.createElement('span');t.className='sdGroupLabel';t.textContent=label;row.append(t);
        opts.forEach(([text,on,pick])=>row.append(choice(text,on,pick,null,true)));rail.append(row);
      };
      const sel=(id,label,names)=>{const el=$(id);if(!el)return;group(label,[...el.options].map((o,i)=>[names[i]||o.textContent,el.value===o.value,()=>{el.value=o.value;fire(el)}]))};
      const flag=(id,label)=>{const el=$(id);if(!el)return;group(label,[['Show',el.checked,()=>{el.checked=true;fire(el)}],['Hide',!el.checked,()=>{el.checked=false;fire(el)}]])};
      sel('artworkTitleMode','Title',['English','Original']);
      {const el=$('artworkPosterLang'),api=window.CinelvaPosterPick;
        if(el&&api){const each=api.isOn(),en=el.value===el.options[1]?.value;
          group('Poster',[['All JP',!each&&!en,()=>{api.setEach(false);el.value=el.options[0].value;fire(el)}],['All EN',!each&&en,()=>{api.setEach(false);el.value=el.options[1].value;fire(el)}],['Per film',each,()=>api.setEach(true)]])}
        else sel('artworkPosterLang','Poster',['Japanese','English'])}
      flag('showRank','Rank');
      flag('showMyRating','My rating');
    }
    if(tab in scrollByTab)rail.scrollLeft=scrollByTab[tab];
    else if(tab!=='template'){const on=rail.querySelector('.sdChoice.on');if(on)rail.scrollLeft=Math.max(0,on.offsetLeft-rail.clientWidth/2+on.offsetWidth/2)}/* templates start at the left edge so the cinema templates come first */
  }
  /* Render each template off-screen with the current ranking. drawArtwork draws into #artCanvas, so the
     real canvas is swapped out for an off-screen one for each thumbnail, then the real image is redrawn. */
  /* Thumbnails depend on the ranking and the non-template settings, not on which template is selected. */
  function thumbSignature(){
    try{return JSON.stringify([typeof picks!=='undefined'?picks:null,['layout','fontStyle','artworkTitleMode','artworkPosterLang','title'].map(id=>$(id)?.value),!!$('showMyRating')?.checked,!!$('showRank')?.checked])}catch{return String(Math.random())}
  }
  function scheduleThumbs(){
    clearTimeout(thumbTimer);
    thumbTimer=setTimeout(()=>{
      const sig=thumbSignature();
      const missing=visibleThumbs().some(c=>!c.dataset.drawn);
      if(sig===thumbSig&&!missing)return;
      renderThumbs(sig);
    },250);
  }
  /* Each thumbnail is a full-size render, so draw only those on screen (plus one card ahead); scrolling draws the rest. */
  function visibleThumbs(){
    const box=rail.getBoundingClientRect();
    return [...rail.querySelectorAll('canvas.sdThumb')].filter(c=>{const r=c.getBoundingClientRect();return r.right>box.left-r.width&&r.left<box.right+r.width});
  }
  function renderThumbs(sig){
    if(tab!=='template'||typeof window.drawArtwork!=='function'||typeof picks==='undefined')return;
    if(sig!==thumbSig)for(const c of thumbCache.values())delete c.dataset.drawn;
    thumbSig=sig;
    const seq=++thumbSeq,thumbs=visibleThumbs().filter(c=>!c.dataset.drawn),real=$('artCanvas'),themeInput=$('theme');
    if(!real||!themeInput||!thumbs.length)return;
    const original=themeInput.value,keep={cells:window.artworkCells,header:window.artworkHeaderBottom,heading:window.artworkHeadingBox};
    const work=document.createElement('canvas');work.width=1600;work.height=2000;work.style.display='none';
    let i=0;
    const step=()=>{
      if(seq!==thumbSeq||tab!=='template'){restore();return}
      if(i>=thumbs.length){restore();return}
      const thumb=thumbs[i++];
      real.id='artCanvasReal';work.id='artCanvas';document.body.append(work);
      try{themeInput.value=thumb.dataset.theme;window.__artThumbDraw=true;window.drawArtwork(picks);thumb.getContext('2d').drawImage(work,0,0,thumb.width,thumb.height);thumb.dataset.drawn='1'}catch{}
      finally{work.remove();work.id='';real.id='artCanvas';themeInput.value=original;window.__artThumbDraw=false}
      requestAnimationFrame(step);
    };
    let restored=false;
    function restore(){if(restored)return;restored=true;window.artworkCells=keep.cells;window.artworkHeaderBottom=keep.header;window.artworkHeadingBox=keep.heading;try{window.drawArtwork(picks)}catch{}}
    requestAnimationFrame(step);
  }
  rail.addEventListener('scroll',()=>{if(tab==='template')scheduleThumbs()},{passive:true});
  dock.querySelector('.sdTabs').addEventListener('click',e=>{const t=e.target.closest('.sdTab');if(!t)return;tab=t.dataset.tab;paint()});
  /* Refresh thumbnails when the ranking changes (the hidden list re-renders on every change). */
  const list=$('list');if(list&&window.MutationObserver)new MutationObserver(()=>{if(tab==='template')scheduleThumbs()}).observe(list,{childList:true});
  /* Theme buttons for cinema templates are added by another script; paint once they exist. */
  const paintKey=()=>[tab,themeButtons().map(b=>b.dataset.theme).join(','),$('theme')?.value,$('fontStyle')?.value,$('layout')?.value].join('|');
  let lastKey='';const paintIfChanged=()=>{const k=paintKey();if(k===lastKey&&rail.childElementCount)return;lastKey=k;paint()};
  setTimeout(paintIfChanged,0);setTimeout(paintIfChanged,800);
  window.addEventListener('load',()=>setTimeout(paintIfChanged,100));
})();
