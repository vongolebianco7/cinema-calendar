/* My Best 10: tap a film on the preview image to choose its poster per film (Japanese / English release).
   The choice lives on the pick itself (`posterLang`: 'en' | 'ja'), so it is saved with the list.
   Without a choice, the film follows the page-level ポスター setting. English needs a TMDB English poster. */
(function(){
  const canvas=document.getElementById('artCanvas'),wrap=document.getElementById('art');
  if(!canvas||!wrap)return;
  const sheet=document.createElement('div');sheet.className='ppSheet';sheet.hidden=true;
  sheet.setAttribute('role','dialog');sheet.setAttribute('aria-label','ポスターの切り替え');
  sheet.innerHTML='<p class="ppTitle"></p><div class="ppRow"><button type="button" data-lang="ja">日本語版</button><button type="button" data-lang="en">英語版</button></div><p class="ppNote"></p><button type="button" class="ppClose">閉じる</button>';
  document.body.append(sheet);
  const titleEl=sheet.querySelector('.ppTitle'),note=sheet.querySelector('.ppNote'),btnJa=sheet.querySelector('[data-lang=ja]'),btnEn=sheet.querySelector('[data-lang=en]');
  let index=-1,token=0;
  function globalLang(){return document.getElementById('artworkPosterLang')?.value==='english'?'en':'ja'}
  function current(m){return m.posterLang==='en'||m.posterLang==='ja'?m.posterLang:globalLang()}
  function mark(m){const c=current(m);btnJa.classList.toggle('on',c==='ja');btnEn.classList.toggle('on',c==='en')}
  function whenKnown(m){
    const api=window.CinelvaPosterLang;if(!api)return Promise.resolve('');
    const first=api.get(m);if(first)return Promise.resolve(first);
    return new Promise(res=>{let n=0;const t=setInterval(()=>{const p=api.get(m);n++;if(p||api.known?.(m)||n>32){clearInterval(t);res(p||'')}},200)});
  }
  async function open(i){
    const m=picks[i];if(!m)return;index=i;const mine=++token;
    titleEl.textContent=(i+1)+'位　'+m.title;mark(m);
    btnEn.disabled=true;btnEn.textContent='英語版（確認中）';note.textContent='';sheet.hidden=false;
    const en=await whenKnown(m);if(mine!==token)return;
    btnEn.textContent='英語版';
    if(en){btnEn.disabled=false}else{btnEn.disabled=true;btnEn.textContent='英語版なし';note.textContent='この作品は、英語版のポスターが見つかりませんでした。'}
  }
  function close(){sheet.hidden=true;index=-1;token++}
  function choose(lang){
    const m=picks[index];if(!m)return;
    m.posterLang=lang;persist();mark(m);
    const msg=document.getElementById('msg');if(msg)msg.textContent='「'+m.title+'」のポスターを'+(lang==='en'?'英語版':'日本語版')+'にしました。';
    close();
  }
  btnJa.onclick=()=>choose('ja');btnEn.onclick=()=>{if(!btnEn.disabled)choose('en')};
  sheet.querySelector('.ppClose').onclick=close;
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!sheet.hidden)close()});
  function cellAt(cx,cy){
    const r=canvas.getBoundingClientRect(),k=canvas.width/r.width,x=(cx-r.left)*k,y=(cy-r.top)*k;
    return (window.artworkCells||[]).findIndex(c=>x>=c.x&&x<=c.x+c.w&&y>=c.y&&y<=c.y+c.h);
  }
  canvas.addEventListener('click',e=>{
    if(Date.now()-(window.cvLastDragEnd||0)<500)return;
    const bottom=(window.artworkHeaderBottom||300)*(canvas.getBoundingClientRect().width/canvas.width);
    if(e.clientY-canvas.getBoundingClientRect().top<=bottom)return;
    const i=cellAt(e.clientX,e.clientY);if(i>=0&&i<picks.length)open(i);
  });
})();
