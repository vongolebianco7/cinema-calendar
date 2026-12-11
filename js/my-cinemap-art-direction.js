/* My Cinelva art-direction controls: compact editor, fonts, uploaded cinema templates, and director hydration. */
(() => {
  const FONT_KEY='cinemap-my-font-style';
  const FONT_VALUES=['modern','clean','classic','reggae','stick'];
  // 'modern' stays readable from older saves and backups.
  const currentFont=value=>value==='modern'?'clean':value;
  const CINEMA_THEME_KEY='cinemap-my-cinema-theme';
  const API='https://cinelva-api.vongole-bianco-7.workers.dev';
  const HYDRATION_CONCURRENCY=3;
  const REMOVED_THEMES=['bluegray','cinema-artdeco'];
  const directorRequests=new Map();
  const medalNumberSize=34;
  const medalNumberWeight=600;
  const medalStrokeWidth=1.75;
  const singleMetaSize=23;
  const doubleMetaSize=21;
  const metaWeight=600;
  const noteSize=36;
  const noteWeight=600;
  const readableMetaAlpha=.9;
  const cinemaThemes=[
    {id:'cinema-projector',label:'Cinema Projector',desc:'映写機とフィルムのクラシックシネマ',asset:'assets/105DE5C4-9F65-41AF-A72F-0731A88CA8E6.png'},
    {id:'cinema-theater',label:'Theater Curtain',desc:'赤い幕と客席の劇場スタイル',asset:'assets/309A0142-0B8A-4070-A341-63A2446D0CBE.png'},
    {id:'cinema-archive',label:'Film Archive',desc:'フィルムリールと映写室のアーカイブ',asset:'assets/99AFA977-5A97-4544-A7AD-60E16A93F874.png'},
    {id:'poster-mosaic',label:'Poster Mosaic',desc:'10本を同じ大きさで敷き詰め、題名一覧つき',asset:''},
    {id:'poster-tiers',label:'Poster Tiers',desc:'1〜3位を大きく、段ごとに小さく',asset:''},
    {id:'poster-hero',label:'Poster Hero',desc:'1位を大きく、右に9本',asset:''}
  ];

  localStorage.removeItem('cinemap-my-cinema-background');
  if(REMOVED_THEMES.includes(localStorage.getItem(CINEMA_THEME_KEY)))localStorage.removeItem(CINEMA_THEME_KEY);

  const style=document.createElement('style');
  style.textContent=`
    .hero{padding:16px 0 8px!important}.hero p{margin:7px 0 0!important}.editor{gap:12px!important}.panel{padding:11px!important}
    .label{margin:8px 0 4px!important}.insertRow{margin-top:8px!important}.buttons{margin-top:8px!important}.legal{margin-top:6px!important}
    .exportOptions{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:6px!important;margin-bottom:6px!important}
    .previewControls{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:6px!important;margin:6px 0 8px!important}
    .exportOptions label,.previewControls label{font-size:12px!important}.exportOptions select,.previewControls select{margin-top:4px!important;padding:9px!important}
    .fontStyleField{min-width:0}.templateHint{margin:3px 0 7px!important;font-size:12px!important;color:#8f8f8f!important}
    .designPicker .label{margin-top:7px!important}.designPicker .themeChoices{gap:5px!important}.themeChoice.premiumTheme{padding:4px!important}
    .themeChoice.premiumTheme .templatePreview{height:58px!important;margin-bottom:4px!important}.themeChoice.premiumTheme b{font-size:10px!important}
    .templatePreview .previewDecor{position:absolute;inset:0;pointer-events:none;opacity:.24}
    .previewMinimal .previewDecor{background:linear-gradient(118deg,transparent 8%,rgba(185,170,141,.34) 34%,transparent 62%)}
    .previewNoir .previewDecor{background:linear-gradient(132deg,transparent 28%,rgba(184,149,93,.26) 29%,transparent 43%),linear-gradient(45deg,transparent 64%,rgba(244,239,230,.08) 65%,transparent 69%)}
    .previewBurgundy .previewDecor{border:1px solid rgba(200,154,104,.34);border-radius:999px;width:74%;height:140%;left:13%;top:-58%}
    .cinemaTemplatePreview{padding:0!important;border-color:#8d744d!important;background-size:cover!important;background-position:center!important}
    .cinemaTemplatePreview[data-preview-theme="cinema-projector"]{background:linear-gradient(145deg,#f0e6d3 0%,#c7a879 52%,#6d5135 100%)!important}
    .cinemaTemplatePreview[data-preview-theme="cinema-theater"]{background:linear-gradient(90deg,#6a171b 0 20%,#08131e 34% 66%,#6a171b 80% 100%)!important;box-shadow:inset 0 0 0 2px #b89254!important}
    .cinemaTemplatePreview[data-preview-theme="poster-mosaic"]{background:linear-gradient(#e0b86e,#e0b86e) 8% 12%/20% 24% no-repeat,linear-gradient(#5b6370,#5b6370) 30% 12%/20% 24% no-repeat,linear-gradient(#5b6370,#5b6370) 52% 12%/20% 24% no-repeat,linear-gradient(#5b6370,#5b6370) 74% 12%/20% 24% no-repeat,linear-gradient(#5b6370,#5b6370) 8% 38%/20% 24% no-repeat,linear-gradient(#5b6370,#5b6370) 30% 38%/20% 24% no-repeat,linear-gradient(#5b6370,#5b6370) 52% 38%/20% 24% no-repeat,linear-gradient(#5b6370,#5b6370) 74% 38%/20% 24% no-repeat,linear-gradient(#5b6370,#5b6370) 8% 64%/20% 24% no-repeat,linear-gradient(#5b6370,#5b6370) 30% 64%/20% 24% no-repeat,#0d1014!important}
    .cinemaTemplatePreview[data-preview-theme="poster-tiers"]{background:linear-gradient(#e0b86e,#e0b86e) 10% 10%/26% 30% no-repeat,linear-gradient(#5b6370,#5b6370) 38% 10%/26% 30% no-repeat,linear-gradient(#5b6370,#5b6370) 66% 10%/26% 30% no-repeat,linear-gradient(#5b6370,#5b6370) 10.0% 43%/19% 24% no-repeat,linear-gradient(#5b6370,#5b6370) 30.5% 43%/19% 24% no-repeat,linear-gradient(#5b6370,#5b6370) 51.0% 43%/19% 24% no-repeat,linear-gradient(#5b6370,#5b6370) 71.5% 43%/19% 24% no-repeat,linear-gradient(#5b6370,#5b6370) 10.0% 70%/19% 24% no-repeat,linear-gradient(#5b6370,#5b6370) 30.5% 70%/19% 24% no-repeat,linear-gradient(#5b6370,#5b6370) 51.0% 70%/19% 24% no-repeat,#0d1014!important}
    .cinemaTemplatePreview[data-preview-theme="poster-hero"]{background:linear-gradient(#e0b86e,#e0b86e) 8% 10%/36% 54% no-repeat,linear-gradient(#5b6370,#5b6370) 46.0% 10%/16.5% 27% no-repeat,linear-gradient(#5b6370,#5b6370) 63.5% 10%/16.5% 27% no-repeat,linear-gradient(#5b6370,#5b6370) 81.0% 10%/16.5% 27% no-repeat,linear-gradient(#5b6370,#5b6370) 46.0% 39%/16.5% 27% no-repeat,linear-gradient(#5b6370,#5b6370) 63.5% 39%/16.5% 27% no-repeat,linear-gradient(#5b6370,#5b6370) 81.0% 39%/16.5% 27% no-repeat,linear-gradient(#5b6370,#5b6370) 46.0% 68%/16.5% 27% no-repeat,linear-gradient(#5b6370,#5b6370) 63.5% 68%/16.5% 27% no-repeat,linear-gradient(#5b6370,#5b6370) 81.0% 68%/16.5% 27% no-repeat,#0d1014!important}
    .cinemaTemplatePreview[data-preview-theme="cinema-archive"]{background:radial-gradient(circle at 20% 24%,transparent 0 9px,#9e7b4f 10px 12px,transparent 13px),linear-gradient(145deg,#2a241d,#0f1115)!important}
    .cinemaTemplateCard{border-color:#5a4a35!important}.cinemaTemplateCard small{color:#c7b79e}

    /* Selected ranking is always two columns and independent from export layout. */
    #list{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:repeat(5,auto);gap:6px 8px!important;align-items:start!important}
    #list .item:nth-child(-n+5){grid-column:1!important}#list .item:nth-child(n+6){grid-column:2!important}
    #list .item:nth-child(1),#list .item:nth-child(6){grid-row:1!important}#list .item:nth-child(2),#list .item:nth-child(7){grid-row:2!important}
    #list .item:nth-child(3),#list .item:nth-child(8){grid-row:3!important}#list .item:nth-child(4),#list .item:nth-child(9){grid-row:4!important}#list .item:nth-child(5),#list .item:nth-child(10){grid-row:5!important}
    #list .item{display:grid!important;grid-template-columns:20px 38px minmax(0,1fr)!important;grid-template-rows:auto auto!important;min-width:0!important;min-height:0!important;padding:7px 6px!important;border:1px solid var(--line)!important;border-radius:9px!important;background:var(--panel)!important;color:var(--text)!important;align-items:start!important;column-gap:6px!important;overflow:hidden!important}
    #list .item>:nth-child(1){grid-column:1!important;grid-row:1!important;align-self:start!important;font-size:11px!important;line-height:1.3!important}
    #list .item>:nth-child(2){display:block!important;grid-column:2!important;grid-row:1!important;width:38px!important;height:52px!important;object-fit:cover!important;border-radius:4px!important}
    #list .item>:nth-child(3){grid-column:3!important;grid-row:1!important;min-width:0!important;width:100%!important;max-width:100%!important;white-space:normal!important;word-break:keep-all!important;overflow-wrap:anywhere!important;writing-mode:horizontal-tb!important;line-height:1.3!important;font-size:11px!important}
    #list .item>:nth-child(3) a{display:-webkit-box!important;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden!important;white-space:normal!important;word-break:keep-all!important;overflow-wrap:anywhere!important;writing-mode:horizontal-tb!important;line-height:1.3!important}
    #list .item .move{grid-column:1/-1!important;grid-row:2!important;display:flex!important;max-width:none!important;justify-content:flex-end!important;align-items:center!important;margin-top:5px!important;gap:3px!important;flex-wrap:nowrap!important}
    #list .item .move>button,#list .item .move>a{width:25px!important;height:25px!important;min-height:25px!important;padding:0!important;font-size:10px!important;display:grid!important;place-items:center!important}
    #list .item .move>a{width:auto!important;min-width:38px!important;padding:0 4px!important}
    #list .item .movieEditPanel{grid-column:1/-1!important;margin-top:5px!important}
    #list .compactMovieMeta{font-size:9px!important;white-space:nowrap!important;line-height:1.2!important;overflow:hidden!important;text-overflow:ellipsis!important}
    @media(max-width:760px){.hero{padding:10px 0 5px!important}.hero h1{font-size:26px!important}.editor{gap:9px!important}.panel{padding:9px!important}.exportOptions,.previewControls{gap:5px!important}.themeChoice.premiumTheme .templatePreview{height:50px!important}#list{gap:5px!important}#list .item{padding:6px 5px!important}}
  `;
  document.head.appendChild(style);

  let artworkFrame=0;
  let artworkTimer=0;
  function scheduleArtworkRender(delay=70){
    clearTimeout(artworkTimer);
    artworkTimer=setTimeout(()=>{
      if(artworkFrame)cancelAnimationFrame(artworkFrame);
      artworkFrame=requestAnimationFrame(()=>{artworkFrame=0;drawArtwork(picks)});
    },delay);
  }

  function strengthenArtworkTypography(){
    if(window.__cinemapTypographyStrengthened)return;
    window.__cinemapTypographyStrengthened=true;
    const baseWriteLines=window.writeLines;
    if(typeof baseWriteLines==='function'){
      window.writeLines=function(ctx,text,x,y,width,maxLines,size,minSize,family,weight=400,lineHeight=1.28){
        const isBodySans=typeof family==='string'&&family.includes('Avenir Next');
        const isNote=isBodySans&&weight===400&&maxLines===2;
        const isMeta=isBodySans&&weight===400&&maxLines===1;
        if(isNote||isMeta){
          const previousAlpha=ctx.globalAlpha;
          ctx.globalAlpha=Math.max(previousAlpha,readableMetaAlpha);
          const adjustedSize=isNote?noteSize:Math.max(size*1.08,size<=20.5?doubleMetaSize:singleMetaSize);
          const adjustedMin=Math.max(minSize,isNote?18:17);
          const result=baseWriteLines(ctx,text,x,y,width,maxLines,adjustedSize,adjustedMin,family,isNote?noteWeight:metaWeight,lineHeight);
          ctx.globalAlpha=previousAlpha;
          return result;
        }
        return baseWriteLines(ctx,text,x,y,width,maxLines,size,minSize,family,weight,lineHeight);
      };
    }
    if(typeof window.drawMedal==='function'){
      window.drawMedal=function(ctx,x,y,rank,theme,scale=1){
        const colors=['#a98c56','#92969a','#a77b61'],metal=colors[rank-1];
        ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);ctx.strokeStyle=metal;ctx.fillStyle=metal;ctx.lineWidth=medalStrokeWidth;
        for(const side of [-1,1])for(let i=0;i<6;i++){
          const a=-1.02+i*.27,rx=side*(25+Math.cos(a)*12),ry=Math.sin(a)*27;
          ctx.save();ctx.translate(rx,ry);ctx.rotate(side*(.62-a*.18));ctx.beginPath();ctx.ellipse(0,0,6,2.2,0,0,Math.PI*2);ctx.stroke();ctx.restore();
        }
        ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=`${medalNumberWeight} ${medalNumberSize}px "Avenir Next","Helvetica Neue",Arial,sans-serif`;ctx.fillText(String(rank),0,0);ctx.restore();
      };
    }
    const baseDrawArtwork=window.drawArtwork;
    if(typeof baseDrawArtwork==='function'){
      window.drawArtwork=function(...args){
        const canvas=document.getElementById('artCanvas');
        const ctx=canvas?.getContext('2d');
        if(!ctx)return baseDrawArtwork(...args);
        const baseFillText=ctx.fillText;
        const callFillText=(target,text,x,y,maxWidth)=>maxWidth===undefined?baseFillText.call(target,text,x,y):baseFillText.call(target,text,x,y,maxWidth);
        ctx.fillText=function(text,x,y,maxWidth){
          const value=String(text),rank=/^(?:[4-9]|10)$/.test(value),thinRankFont=/^400\s+(?:30|32)(?:\.\d+)?px\s/.test(this.font||'');
          if(rank&&thinRankFont){
            const oldFont=this.font,oldAlpha=this.globalAlpha,sizeMatch=oldFont.match(/^400\s+([\d.]+)px\s/),currentSize=sizeMatch?Number(sizeMatch[1]):32;
            this.font=oldFont.replace(/^400\s+[\d.]+px\s/,`${medalNumberWeight} ${Math.round(currentSize+3)}px `);this.globalAlpha=Math.max(oldAlpha,readableMetaAlpha);
            try{return callFillText(this,text,x,y,maxWidth)}finally{this.font=oldFont;this.globalAlpha=oldAlpha}
          }
          return callFillText(this,text,x,y,maxWidth);
        };
        try{return baseDrawArtwork(...args)}finally{ctx.fillText=baseFillText}
      };
    }
  }

  function removePosterExplanationCopy(){
    document.querySelectorAll('.legal,.exportLegal').forEach(node=>{
      const text=node.textContent||'';
      if(!text.includes('ポスター')&&!text.includes('場面写真')&&!text.includes('再配布の許諾'))return;
      if(node.classList.contains('exportLegal')){node.remove();return}
      node.textContent='画像はポスター・作品名・順位で作成します。';
    });
  }

  function removeDeprecatedTemplates(){
    const theme=document.getElementById('theme');
    document.querySelectorAll('[data-theme="bluegray"],[data-theme="cinema-artdeco"]').forEach(node=>node.remove());
    if(theme&&REMOVED_THEMES.includes(theme.value)){theme.value='minimal';localStorage.removeItem(CINEMA_THEME_KEY)}
  }

  function mountFontPicker(){
    if(document.getElementById('fontStyle'))return;
    const options=document.querySelector('.previewControls')||document.querySelector('.exportOptions');
    if(!options)return;
    const label=document.createElement('label');
    label.className='fontStyleField';
    label.innerHTML='フォント<select id="fontStyle"><option value="clean" selected>Clean Sans</option><option value="classic">Cinema Rounded</option><option value="reggae">Reggae Pop</option><option value="stick">Stick Block</option></select>';
    options.appendChild(label);
    const POSTER_FONTS={reggae:['Reggae One','assets/fonts/reggae-one-jis-400.woff2'],stick:['Stick','assets/fonts/stick-jis-400.woff2']};
    const posterFontLoads={};
    const loadPosterFont=key=>{const def=POSTER_FONTS[key];if(!def||!window.FontFace||!document.fonts)return;if(!posterFontLoads[key])posterFontLoads[key]=new FontFace(def[0],'url('+def[1]+') format("woff2")',{style:'normal'}).load().then(face=>{document.fonts.add(face)}).catch(()=>{});posterFontLoads[key].then(()=>{if(document.getElementById('fontStyle')?.value===key)scheduleArtworkRender(0)})};
    const fontStyle=label.querySelector('#fontStyle');
    const savedValue=localStorage.getItem(FONT_KEY);
    if(FONT_VALUES.includes(savedValue))fontStyle.value=currentFont(savedValue);else localStorage.setItem(FONT_KEY,'clean');
    fontStyle.onchange=()=>{localStorage.setItem(FONT_KEY,fontStyle.value);loadPosterFont(fontStyle.value);scheduleArtworkRender(0)};loadPosterFont(fontStyle.value);
    const saveBtn=document.getElementById('saveList');
    if(saveBtn){const originalSave=saveBtn.onclick;saveBtn.onclick=()=>{originalSave?.();try{const saved=JSON.parse(localStorage.getItem('cinemap-my-saved-list')||'null');if(saved){saved.font=fontStyle.value;localStorage.setItem('cinemap-my-saved-list',JSON.stringify(saved))}}catch{}}}
    const loadBtn=document.getElementById('loadList');
    if(loadBtn){const originalLoad=loadBtn.onclick;loadBtn.onclick=()=>{originalLoad?.();try{const saved=JSON.parse(localStorage.getItem('cinemap-my-saved-list')||'null');if(saved&&FONT_VALUES.includes(saved.font)){fontStyle.value=currentFont(saved.font);localStorage.setItem(FONT_KEY,fontStyle.value);loadPosterFont(fontStyle.value);scheduleArtworkRender(0)}}catch{}scheduleDirectorHydration()}}
  }

  function mountCinemaTemplates(){
    const theme=document.getElementById('theme'),choices=document.getElementById('themeChoices');
    if(!theme||!choices)return;
    cinemaThemes.forEach(item=>{
      if(!choices.querySelector(`[data-theme="${item.id}"]`)){
        const button=document.createElement('button');button.type='button';button.className='themeChoice premiumTheme cinemaTemplateCard';button.dataset.theme=item.id;
        button.innerHTML=`<span class="templatePreview cinemaTemplatePreview" data-preview-theme="${item.id}" aria-hidden="true"></span><span><b>${item.label}</b><small>${item.desc}</small></span>`;
        button.onclick=()=>{theme.value=item.id;localStorage.setItem(CINEMA_THEME_KEY,item.id);syncThemeChoices();scheduleArtworkRender(0)};choices.appendChild(button)
      }
    });
    const saved=localStorage.getItem(CINEMA_THEME_KEY);
    if(cinemaThemes.some(item=>item.id===saved)){theme.value=saved;syncThemeChoices();scheduleArtworkRender(0)}
    const hint=document.querySelector('.templateHint');if(hint)hint.textContent='Editorial 3種 + Cinema 6種';
  }

  async function fillDirector(movie){
    if(!movie||movie.director)return false;
    const id=Number(movie.tmdbId||(movie.source==='tmdb'?movie.id:0));
    if(!Number.isInteger(id)||id<1)return false;
    if(!directorRequests.has(id))directorRequests.set(id,fetch(`${API}/api/movie-detail?id=${id}`).then(r=>r.ok?r.json():null).then(d=>d?.movie?.director||'').catch(()=>'').finally(()=>directorRequests.delete(id)));
    const director=await directorRequests.get(id);
    if(director&&!movie.director&&picks.includes(movie)){movie.director=director;return true}
    return false;
  }

  async function hydrateMissingDirectors(){
    const missing=picks.filter(movie=>!movie.director);let changed=false;
    for(let i=0;i<missing.length;i+=HYDRATION_CONCURRENCY){
      const results=await Promise.all(missing.slice(i,i+HYDRATION_CONCURRENCY).map(fillDirector));
      if(results.some(Boolean))changed=true;
    }
    if(changed){localStorage.setItem('cinemap-my-list',JSON.stringify(picks));scheduleArtworkRender(0)}
  }

  function scheduleDirectorHydration(){
    const run=()=>hydrateMissingDirectors();
    if('requestIdleCallback' in window)window.requestIdleCallback(run,{timeout:1200});else setTimeout(run,350);
  }

  function decorateThemePreviews(){document.querySelectorAll('.templatePreview:not(.cinemaTemplatePreview)').forEach(preview=>{if(preview.querySelector('.previewDecor'))return;const decor=document.createElement('span');decor.className='previewDecor';decor.setAttribute('aria-hidden','true');preview.prepend(decor)})}
  function markEditorRanking(){document.getElementById('list')?.classList.add('editorRankingFixedTwoColumn')}
  function bindExportControlsToEnhancedRender(){['format','layout','fontSize'].forEach(id=>{const control=document.getElementById(id);if(control)control.onchange=()=>scheduleArtworkRender(0)})}
  function bindMyRatingToggle(){const toggle=document.getElementById('showMyRating');if(toggle)toggle.addEventListener('change',()=>scheduleArtworkRender(0))}
  function bindLightweightTextInputs(){['title','sub'].forEach(id=>{const control=document.getElementById(id);if(control)control.oninput=()=>scheduleArtworkRender(90)})}

  function mount(){
    strengthenArtworkTypography();removePosterExplanationCopy();removeDeprecatedTemplates();mountFontPicker();mountCinemaTemplates();decorateThemePreviews();markEditorRanking();bindExportControlsToEnhancedRender();bindMyRatingToggle();bindLightweightTextInputs();
    scheduleArtworkRender(0);scheduleDirectorHydration();markEditorRanking();
  }

  const renderer=document.createElement('script');
  renderer.src='js/my-cinemap-cinema-templates.js?v=20261212-posters3';
  renderer.defer=true;renderer.onload=mount;renderer.onerror=mount;document.body.appendChild(renderer);
  window.CinemapArtDirection={hydrateMissingDirectors,scheduleDirectorHydration,mountFontPicker,mountCinemaTemplates,removeDeprecatedTemplates,markEditorRanking,bindExportControlsToEnhancedRender,bindLightweightTextInputs,scheduleArtworkRender,strengthenArtworkTypography,removePosterExplanationCopy};
})();