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
  const el=(tag,props)=>Object.assign(doc.createElement(tag),props);
  const box=el('div',{className:'best10Backup',id:'best10Record'});
  const heading=el('b',{textContent:'選んだ作品を鑑賞記録に残す'});
  const note=el('span',{});note.setAttribute('role','status');
  const button=el('button',{type:'button',className:'primary'});
  button.style.cssText='min-height:48px;width:100%;border:0;border-radius:12px;background:#f5f0e8;color:#1f1d19;font-weight:800;font-size:15px';
  const view=el('a',{href:'my-cinelva/?filter=unrated',textContent:'未評価の作品に点数を付ける'});
  const backup=el('a',{href:'data-backup.html',textContent:'バックアップを保存する'});
  box.append(heading,note,button,view,backup);
  anchor.after(box);
  let done='';
  function paint(){
    const current=typeof picks==='undefined'?[]:picks;
    box.hidden=!current.length;
    if(!current.length)return;
    let result;
    try{result=plan(current,root.CinelvaLibraryRecords.all());}
    catch(error){button.hidden=true;note.textContent='鑑賞記録を読み込めませんでした：'+error.message;return;}
    button.hidden=!result.add.length;
    button.textContent=result.add.length+'本を「観た映画」として記録';
    const skipped=result.unknown?' '+result.unknown+'本は作品IDを確認できないため対象外です。':'';
    note.textContent=(done||(result.add.length
      ?'観た作品だけを記録してください。評価と鑑賞日は入れません。記録済みの作品は変更しません。'
      :result.existing?result.existing+'本は鑑賞記録にあります。':''))+skipped;
  }
  button.addEventListener('click',()=>{
    try{
      const result=record(picks,root.CinelvaLibraryRecords);
      done=result.add.length+'本を記録しました。記録はこの端末にだけ保存されます。';
      root.dispatchEvent(new root.Event('cinelva-record-updated'));
    }catch(error){note.textContent='記録できませんでした：'+error.message;return;}
    paint();
  });
  new root.MutationObserver(()=>{done='';paint();}).observe(list,{childList:true});
  root.addEventListener('storage',paint);
  root.addEventListener('pageshow',paint);
  paint();
})(typeof window==='undefined'?globalThis:window);
