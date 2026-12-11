/* My Best 10 "Poster Mosaic": the ranking as a wall of posters (#1 large), with a compact title index. */
(()=>{
  const THEME='poster-mosaic';
  const palette={bg:'#0d1014',fg:'#fffdf8',muted:'#eee2cf',line:'#c5a46e',accent:'#e0b86e',border:'#c5a46e',dark:true};
  function roundRect(ctx,x,y,w,h,r){ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x,y,w,h,r);else ctx.rect(x,y,w,h)}
  function drawPoster(ctx,m,x,y,w,h){
    ctx.save();roundRect(ctx,x,y,w,h,14);ctx.clip();ctx.fillStyle='#1c2128';ctx.fillRect(x,y,w,h);
    const img=artworkImage(posterArtworkUrl(m),m);
    if(img?.complete&&img.naturalWidth){const s=Math.max(w/img.naturalWidth,h/img.naturalHeight),sw=w/s,sh=h/s;ctx.drawImage(img,(img.naturalWidth-sw)/2,(img.naturalHeight-sh)/2,sw,sh,x,y,w,h)}
    if(!(img?.complete&&img.naturalWidth)){const t=artworkMovieTitle(m);ctx.fillStyle='#fffdf8';ctx.textAlign='center';ctx.textBaseline='middle';const fit=fittedLines(ctx,t,w-40,4,w>400?54:34,22,artSans,700);writeLines(ctx,t,x+w/2,y+h/2-fit.lines.length*fit.size*.55,w-40,4,w>400?54:34,22,artSans,700,1.12)}
    ctx.restore();
  }
  function badge(ctx,slot,rank,size){const x=slot.x,y=slot.y;
    /* Refined rank mark: a small dark tab on the poster's top-left corner with a serif numeral and a thin gold rule. */
    const big=size>40,fs=big?76:52,tw=big?(rank>9?112:84):(rank>9?96:66),th=big?104:78;
    ctx.save();roundRect(ctx,slot.x,slot.y,slot.w,slot.h,slot.r);ctx.clip();
    const g=ctx.createLinearGradient(x,y,x,y+th);g.addColorStop(0,'rgba(10,12,15,.94)');g.addColorStop(1,'rgba(10,12,15,.78)');
    ctx.fillStyle=g;ctx.fillRect(x,y,tw,th);
    const gold=rank<=3?'#e6c27a':'rgba(255,253,248,.7)';
    ctx.fillStyle=gold;ctx.fillRect(x,y+th-3,tw,3);
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=rank<=3?'#e6c27a':'#fffdf8';
    ctx.font=`500 ${fs}px ${artSerif}`;
    ctx.fillText(String(rank),x+tw/2,y+th/2-2);
    ctx.restore();
  }
  function render(movies){
    const c=document.getElementById('artCanvas'),ctx=c.getContext('2d');
    const fontKey=artValue('fontStyle')||'modern',font=artFonts[fontKey]||artFonts.modern;
    c.width=1600;c.height=2000;const w=1600,h=2000;
    artPalettes[THEME]=palette;
    ctx.fillStyle=palette.bg;ctx.fillRect(0,0,w,h);
    const g=ctx.createRadialGradient(w/2,0,100,w/2,0,1300);g.addColorStop(0,'rgba(224,184,110,.16)');g.addColorStop(1,'rgba(224,184,110,0)');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
    ctx.textBaseline='top';ctx.textAlign='center';ctx.fillStyle=palette.fg;
    const title=artValue('title').trim()||'私の2026年ベスト10';
    const th=writeLines(ctx,title,w/2,150,1300,2,112,52,font.title,font.titleWeight,1.04,true);
    const note=artValue('sub').trim();let top=150+th+70;
    if(note){ctx.fillStyle=palette.muted;const nh=writeLines(ctx,note,w/2,top-30,1200,2,48,34,artSans,600);top+=nh;ctx.fillStyle=palette.fg}
    const items=(movies||[]).slice(0,10),pad=56,gap=14,cols=5,cw=(w-pad*2-gap*(cols-1))/cols,ch=cw*1.68,gridH=ch*3+gap*2;
    const footerY=h-120,titleBottom=top-70;
    top=Math.max(titleBottom+60,titleBottom+(footerY-20-titleBottom-gridH)/2);
    const cell=(col,row)=>({x:pad+col*(cw+gap),y:top+row*(ch+gap)});
    window.artworkCells=[];
    const big=cell(0,0),bw=cw*2+gap,bh=ch*2+gap;
    const slots=[{x:big.x,y:big.y,w:bw,h:bh,r:20}];
    for(const [col,row] of [[2,0],[3,0],[4,0],[2,1],[3,1],[4,1],[0,2],[1,2],[2,2]]){const p=cell(col,row);slots.push({x:p.x,y:p.y,w:cw,h:ch,r:15})}
    if(!items.length){slots.forEach(s=>{roundRect(ctx,s.x,s.y,s.w,s.h,s.r);ctx.fillStyle='rgba(255,253,248,.05)';ctx.fill()});ctx.fillStyle=palette.muted;ctx.textAlign='center';ctx.font=`600 40px ${artSans}`;ctx.fillText('映画を追加すると、ここに表示されます',w/2,top+bh+gap+ch*.45)}
    items.forEach((m,i)=>{const s=slots[i];window.artworkCells.push({x:s.x,y:s.y,w:s.w,h:s.h});drawPoster(ctx,m,s.x,s.y,s.w,s.h);badge(ctx,s,i+1,i===0?44:32)});
    // Title index in the last two cells of the bottom row.
    const idx=cell(3,2),iw=cw*2+gap,ih=ch;
    ctx.save();roundRect(ctx,idx.x,idx.y,iw,ih,15);ctx.fillStyle='rgba(255,253,248,.06)';ctx.fill();ctx.strokeStyle='rgba(197,164,110,.55)';ctx.lineWidth=2;ctx.stroke();ctx.clip();
    ctx.textAlign='left';ctx.textBaseline='middle';const line=ih/10.6;
    items.forEach((m,i)=>{const y=idx.y+line*(i+.8);ctx.fillStyle=i<3?'#e0b86e':palette.muted;ctx.font=`500 ${Math.round(line*.66)}px ${artSerif}`;ctx.fillText(String(i+1),idx.x+22,y);ctx.fillStyle=palette.fg;ctx.font=`${font.movieWeight||600} ${Math.round(line*.56)}px ${font.movie}`;
      let t=artworkMovieTitle(m);const maxW=iw-96;while(t.length>2&&ctx.measureText(t).width>maxW)t=t.slice(0,-1);if(t!==artworkMovieTitle(m))t=t.replace(/.$/,'…');ctx.fillText(t,idx.x+74,y)});
    ctx.restore();
    drawBrand(ctx,w,h,THEME,footerY);drawShareFooter(ctx,w,h,palette);
    c.setAttribute('aria-label',title+'。'+items.map((m,i)=>(i+1)+'位 '+artworkMovieTitle(m)).join('、'));
    if(window.CinemapCinemaTemplates?.scheduleArtworkBlob)window.CinemapCinemaTemplates.scheduleArtworkBlob(c);
  }
  function install(){
    if(!window.CinemapCinemaTemplates){setTimeout(install,40);return}
    const previous=drawArtwork;
    drawArtwork=function(movies){
      if((artValue('theme')||'')!==THEME)return previous(movies);
      artworkMovies=(movies||[]).slice(0,10);artworkRatingLookup=buildArtworkRatingLookup(artworkMovies);
      render(movies);
    };
  }
  install();
})();
