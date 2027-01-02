/* My Best 10: pick this year's theatrical releases by tapping posters.
   Uses the page-level `picks` array and `persist()` from my-best10.html. */
(function(){
  const PAGE=24;
  const root=document.getElementById('quickPicker');
  if(!root)return;
  const bar=root.querySelector('.qpBar'),grid=root.querySelector('.qpGrid'),filter=root.querySelector('.qpFilter'),more=root.querySelector('.qpMore'),status=root.querySelector('.qpStatus');
  const expand=root.querySelector('.qpExpand'),hintEl=root.querySelector('.qpHint'),mini=root.querySelector('.qpMini');
  let films=[],shown=PAGE,wide=false,sortKey='pop',orderedCache=null;
  const norm=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[\s・:：\-－!！?？、。,.]/g,'');
  const keyOf=m=>String(m.tmdbId||m.tmdb_id||m.id||'')||norm(m.title)+'-'+String(m.year||'');
  const rankOf=m=>{const k=keyOf(m);return picks.findIndex(p=>keyOf(p)===k)};
  /* The viewer's own ratings (viewing records on this device), shown on the poster so picks can follow them. */
  let ratings=new Map();
  function loadRatings(){
    const next=new Map();
    try{(window.CinelvaLibraryRecords?.all?.()||[]).forEach(r=>{const v=Number(r?.rating),id=String(r?.tmdbId||r?.tmdb_id||r?.id||'');if(id&&v>0)next.set(id,v)})}catch(e){}
    ratings=next;orderedCache=null;
    const mineBtn=root.querySelector('.qpSort [data-sort="mine"]');
    if(mineBtn){mineBtn.hidden=next.size===0;if(next.size===0&&sortKey==='mine')setSort('pop',true)}
  }
  const myRating=m=>{const v=ratings.get(String(m.tmdbId||m.tmdb_id||m.id||''));return v>0?(Number.isInteger(v)?String(v):v.toFixed(1)):null};
  function message(text){const msg=document.getElementById('msg');if(msg)msg.textContent=text}
  function toggle(film){
    const list=picks,idx=rankOf(film);
    if(idx>=0){list.splice(idx,1);persist();message('「'+film.title+'」を外しました。');return}
    if(list.length>=10){swapSheet(film);return}
    const {votes,...movie}=film;list.push(movie);persist();window.hydrateBest10Posters?.();message('「'+film.title+'」を'+list.length+'位に追加しました。');
  }
  /* Sort keys: the file order is by popularity; the others are derived here and kept stable for ties (films without a date always come last). */
  const dateOf=f=>String(f.date||'');
  function ordered(){
    if(orderedCache&&orderedCache.films===films&&orderedCache.key===sortKey)return orderedCache.list;
    let list=films;
    if(sortKey==='old'||sortKey==='new'){
      const sign=sortKey==='new'?-1:1,undated=f=>!f.date;
      list=films.map((f,i)=>[f,i]).sort((a,b)=>(undated(a[0])-undated(b[0]))||sign*dateOf(a[0]).localeCompare(dateOf(b[0]))||a[1]-b[1]).map(x=>x[0]);
    }
    else if(sortKey==='mine')list=films.map((f,i)=>[f,i,Number(ratings.get(String(f.tmdbId||f.tmdb_id||f.id||'')))||0]).sort((a,b)=>b[2]-a[2]||a[1]-b[1]).map(x=>x[0]);
    orderedCache={films,key:sortKey,list};return list;
  }
  function setSort(key,silent){
    sortKey=key;orderedCache=null;
    root.querySelectorAll('.qpSort button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.sort===key?'true':'false'));
    if(!silent){shown=PAGE;grid.scrollLeft=0;paint()}
  }
  root.querySelectorAll('.qpSort button').forEach(b=>b.addEventListener('click',()=>{if(b.dataset.sort!==sortKey)setSort(b.dataset.sort)}));
  function visible(){const fold=window.CinelvaSearchRank?.fold||norm,q=fold(filter.value),all=ordered();return q?all.filter(f=>[f.title,f.original_title,f.director].some(t=>fold(t).includes(q))):all}
  /* The ranking is full: let the viewer pick which current entry the new film replaces, keeping that rank. */
  function swapSheet(film){
    if(!document.getElementById('qpSwapStyle')){
      const st=document.createElement('style');st.id='qpSwapStyle';
      st.textContent='.qpSwap{width:min(86vw,300px);max-height:80dvh;margin:auto;padding:0;border:0;border-radius:16px;background:var(--panel,#fff);color:var(--ink,#292821);overflow:hidden;box-shadow:0 16px 48px rgba(0,0,0,.35)}.qpSwap::backdrop{background:rgba(0,0,0,.45)}.qpSwap[open]{display:flex;flex-direction:column}'
      +'.qpSwapHead{padding:16px 16px 8px}.qpSwapHead h3{margin:0 0 2px;font-size:15px;line-height:1.4}.qpSwapHead p{margin:0;font-size:12px;line-height:1.5;color:var(--muted,#706d63);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
      +'.qpSwapList{list-style:none;margin:0;padding:8px 16px 8px;overflow:auto;-webkit-overflow-scrolling:touch;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px 8px}.qpSwapList li{margin:0;min-width:0}'
      +'.qpSwap .qpSwapRow{display:block;position:relative;width:100%;padding:0;border:0;background:transparent!important;color:var(--ink,#292821)!important;font:inherit;text-align:left;cursor:pointer}'
      +'.qpSwapThumb{display:block;position:relative;width:100%;aspect-ratio:2/3;border-radius:8px;background:var(--line,#dcd6c9) center/cover no-repeat;box-shadow:0 1px 4px rgba(0,0,0,.25)}.qpSwap .qpSwapRow:active .qpSwapThumb,.qpSwap .qpSwapRow:focus-visible .qpSwapThumb{outline:3px solid var(--brand,#762f3d);outline-offset:1px}'
      +'.qpSwapRank{position:absolute;left:2px;top:2px;min-width:15px;height:15px;padding:0 4px;border-radius:8px;background:var(--brand,#762f3d);color:#fff;font:700 11px/15px system-ui,-apple-system,sans-serif;text-align:center;box-shadow:0 1px 3px rgba(0,0,0,.4)}'
      +'.qpSwapTitle{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}'
      +'.qpSwapFoot{padding:2px 16px 12px;text-align:center}.qpSwap .qpSwapCancel{min-height:40px;padding:0 24px;border:0;border-radius:12px;background:transparent!important;color:var(--ink,#292821)!important;font:700 13px/1.3 inherit;text-decoration:underline;cursor:pointer}';
      document.head.append(st);
    }
    document.getElementById('qpSwap')?.remove();
    const {votes,...movie}=film;
    const dlg=document.createElement('dialog');dlg.id='qpSwap';dlg.className='qpSwap';dlg.setAttribute('aria-label','入れ替える作品を選ぶ');
    const head=document.createElement('div');head.className='qpSwapHead';
    const h=document.createElement('h3');h.textContent='入れ替える作品をタップ';
    const p=document.createElement('p');p.textContent='「'+film.title+'」を入れます';
    head.append(h,p);
    const ol=document.createElement('ol');ol.className='qpSwapList';
    picks.forEach((m,i)=>{
      const li=document.createElement('li'),b=document.createElement('button');b.type='button';b.className='qpSwapRow';
      b.setAttribute('aria-label',(i+1)+'位「'+m.title+'」と入れ替える');b.title=m.title;
      const thumb=document.createElement('span');thumb.className='qpSwapThumb';
      if(m.poster)thumb.style.backgroundImage='url("'+String(m.poster).replace('/w342/','/w185/').replace(/"/g,'')+'")';
      const rank=document.createElement('span');rank.className='qpSwapRank';rank.textContent=String(i+1);thumb.append(rank);
      const t=document.createElement('span');t.className='qpSwapTitle';t.textContent=m.title;
      b.append(thumb,t);
      b.onclick=()=>{
        const old=picks[i];picks[i]=movie;persist();window.hydrateBest10Posters?.();
        dlg.close();message('「'+film.title+'」を'+(i+1)+'位に入れました（「'+old.title+'」と入れ替え）。');
      };
      li.append(b);ol.append(li);
    });
    const foot=document.createElement('div');foot.className='qpSwapFoot';
    const cancel=document.createElement('button');cancel.type='button';cancel.className='qpSwapCancel';cancel.textContent='やめる';cancel.onclick=()=>dlg.close();
    foot.append(cancel);
    dlg.append(head,ol,foot);
    dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()});
    dlg.addEventListener('close',()=>dlg.remove());
    document.body.append(dlg);
    if(dlg.showModal)dlg.showModal();else dlg.setAttribute('open','');
  }
  function paint(from=0){
    if(!from)loadRatings();
    const list=visible();if(!from)grid.replaceChildren();
    list.slice(from,shown).forEach(film=>{
      const b=document.createElement('button');b.type='button';b.className='qpItem';
      const r=rankOf(film);if(r>=0){b.classList.add('on');b.dataset.rank=String(r+1)}
      b.title=film.title;b.setAttribute('aria-pressed',r>=0?'true':'false');b.setAttribute('aria-label',film.title+(r>=0?'（'+(r+1)+'位・タップで外す）':'（タップで追加）'));
      const frame=document.createElement('span');frame.className='qpPoster';
      if(film.poster){const img=document.createElement('img');img.loading='lazy';img.decoding='async';img.alt='';img.src=film.poster.replace('/w342/','/w185/');frame.append(img)}
      else{const ph=document.createElement('span');ph.className='qpNoPoster';ph.textContent=film.title;frame.append(ph)}
      const score=myRating(film);if(score!==null){const pill=document.createElement('span');pill.className='qpRate';pill.textContent='★ '+score;frame.append(pill);b.setAttribute('aria-label',b.getAttribute('aria-label')+'、MY評価'+score)}
      b.append(frame);
      const t=document.createElement('span');t.className='qpTitle';t.textContent=film.title;b.append(t);
      b.onclick=()=>toggle(film);grid.append(b);
    });
    grid.classList.toggle('full',picks.length>=10);grid.classList.toggle('has',picks.length>0);
    more.hidden=!(wide&&shown<list.length);
    if(bar){const n=picks.length,count=bar.querySelector('.qpCount');if(count)count.textContent=n+'/10 選択中';bar.classList.toggle('ready',n>=10);bar.hidden=!n}
    drawMini();status.textContent=list.length?'':'該当する作品がありません。上の検索から探せます。';
  }
  function drawMini(){
    const art=document.getElementById('artCanvas');
    if(!mini||!art||!mini.getContext)return;
    try{const c=mini.getContext('2d');c.clearRect(0,0,mini.width,mini.height);c.drawImage(art,0,0,mini.width,mini.height)}catch(e){}
  }
  if(mini){setInterval(()=>{if(bar&&!bar.hidden)drawMini()},700);mini.addEventListener('click',()=>{const j=root.querySelector('.qpJump');if(j)j.click()})}
  if(expand)expand.addEventListener('click',()=>{
    wide=!wide;grid.classList.toggle('wide',wide);expand.setAttribute('aria-expanded',String(wide));expand.textContent=wide?'たたむ':'一覧を広げる';
    if(hintEl)hintEl.hidden=wide;grid.scrollLeft=0;shown=Math.max(shown,wide?PAGE*2:PAGE);paint();
  });
  const jump=root.querySelector('.qpJump');
  if(jump)jump.addEventListener('click',()=>{const art=document.getElementById('art');if(art)art.scrollIntoView({behavior:'smooth',block:'center'})});
  filter.addEventListener('input',()=>{shown=PAGE;paint();grid.scrollLeft=0});
  more.addEventListener('click',()=>{const from=shown;shown+=PAGE;paint(from)});
  /* The rail scrolls sideways; load the next batch as the user nears its end, never lengthening the page. */
  grid.addEventListener('scroll',()=>{if(grid.scrollLeft+grid.clientWidth>=grid.scrollWidth-240&&shown<visible().length){const from=shown;shown+=PAGE;paint(from)}},{passive:true});
  const list=document.getElementById('list');
  if(list&&window.MutationObserver)new MutationObserver(()=>films.length&&paint()).observe(list,{childList:true});
  const yearSelect=root.querySelector('.qpYear');let loadSeq=0;
  function loadYear(year){
    const seq=++loadSeq;status.textContent='読み込み中…';
    return fetch('data/best10-candidates/'+encodeURIComponent(year)+'.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json()}).then(d=>{
      if(seq!==loadSeq)return;
      films=Array.isArray(d.films)?d.films:[];shown=PAGE;status.textContent='';filter.value='';grid.scrollLeft=0;paint();
    }).catch(()=>{if(seq===loadSeq)status.textContent='作品一覧を読み込めませんでした。下の検索から追加できます。'});
  }
  fetch('data/best10-candidates.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json()}).then(index=>{
    const years=(index.years||[]).map(y=>y.year);
    if(yearSelect){yearSelect.replaceChildren(...years.map(y=>new Option(y+'年',String(y))));yearSelect.value=String(index.default_year||years[0]);yearSelect.onchange=()=>loadYear(yearSelect.value)}
    return loadYear(index.default_year||years[0]);
  }).catch(()=>{status.textContent='作品一覧を読み込めませんでした。下の検索から追加できます。'});
})();
