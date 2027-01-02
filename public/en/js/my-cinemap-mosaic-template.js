/* My Best 10 poster layouts (selected under "レイアウト"; the chosen template only supplies the background and colors).
   posters are never cropped to a taller frame (2:3 cells): mosaic = 4x3 grid + index, tiers = size tiers + index. */
(()=>{
  const LAYOUT_KEYS=['mosaic','tiers'];
  const GAP=14,CW=1600,MX=90,MY=48;/* MX: side margin so the template background shows around the grid; MY: extra top+bottom room */
  let pal={dark:true,fg:'#fffdf8',muted:'#eee2cf',line:'#c5a46e',accent:'#e0b86e'};
  function roundRect(ctx,x,y,w,h,r){ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x,y,w,h,r);else ctx.rect(x,y,w,h)}
  function drawPoster(ctx,m,x,y,w,h){
    ctx.save();roundRect(ctx,x,y,w,h,14);ctx.clip();ctx.fillStyle=pal.dark?'#1c2128':'#ddd3c2';ctx.fillRect(x,y,w,h);
    const img=artworkImage(posterArtworkUrl(m),m);
    if(img?.complete&&img.naturalWidth){
      const iw=img.naturalWidth,ih=img.naturalHeight,ratio=(iw/ih)/(w/h);
      if(Math.abs(ratio-1)<=.03){/* ~2:3 like most TMDB posters: a hairline trim is invisible */
        const s=Math.max(w/iw,h/ih),sw=w/s,sh=h/s;ctx.drawImage(img,(iw-sw)/2,(ih-sh)/2,sw,sh,x,y,w,h)}
      else{/* other shapes (e.g. B-series 1:1.414 posters): show the whole poster; its own edge pixels fill the thin leftover bars */
        const s=Math.min(w/iw,h/ih),dw=iw*s,dh=ih*s,dx=x+(w-dw)/2,dy=y+(h-dh)/2;
        /* extend the poster's own edge pixels into the leftover bars so they read as part of the poster, not as a dark margin */
        if(dy>y+.5){ctx.drawImage(img,0,0,iw,2,x,y,w,dy-y+1);ctx.drawImage(img,0,ih-2,iw,2,x,dy+dh-1,w,y+h-(dy+dh)+1)}
        if(dx>x+.5){ctx.drawImage(img,0,0,2,ih,x,y,dx-x+1,h);ctx.drawImage(img,iw-2,0,2,ih,dx+dw-1,y,x+w-(dx+dw)+1,h)}
        ctx.drawImage(img,dx,dy,dw,dh)}
    }
    if(!(img?.complete&&img.naturalWidth)){const t=artworkMovieTitle(m);ctx.fillStyle=pal.fg;ctx.textAlign='center';ctx.textBaseline='middle';const fit=fittedLines(ctx,t,w-40,4,w>400?54:34,22,artSans,700);writeLines(ctx,t,x+w/2,y+h/2-fit.lines.length*fit.size*.55,w-40,4,w>400?54:34,22,artSans,700,1.12)}
    ctx.restore();
  }
  function badge(ctx,slot,rank,caption,font){
    /* Rank numeral at the poster's bottom-left over a soft dark fade: large for 1-3 (gold / silver / bronze), small for 4-10.
       Optional caption: the title (original or Japanese, per the display setting) beside the numeral. */
    const showRank=artShowRank();if(!showRank&&!caption)return;
    const top3=rank<=3,fs=Math.round(slot.w*(top3?.37:.2)),pd=Math.round(slot.w*.055);
    ctx.save();roundRect(ctx,slot.x,slot.y,slot.w,slot.h,slot.r);ctx.clip();
    const fh=Math.round(fs*(top3?1.3:1.6)),y0=slot.y+slot.h-fh,g=ctx.createLinearGradient(0,y0,0,slot.y+slot.h);
    g.addColorStop(0,'rgba(6,8,10,0)');g.addColorStop(1,'rgba(6,8,10,'+(top3?.5:.42)+')');ctx.fillStyle=g;ctx.fillRect(slot.x,y0,slot.w,fh);
    ctx.textAlign='left';ctx.textBaseline='alphabetic';ctx.font=`${top3?500:400} ${fs}px ${artSerif}`;
    ctx.fillStyle=top3?['#e6c27a','#d3d8de','#d39470'][rank-1]:'#fffdf8';
    ctx.shadowColor='rgba(0,0,0,.4)';ctx.shadowBlur=Math.round(fs*.05);
    const baseY=slot.y+slot.h-Math.round(fs*(top3?.12:.2));if(showRank)ctx.fillText(String(rank),slot.x+pd,baseY);
    if(caption){
      const nx=slot.x+pd+(showRank?ctx.measureText(String(rank)).width+Math.round(slot.w*.04):0),maxW=slot.x+slot.w-pd-nx;
      if(maxW>40){const fit=fittedLines(ctx,caption,maxW,2,Math.round(slot.w*(top3?.06:.075)),15,font.movie,font.movieWeight||600);
        ctx.shadowBlur=6;ctx.fillStyle='#fffdf8';ctx.font=`${font.movieWeight||600} ${fit.size}px ${font.movie}`;ctx.textBaseline='alphabetic';
        const lh=fit.size*1.2;fit.lines.forEach((ln,i)=>ctx.fillText(ln,nx,baseY-(fit.lines.length-1-i)*lh))}
    }
    ctx.restore();
  }
  function ratingPill(ctx,q,m){
    /* MY Rating on mosaic/tiers posters: a small dark pill at the poster's bottom-right (rank numeral sits bottom-left). */
    const r=document.getElementById('showMyRating')?.checked?artworkRating(m):null;if(r===null||r===undefined)return;
    const fs=Math.round(Math.max(22,q.w*.1)),txt='\u2605 '+r.toFixed(1),pd=Math.round(fs*.45);
    ctx.save();ctx.font=`700 ${fs}px ${artSans}`;const bw=ctx.measureText(txt).width+pd*2,bh=fs*1.5,m5=Math.round(q.w*.05),bx=q.x+q.w-bw-m5,by=q.y+q.h-bh-m5;
    roundRect(ctx,bx,by,bw,bh,bh/2);ctx.fillStyle='rgba(6,8,10,.72)';ctx.fill();
    ctx.fillStyle='#e6c27a';ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillText(txt,bx+pd,by+bh/2+1);ctx.restore();
  }
  const slot=(x,y,w,r)=>({x,y,w,h:w*1.5,r:r||15});
  const LAYOUTS={
    /* 4 columns x 3 rows, 10 posters, index in the last two cells. */
    mosaic:av=>{const w=Math.min((CW-2*MX-3*GAP)/4,(av-2*GAP)/4.5),x0=(CW-(4*w+3*GAP))/2,h=w*1.5,slots=[];
      for(let k=0;k<10;k++){const r=Math.floor(k/4),c=k%4;slots.push(slot(x0+c*(w+GAP),r*(h+GAP),w,k?15:18))}
      return{slots,idx:{x:x0+2*(w+GAP),y:2*(h+GAP),w:2*w+GAP,h,cols:2},height:3*h+2*GAP}},
    /* Tier 1: 3 large. Below it a block of two tiers: 3 posters, then 4 smaller ones, with the title index in a
       narrow column on the right that spans both tiers (its right edge lines up with tier 1). */
    tiers:av=>{const R=.62;
      /* height(W)=1.5*(w1+w2+w3)+2*GAP with w1=(W-2G)/3, w2=(R*W-2G)/3, w3=(R*W-3G)/4: solve for the widest W that fits. */
      const k=1.5*(1/3+R/3+R/4),c=1.5*(2*GAP/3+2*GAP/3+3*GAP/4)-2*GAP,Wf=Math.min(CW-2*MX,(av+c)/k),
        w1=(Wf-2*GAP)/3,Wr=R*Wf,w2=(Wr-2*GAP)/3,w3=(Wr-3*GAP)/4,h1=w1*1.5,h2=w2*1.5,h3=w3*1.5,x0=(CW-Wf)/2,slots=[];
      for(let i=0;i<3;i++)slots.push(slot(x0+i*(w1+GAP),0,w1,i?15:18));
      for(let i=0;i<3;i++)slots.push(slot(x0+i*(w2+GAP),h1+GAP,w2));
      const y3=h1+h2+2*GAP;for(let i=0;i<4;i++)slots.push(slot(x0+i*(w3+GAP),y3,w3));
      return{slots,idx:{x:x0+Wr+GAP,y:h1+GAP,w:Wf-Wr-GAP,h:h2+GAP+h3},caption:false,height:y3+h3}}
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
    const title=artValue('title').trim()||'My Best 10 of 2026';
    window.artworkHeadingBox={left:w,right:0,top:h,bottom:0};
    const th=writeLines(ctx,title,w/2,56,1400,2,92,44,font.title,font.titleWeight,1.04,true);
    const note=artValue('sub').trim();let top=56+th+40;
    if(note){ctx.fillStyle=palette.muted;const nh=writeLines(ctx,note,w/2,top-8,1300,2,42,30,artSans,600);top+=nh+16;ctx.fillStyle=palette.fg}
    ctx.globalAlpha=1;
    const items=(movies||[]).slice(0,10),footerY=h-100,avail=footerY-24-top,L=LAYOUTS[LAYOUT](avail-MY),gridH=L.height;
    top+=Math.max(0,(avail-gridH)/2);
    /* No backing panel: the template background stays visible; a soft shadow keeps the heading readable on images. */
    if(bg.image){ctx.save();ctx.fillStyle=palette.fg;ctx.textBaseline='top';ctx.textAlign='center';ctx.shadowColor=palette.dark?'rgba(0,0,0,.75)':'rgba(255,250,240,.9)';ctx.shadowBlur=18;writeLines(ctx,title,w/2,56,1400,2,92,44,font.title,font.titleWeight,1.04,true);if(note){ctx.fillStyle=palette.muted;writeLines(ctx,note,w/2,56+th+32,1300,2,42,30,artSans,600)}ctx.restore()}
    const slots=L.slots.map(q=>({...q,y:q.y+top})),idx=L.idx&&{...L.idx,y:L.idx.y+top};
    window.artworkCells=[];
    if(!items.length){slots.forEach(q=>{roundRect(ctx,q.x,q.y,q.w,q.h,q.r);ctx.fillStyle=palette.dark?'rgba(255,253,248,.05)':'rgba(0,0,0,.05)';ctx.fill()});ctx.fillStyle=palette.muted;ctx.textAlign='center';ctx.font=`600 40px ${artSans}`;ctx.fillText('Add movies and they will appear here',w/2,top+gridH/2)}
    items.forEach((m,i)=>{const q=slots[i];window.artworkCells.push({x:q.x,y:q.y,w:q.w,h:q.h});drawPoster(ctx,m,q.x,q.y,q.w,q.h);badge(ctx,q,i+1,L.caption?artworkMovieTitle(m):'',font);ratingPill(ctx,q,m)});
    if(idx){
    // Title index: every title shrinks to fit its line instead of being cut off.
    const iw=idx.w,ih=idx.h,showRank=artShowRank(),cols=idx.cols||1,per=Math.ceil(10/cols),cw=iw/cols,numW=showRank?Math.round(Math.min(74,cw*(cols>1?.13:.13))):0;
    ctx.save();roundRect(ctx,idx.x,idx.y,iw,ih,15);ctx.fillStyle=palette.dark?'rgba(8,6,10,.4)':'rgba(255,255,255,.55)';ctx.fill();ctx.strokeStyle=palette.line;ctx.lineWidth=2;ctx.stroke();ctx.clip();
    ctx.textAlign='left';ctx.textBaseline='middle';const tight=cols>1,line=ih/(per+(tight?.2:.6)),pd=Math.round(Math.min(22,cw*(cols>1?.025:.04)));
    /* One shared size for every title; a title that does not fit on one line wraps onto a second line (never cut). */
    const maxW0=cw-numW-pd-pd;
    /* Line breaking for one title: a single line if it fits, otherwise the best two-line split. Natural separators
       (space, middle dot, colon, slash...) win; then a change of script (katakana -> kanji/hiragana); a cut inside a word is
       the last resort. Both halves must fit, no half may be a single character and a line never starts with a small kana,
       a long-vowel mark or closing punctuation. */
    const SEP=/[ 　・:：!！?？/／\-－、,，]/,NOSTART=/[ーぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ、。）」』!！?？・:：/／]/;
    const kind=c=>/[゠-ヿ]/.test(c)?'k':/[぀-ゟ]/.test(c)?'h':/[一-鿿]/.test(c)?'c':/[A-Za-z0-9]/.test(c)?'a':'o';
    let allowArb=false;/* first pass: never cut inside a word; only if that makes everything too small */
    /* Up to three lines: the shared size can stay large when a long title takes a third line. */
    const wrap=(t,fsz)=>{ctx.font=`${font.movieWeight||600} ${fsz}px ${font.movie}`;
      const w=x=>ctx.measureText(x).width;
      if(w(t)<=maxW0)return[t];
      const pen=(s,k)=>{const natural=SEP.test(s[k-1])||SEP.test(s[k]),script=kind(s[k-1])!==kind(s[k]);
        if(!natural&&!script&&!allowArb)return null;return natural?0:script?.35:.9};
      const split=(s,n)=>{
        if(w(s)<=maxW0)return{lines:[s],score:w(s)/maxW0};
        if(n<2)return null;
        let best=null;
        for(let k=2;k<=s.length-2;k++){
          if(NOSTART.test(s[k]))continue;
          const a=s.slice(0,k).trim();if(a.length<2||w(a)>maxW0)continue;
          const pn=pen(s,k);if(pn===null)continue;
          const rest=split(s.slice(k).trim(),n-1);if(!rest||rest.lines[0].length<2&&rest.lines.length>1)continue;
          if(rest.lines.length===1&&rest.lines[0].length<2)continue;
          const score=Math.max(w(a)/maxW0,rest.score)+pn+.25*rest.lines.length;
          if(!best||score<best.score)best={lines:[a,...rest.lines],score};
        }
        return best};
      const r=split(t,3);return r&&r.lines};
    let idxFs=Math.round(Math.min(line*(tight?.5:.46),tight?48:46));
    const fitAll=()=>items.every(m=>{const l=wrap(artworkMovieTitle(m),idxFs);return l&&idxFs*1.16*l.length<=line*(tight?1.2:1.12)});
    const base0=idxFs;
    while(idxFs>16&&!fitAll())idxFs--;/* one shared size for every title: the largest at which all of them break cleanly */
    if(idxFs<Math.round(base0*.5)){allowArb=true;idxFs=base0;while(idxFs>16&&!fitAll())idxFs--}
    items.forEach((m,i)=>{const col=Math.floor(i/per),x0=idx.x+col*cw,y=idx.y+line*(i%per+(tight?.6:.8));ctx.fillStyle=i<3?palette.accent:palette.muted;ctx.font=`500 ${Math.round(Math.min(line*.66,cw*.12))}px ${artSerif}`;if(showRank)ctx.fillText(String(i+1),x0+pd,y);ctx.fillStyle=palette.fg;
      const t=artworkMovieTitle(m);let fsi=idxFs,lines=wrap(t,fsi);
      /* A title that needs 3 lines at the shared size would run into the rows above and below: shrink just that title until it fits its own row. */
      while(lines&&fsi>14&&lines.length*fsi*1.12>line*.96){fsi--;lines=wrap(t,fsi)}
      if(!lines){ctx.font=`${font.movieWeight||600} ${fsi}px ${font.movie}`;let u=t;while(u.length>2&&ctx.measureText(u).width>maxW0)u=u.slice(0,-1);lines=[u.replace(/.$/,'\u2026')]}
      ctx.font=`${font.movieWeight||600} ${fsi}px ${font.movie}`;const lh=fsi*(lines.length>2?1.12:1.16);
      lines.forEach((ln,k)=>ctx.fillText(ln,x0+pd+numW,y+(k-(lines.length-1)/2)*lh))});
    ctx.restore();
    }
    drawBrand(ctx,w,h,THEME,footerY);drawShareFooter(ctx,w,h,palette);
    c.setAttribute('aria-label',title+'. '+items.map((m,i)=>(i+1)+'. '+artworkMovieTitle(m)).join(', '));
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
