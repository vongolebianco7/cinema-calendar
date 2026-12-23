/* My Best 10: keep the picked films as viewing records, only when the user asks.
   Films already in the library are never rewritten; no rating or watched date is invented. */
(function(root){
  'use strict';
  const validId=id=>/^[1-9]\d*$/.test(id);
  const tmdbId=movie=>String(movie?.tmdbId||movie?.tmdb_id||'');
  function plan(picks,records){
    const known=new Set();
    for(const r of records){known.add(String(r.id));if(r.tmdbId||r.tmdb_id)known.add(String(r.tmdbId||r.tmdb_id));}
    const add=[];let existing=0,unknown=0;
    for(const movie of picks){
      const id=tmdbId(movie),title=String(movie?.title||'').trim();
      if(!validId(id)||!title){unknown++;continue;}
      if(known.has(id)){existing++;continue;}
      known.add(id);
      const row={id,tmdbId:id,title,rating:null,watchedAt:null};
      const year=String(movie.year||'').slice(0,4);if(/^\d{4}$/.test(year))row.year=year;
      for(const key of ['poster','director'])if(typeof movie[key]==='string'&&movie[key])row[key]=movie[key];
      if(Array.isArray(movie.genres))row.genres=movie.genres;
      add.push(row);
    }
    return {add,existing,unknown};
  }
  /* restore() writes the whole batch at once, so a storage failure leaves no partial result. */
  function record(picks,library){
    const result=plan(picks,library.all());
    if(result.add.length)library.restore(result.add);
    return result;
  }
  root.CinelvaBest10Record={plan,record};
  const doc=root.document,anchor=doc?.getElementById('msg'),list=doc?.getElementById('list');
  if(!anchor||!list||!root.CinelvaLibraryRecords)return;
  const el=(tag,props,...kids)=>{const node=Object.assign(doc.createElement(tag),props);node.append(...kids);return node;};
  /* Before the image is posted this is the quiet box below the buttons. Once it has been posted or
     saved, the same box becomes the one next step: keep these films, then rate them. */
  const style=el('style',{textContent:
    '#best10Record:not(.isNext)>button{order:1}#best10Record:not(.isNext)>a{order:2}'+
    '#best10Record.isNext{background:var(--panel,#fff);color:var(--ink,#1f1d19);border:2px solid currentColor;padding:18px 16px;gap:12px;font-size:16px;scroll-margin:80px}'+
    '#best10Record.isNext>b{font-size:20px;line-height:1.4}'+
    '#best10Record button,#best10Record .best10NextLink{box-sizing:border-box;display:block;min-height:48px;width:100%;border:0;border-radius:12px;background:#f5f0e8;color:#1f1d19;font-weight:800;font-size:15px}'+
    '#best10Record.isNext button,#best10Record.isNext .best10NextLink{min-height:52px;background:var(--ink,#1f1d19);color:var(--panel,#fff);font-size:16px;text-align:center;line-height:52px;text-decoration:none;padding:0 12px}'+
    '#best10Record.isNext button.primary,#best10Record.isNext a.best10NextLink{background:var(--ink,#1f1d19)!important;color:var(--panel,#fff)!important}'+
    '#best10Record.isNext button:disabled{opacity:.45}'+
    '#best10Record.isNext a:not(.best10NextLink){color:inherit;text-decoration:underline;padding:8px 0}'+
    '#best10Record ul{list-style:none;margin:0;padding:0}#best10Record li label{display:flex;gap:12px;align-items:center;min-height:44px;cursor:pointer;overflow-wrap:anywhere}'+
    '#best10Record li input{flex:none;width:22px;height:22px;margin:0;accent-color:currentColor}'+
    '.best10Backup[hidden],#best10Record [hidden]{display:none!important}'});
  doc.head.append(style);
  const box=el('div',{className:'best10Backup',id:'best10Record',tabIndex:-1});
  const heading=el('b',{});
  const note=el('span',{});note.setAttribute('role','status');
  const choices=el('ul',{});choices.setAttribute('aria-label','記録する作品');
  const button=el('button',{type:'button',className:'primary'});
  const view=el('a',{href:'my-cinelva/?filter=unrated',textContent:'未評価の作品に点数を付ける'});
  const backup=el('a',{href:'data-backup.html',textContent:'バックアップを保存する'});
  box.append(heading,button,note,choices,view,backup);
  anchor.after(box);
  const localNote=[...doc.querySelectorAll('.best10Backup')].find(node=>node!==box);
  let done='',next=false,saved=0,skip=new Set();
  const current=()=>typeof picks==='undefined'?[]:picks;
  const chosen=()=>next?current().filter(movie=>!skip.has(tmdbId(movie))):current();
  function paint(){
    const movies=current();
    box.hidden=!movies.length;
    if(!movies.length)return;
    box.classList.toggle('isNext',next);
    if(localNote)localNote.hidden=next;
    let all,result;
    try{const records=root.CinelvaLibraryRecords.all();all=plan(movies,records);result=plan(chosen(),records);}
    catch(error){choices.replaceChildren();button.hidden=true;note.hidden=false;note.textContent='鑑賞記録を読み込めませんでした：'+error.message;return;}
    if(next){paintNext(all,result);return;}
    choices.replaceChildren();view.className='';view.hidden=backup.hidden=note.hidden=false;
    heading.textContent='選んだ作品を鑑賞記録に残す';
    view.textContent='未評価の作品に点数を付ける';
    button.disabled=false;button.hidden=!result.add.length;
    button.textContent=result.add.length+'本を「観た映画」として記録';
    const skipped=result.unknown?' '+result.unknown+'本は作品IDを確認できないため対象外です。':'';
    note.textContent=(done||(result.add.length
      ?'観た作品だけを記録してください。評価と鑑賞日は入れません。記録済みの作品は変更しません。'
      :result.existing?result.existing+'本は鑑賞記録にあります。':''))+skipped;
  }
  function paintNext(all,result){
    const finished=saved>0||!all.add.length;
    choices.hidden=button.hidden=finished;
    view.hidden=!finished;view.className='best10NextLink';view.textContent='点数を付ける';
    backup.hidden=!saved;
    if(finished){
      choices.replaceChildren();
      heading.textContent=saved?saved+'本を鑑賞記録に残しました':all.existing?'選んだ作品は鑑賞記録にあります':'記録できる作品がありません';
      note.textContent=saved?'記録はこの端末に保存されます。':'';note.hidden=!saved;
      if(!saved&&!all.existing)view.hidden=true;
      return;
    }
    heading.textContent=all.add.length===1?'この1本を、鑑賞記録に残す':'この'+all.add.length+'本を、鑑賞記録に残す';
    note.hidden=false;note.textContent='観ていない作品は外せます。';
    const ids=all.add.map(row=>row.id).join();
    if(choices.dataset.ids!==ids||!choices.children.length){
      choices.dataset.ids=ids;
      choices.replaceChildren(...all.add.map(row=>{
        const input=el('input',{type:'checkbox',checked:!skip.has(row.id)});
        input.addEventListener('change',()=>{if(input.checked)skip.delete(row.id);else skip.add(row.id);paint();});
        return el('li',{},el('label',{},input,el('span',{textContent:row.title})));
      }));
    }
    button.disabled=!result.add.length;
    button.textContent=result.add.length?result.add.length+'本を記録する':'作品を選んでください';
  }
  button.addEventListener('click',()=>{
    try{
      const result=record(chosen(),root.CinelvaLibraryRecords);
      saved=result.add.length;
      done=saved+'本を記録しました。記録はこの端末にだけ保存されます。';
      root.dispatchEvent(new root.Event('cinelva-record-updated'));
      if(saved)root.countUse?.('record');
    }catch(error){note.hidden=false;note.textContent='記録できませんでした：'+error.message;return;}
    paint();
    if(next)box.focus({preventScroll:true});
  });
  function offerNext(){
    if(!current().length)return;
    if(!next){next=true;saved=0;}
    paint();
    const calm=root.matchMedia?.('(prefers-reduced-motion:reduce)').matches;
    box.scrollIntoView({block:'start',behavior:calm?'auto':'smooth'});
  }
  root.addEventListener('best10-exported',offerNext);
  // "Save to photos" without a share sheet shows the image to long-press; closing it is the end of that step.
  doc.getElementById('saveImageDialog')?.addEventListener('close',offerNext);
  new root.MutationObserver(()=>{done='';next=false;saved=0;skip=new Set();paint();}).observe(list,{childList:true});
  root.addEventListener('storage',paint);
  root.addEventListener('pageshow',paint);
  paint();
})(typeof window==='undefined'?globalThis:window);
