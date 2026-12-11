(async()=>{
 const host=document.getElementById('sourceStatusList');if(!host)return;
 const modes={automated:'公式APIから自動取得',manual:'人が公式出典を確認して登録','disabled-pending-permission':'許諾確認待ち・自動取得停止中','disabled-resource-scope':'取得範囲を見直すまで自動更新停止中',unavailable:'確認済み情報源がないため掲載していません'};
 try{
  const response=await fetch('data/source-status.json',{cache:'no-store'});if(!response.ok)throw Error('status unavailable');
  const data=await response.json();if(!Array.isArray(data.sources)||!data.sources.length)throw Error('status empty');
<<<<<<< HEAD
  const ja={
   'streaming-availability':{source:'TMDB（JustWatch提供）の配信情報',coverage:'日本向けの配信状況。作品ごとの確認日から7日を過ぎた情報は古いものとして扱います。全サービス・全作品の網羅ではありません。'},
   'streaming-premieres':{source:'各配信サービスの公式発表',coverage:'出典付きの配信開始予定のみ。現在の配信状況ではありません。'},
   'box-office':{source:'公式・業界の発表（各記録に出典を保持）'},
   'movies-and-posters':{source:'TMDB・出典確認済みの公開情報',coverage:'カレンダー・発見に載せている作品のみ。ポスターがない作品は未確認と表示します。'},
   'awards':{source:'各映画賞の公式記録（Wikidataで照合）',coverage:'収録している映画賞のみ。世界中の全ての賞は網羅していません。'},
   'editorial-features':{source:'編集部の選定と公式の出典',coverage:'編集部が選んだ特集のみ。'}
  };
  const isHidden=row=>/^disabled|^unavailable/.test(row.status||'')||/^theater-/.test(row.id||'');
  const nodes=data.sources.filter(row=>!isHidden(row)).map(base=>{const row={...base,...(ja[base.id]||{})};if(row.source)row.source=row.source.replace(/各記録のsource_url/g,'各記録に出典URLを保持');
=======
  const hidden=new Set(['theater-showtimes','theater-directory']);
  const nodes=data.sources.filter(row=>!hidden.has(row.id)).map(row=>{
>>>>>>> origin/main
   const article=document.createElement('article');article.className='source-status-item';article.dataset.sourceCategory=row.id;
   const title=document.createElement('h3');title.textContent=row.name||'情報源';article.append(title);
   const text=value=>{const p=document.createElement('p');p.textContent=value;article.append(p);};
   text(row.status_label||modes[row.status]||'取得状態は未確認です');
   const source=document.createElement('p');source.textContent='情報源：'+(row.source||'未確認');
   if(/^https:\/\//.test(row.source_url||'')){const link=document.createElement('a');link.href=row.source_url;link.textContent=' 出典を確認';link.target='_blank';link.rel='noopener noreferrer';source.append(link);}article.append(source);
   text('収録日時：'+(row.source_observed_at?row.source_observed_at.replace('T',' ').replace(/\.\d{3}Z$/,' UTC'):'未確認'));
   if(Number.isInteger(row.record_count))text('収録件数：'+row.record_count+'件');
   if(row.coverage&&/[぀-ヿ一-鿿]/.test(row.coverage))text('対象範囲：'+row.coverage);
   const age=(Date.now()-Date.parse(row.source_observed_at||''))/3600000;
   if(row.freshness==='stale'||Number.isFinite(row.max_age_hours)&&Number.isFinite(age)&&age>row.max_age_hours)text('収録日時が更新の目安を超えています。最新情報は出典でご確認ください。');
   if(row.id==='editorial-features')text('各記事・作品の個別の出典をご確認ください。');
   if(row.observations){const o=row.observations;text('一覧生成時点の観測済み'+o.total+'件のうち過去7日以内'+o.fresh+'件、期限超過'+o.stale+'件、日時未確認'+o.unknown+'件。未観測の作品もあります。');}
   return article;
  });
  const generated=document.createElement('p');generated.textContent='この一覧の生成日時：'+String(data.generated_at||'未確認').replace('T',' ').replace(/\.\d{3}Z$/,' UTC')+'。個別の配信状況は作品ページの観測日時もご確認ください。';
  host.replaceChildren(generated,...nodes);
 }catch{host.textContent='収録状態を取得できませんでした。以下の個別の出典をご確認ください。';}
})();
