/* My Best 10 poster layouts (selected under "レイアウト"; the chosen template only supplies the background and colors).
   posters are never cropped to a taller frame (2:3 cells): mosaic = 4x3 grid + index, tiers = size tiers + index. */
(()=>{
  const LAYOUT_KEYS=['mosaic','tiers'];
  const GAP=14,CW=1600;
  let pal={dark:true,fg:'#fffdf8',muted:'#eee2cf',line:'#c5a46e',accent:'#e0b86e'};
  function roundRect(ctx,x,y,w,h,r){ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x,y,w,h,r);else ctx.rect(x,y,w,h)}
  function drawPoster(ctx,m,x,y,w,h){
    ctx.save();roundRect(ctx,x,y,w,h,14);ctx.clip();ctx.fillStyle=pal.dark?'#1c2128':'#ddd3c2';ctx.fillRect(x,y,w,h);
    const img=artworkImage(posterArtworkUrl(m),m);
    if(img?.complete&&img.naturalWidth){const s=Math.max(w/img.naturalWidth,h/img.naturalHeight),sw=w/s,sh=h/s;ctx.drawImage(img,(img.naturalWidth-sw)/2,(img.naturalHeight-sh)/2,sw,sh,x,y,w,h)}
    if(!(img?.complete&&img.naturalWidth)){const t=artworkMovieTitle(m);ctx.fillStyle=pal.fg;ctx.textAlign='center';ctx.textBaseline='middle';const fit=fittedLines(ctx,t,w-40,4,w>400?54:34,22,artSans,700);writeLines(ctx,t,x+w/2,y+h/2-fit.lines.length*fit.size*.55,w-40,4,w>400?54:34,22,artSans,700,1.12)}
    ctx.restore();
  }
<<<<<<< HEAD
  function badge(ctx,slot,rank,caption,font){
    /* Rank numeral at the poster's bottom-left over a soft dark fade: large for 1-3 (gold / silver / bronze), small for 4-10.
       Optional caption: the title (original or Japanese, per the display setting) beside the numeral. */
=======
  function badge(ctx,slot,rank){
    /* Rank numeral at the poster's bottom-left over a soft dark fade: large for 1-3 (gold / silver / bronze), small for 4-10. */
>>>>>>> origin/main
    const top3=rank<=3,fs=Math.round(slot.w*(top3?.5:.27)),pd=Math.round(slot.w*.055);
    ctx.save();roundRect(ctx,slot.x,slot.y,slot.w,slot.h,slot.r);ctx.clip();
    const fh=Math.round(fs*(top3?1.55:1.9)),y0=slot.y+slot.h-fh,g=ctx.createLinearGradient(0,y0,0,slot.y+slot.h);
    g.addColorStop(0,'rgba(6,8,10,0)');g.addColorStop(1,'rgba(6,8,10,'+(top3?.84:.72)+')');ctx.fillStyle=g;ctx.fillRect(slot.x,y0,slot.w,fh);
    ctx.textAlign='left';ctx.textBaseline='alphabetic';ctx.font=`${top3?500:400} ${fs}px ${artSerif}`;
    ctx.fillStyle=top3?['#e6c27a','#d3d8de','#d39470'][rank-1]:'#fffdf8';
    ctx.shadowColor='rgba(0,0,0,.55)';ctx.shadowBlur=Math.round(fs*.12);
<<<<<<< HEAD
    const baseY=slot.y+slot.h-Math.round(fs*(top3?.12:.2));ctx.fillText(String(rank),slot.x+pd,baseY);
    if(caption){
      const nx=slot.x+pd+ctx.measureText(String(rank)).width+Math.round(slot.w*.04),maxW=slot.x+slot.w-pd-nx;
      if(maxW>40){const fit=fittedLines(ctx,caption,maxW,2,Math.round(slot.w*(top3?.06:.075)),15,font.movie,font.movieWeight||600);
        ctx.shadowBlur=6;ctx.fillStyle='#fffdf8';ctx.font=`${font.movieWeight||600} ${fit.size}px ${font.movie}`;ctx.textBaseline='alphabetic';
        const lh=fit.size*1.2;fit.lines.forEach((ln,i)=>ctx.fillText(ln,nx,baseY-(fit.lines.length-1-i)*lh))}
    }
=======
    ctx.fillText(String(rank),slot.x+pd,slot.y+slot.h-Math.round(fs*(top3?.12:.2)));
>>>>>>> origin/main
    ctx.restore();
  }
  const slot=(x,y,w,r)=>({x,y,w,h:w*1.5,r:r||15});
  const LAYOUTS={
    /* 4 columns x 3 rows, 10 posters, index in the last two cells. */
    mosaic:av=>{const w=Math.min((CW-2*40-3*GAP)/4,(av-2*GAP)/4.5),x0=(CW-(4*w+3*GAP))/2,h=w*1.5,slots=[];
      for(let k=0;k<10;k++){const r=Math.floor(k/4),c=k%4;slots.push(slot(x0+c*(w+GAP),r*(h+GAP),w,k?15:18))}
      return{slots,idx:{x:x0+2*(w+GAP),y:2*(h+GAP),w:2*w+GAP,h},height:3*h+2*GAP}},
<<<<<<< HEAD
    /* Tier 1: 3 large; tier 2: 4 posters spanning the same width; tier 3: 3 posters centered (no index: titles are captions on the posters). */
    tiers:av=>{const w1=Math.min((CW-2*40-2*GAP)/3,(av-1.25*GAP)/3.75),rowW=3*w1+2*GAP,x0=(CW-rowW)/2,w2=(rowW-3*GAP)/4,h1=w1*1.5,h2=w2*1.5,slots=[];
      for(let i=0;i<3;i++)slots.push(slot(x0+i*(w1+GAP),0,w1,i?15:18));
      for(let i=0;i<4;i++)slots.push(slot(x0+i*(w2+GAP),h1+GAP,w2));
      const y3=h1+h2+2*GAP,x3=(CW-(3*w2+2*GAP))/2;for(let i=0;i<3;i++)slots.push(slot(x3+i*(w2+GAP),y3,w2));
      return{slots,idx:null,caption:true,height:y3+h2}}
=======
    /* Tier 1: 3 large; tier 2: 4 posters spanning the same width; tier 3: 3 posters centered (no index: the posters carry the titles). */
    tiers:()=>{const w1=390,rowW=3*w1+2*GAP,x0=(CW-rowW)/2,w2=(rowW-3*GAP)/4,h1=w1*1.5,h2=w2*1.5,slots=[];
      for(let i=0;i<3;i++)slots.push(slot(x0+i*(w1+GAP),0,w1,i?15:18));
      for(let i=0;i<4;i++)slots.push(slot(x0+i*(w2+GAP),h1+GAP,w2));
      const y3=h1+h2+2*GAP,x3=(CW-(3*w2+2*GAP))/2;for(let i=0;i<3;i++)slots.push(slot(x3+i*(w2+GAP),y3,w2));
      return{slots,idx:null,height:y3+h2}}
>>>>>>> origin/main
  };
  /* Background comes from the selected template: its image (cinema/christmas) or its editorial background. */
  function drawTemplateBackground(ctx,w,h,theme){
    const api=window.CinemapCinemaTemplates||{};
    if(api.cinemaTemplates&&api.cinemaTemplates[theme]){
      const p=api.paletteForTheme(theme);artPalettes[theme]=p;
      const img=artworkImage(api.cinemaTemplates[theme]);
      if(img.complete&&img.naturalWidth)api.drawImageCover(ctx,img,w,h);else{ctx.fillStyle='#111318';ctx.fillRect(0,0,w,h)}
      return{p,image:true};
    }
    const p=artPalettes[theme]||artPalettes.minimal;
    ({minimal:drawMinimal,noir:drawNoir,bluegray:drawBlueGray}[theme]||drawMinimal)(ctx,w,h,p);
    const cb=artValue('cinemaBackground')||'none';drawCinemaBackground(ctx,w,h,cb);if(cb==='none')drawThemeIllustration(ctx,w,h,theme,p);
    return{p,image:false};
  }
  function render(movies,LAYOUT,THEME){
    const c=document.getElementById('artCanvas'),ctx=c.getContext('2d');
    const fontKey=artValue('fontStyle')||'modern',font=artFonts[fontKey]||artFonts.modern;
    c.width=1600;c.height=2000;const w=1600,h=2000;
    const bg=drawTemplateBackground(ctx,w,h,THEME),palette=bg.p;pal=palette;
    ctx.textBaseline='top';ctx.textAlign='center';ctx.fillStyle=palette.fg;ctx.globalAlpha=bg.image?0:1;
    const title=artValue('title').trim()||'私の2026年ベスト10';
    const th=writeLines(ctx,title,w/2,56,1400,2,92,44,font.title,font.titleWeight,1.04,true);
    const note=artValue('sub').trim();let top=56+th+40;
    if(note){ctx.fillStyle=palette.muted;const nh=writeLines(ctx,note,w/2,top-8,1300,2,42,30,artSans,600);top+=nh+16;ctx.fillStyle=palette.fg}
    ctx.globalAlpha=1;
<<<<<<< HEAD
    const items=(movies||[]).slice(0,10),footerY=h-100,avail=footerY-24-top,L=LAYOUTS[LAYOUT](avail),gridH=L.height;
    top+=Math.max(0,(avail-gridH)/2);
    /* No backing panel: the template background stays visible; a soft shadow keeps the heading readable on images. */
    if(bg.image){ctx.save();ctx.fillStyle=palette.fg;ctx.textBaseline='top';ctx.textAlign='center';ctx.shadowColor=palette.dark?'rgba(0,0,0,.75)':'rgba(255,250,240,.9)';ctx.shadowBlur=18;writeLines(ctx,title,w/2,56,1400,2,92,44,font.title,font.titleWeight,1.04,true);if(note){ctx.fillStyle=palette.muted;writeLines(ctx,note,w/2,56+th+32,1300,2,42,30,artSans,600)}ctx.restore()}
    const slots=L.slots.map(q=>({...q,y:q.y+top})),idx=L.idx&&{...L.idx,y:L.idx.y+top};
    window.artworkCells=[];
    if(!items.length){slots.forEach(q=>{roundRect(ctx,q.x,q.y,q.w,q.h,q.r);ctx.fillStyle=palette.dark?'rgba(255,253,248,.05)':'rgba(0,0,0,.05)';ctx.fill()});ctx.fillStyle=palette.muted;ctx.textAlign='center';ctx.font=`600 40px ${artSans}`;ctx.fillText('映画を追加すると、ここに表示されます',w/2,top+gridH/2)}
    items.forEach((m,i)=>{const q=slots[i];window.artworkCells.push({x:q.x,y:q.y,w:q.w,h:q.h});drawPoster(ctx,m,q.x,q.y,q.w,q.h);badge(ctx,q,i+1,L.caption?artworkMovieTitle(m):'',font)});
=======
    const items=(movies||[]).slice(0,10),L=LAYOUTS[LAYOUT](),gridH=L.height;
    const footerY=h-120,titleBottom=top-70;
    top=Math.max(titleBottom+60,titleBottom+(footerY-20-titleBottom-gridH)/2);
    if(bg.image){ctx.save();const sy=54,sb=Math.min(h-60,top+gridH+46);ctx.fillStyle=palette.dark?'rgba(4,6,8,.62)':'rgba(249,244,234,.80)';roundRect(ctx,28,sy,w-56,sb-sy,24);ctx.fill();ctx.restore();ctx.fillStyle=palette.fg;ctx.textBaseline='top';ctx.textAlign='center';writeLines(ctx,title,w/2,150,1300,2,112,52,font.title,font.titleWeight,1.04,true);if(note){ctx.fillStyle=palette.muted;writeLines(ctx,note,w/2,150+th+40,1200,2,48,34,artSans,600)}}
    const slots=L.slots.map(q=>({...q,y:q.y+top})),idx=L.idx&&{...L.idx,y:L.idx.y+top};
    window.artworkCells=[];
    if(!items.length){slots.forEach(q=>{roundRect(ctx,q.x,q.y,q.w,q.h,q.r);ctx.fillStyle=palette.dark?'rgba(255,253,248,.05)':'rgba(0,0,0,.05)';ctx.fill()});ctx.fillStyle=palette.muted;ctx.textAlign='center';ctx.font=`600 40px ${artSans}`;ctx.fillText('映画を追加すると、ここに表示されます',w/2,top+gridH/2)}
    items.forEach((m,i)=>{const q=slots[i];window.artworkCells.push({x:q.x,y:q.y,w:q.w,h:q.h});drawPoster(ctx,m,q.x,q.y,q.w,q.h);badge(ctx,q,i+1)});
>>>>>>> origin/main
    if(idx){
    // Title index: every title shrinks to fit its line instead of being cut off.
    const iw=idx.w,ih=idx.h,numW=Math.round(Math.min(74,iw*.2));
    ctx.save();roundRect(ctx,idx.x,idx.y,iw,ih,15);ctx.fillStyle=palette.dark?'rgba(255,253,248,.06)':'rgba(255,255,255,.55)';ctx.fill();ctx.strokeStyle=palette.line;ctx.lineWidth=2;ctx.stroke();ctx.clip();
    ctx.textAlign='left';ctx.textBaseline='middle';const line=ih/10.6,pd=Math.round(Math.min(22,iw*.05));
    items.forEach((m,i)=>{const y=idx.y+line*(i+.8);ctx.fillStyle=i<3?palette.accent:palette.muted;ctx.font=`500 ${Math.round(Math.min(line*.66,iw*.12))}px ${artSerif}`;ctx.fillText(String(i+1),idx.x+pd,y);ctx.fillStyle=palette.fg;
      const t=artworkMovieTitle(m),maxW=iw-numW-pd-pd;let fs=Math.round(Math.min(line*.56,40));const setF=()=>{ctx.font=`${font.movieWeight||600} ${fs}px ${font.movie}`};setF();
      while(fs>15&&ctx.measureText(t).width>maxW){fs--;setF()}
      let u=t;while(u.length>2&&ctx.measureText(u).width>maxW)u=u.slice(0,-1);if(u!==t)u=u.replace(/.$/,'…');ctx.fillText(u,idx.x+pd+numW,y)});
    ctx.restore();
    }
    drawBrand(ctx,w,h,THEME,footerY);drawShareFooter(ctx,w,h,palette);
    c.setAttribute('aria-label',title+'。'+items.map((m,i)=>(i+1)+'位 '+artworkMovieTitle(m)).join('、'));
    if(window.CinemapCinemaTemplates?.scheduleArtworkBlob)window.CinemapCinemaTemplates.scheduleArtworkBlob(c);
  }
  let tries=0;
  function install(){
    /* Wrap last (outermost): wait for the template and art-direction wrappers, which also replace drawArtwork. */
    const ready=window.CinemapCinemaTemplates&&/baseFillText/.test(String(window.drawArtwork));
    if(!ready&&tries++<80){setTimeout(install,60);return}
    if(!window.CinemapCinemaTemplates)return;
    const previous=window.drawArtwork;
    window.drawArtwork=drawArtwork=function(movies){
      const LAYOUT=artValue('layout')||'';if(!LAYOUT_KEYS.includes(LAYOUT))return previous(movies);const THEME=artValue('theme')||'minimal';
      artworkMovies=(movies||[]).slice(0,10);artworkRatingLookup=buildArtworkRatingLookup(artworkMovies);
      render(movies,LAYOUT,THEME);
    };
  }
  install();
})();
