/* My Cinelva: editorial ranking export using text and original decorative artwork. */
const artPalettes = {
  minimal: {bg:'#f3efe7', fg:'#1f1d19', muted:'#7b746c', line:'#d3cab9', accent:'#b9aa8d', border:'#b9aa8d', dark:false},
  noir: {bg:'#1b1c1d', fg:'#f4efe6', muted:'#b9b0a5', line:'#514c46', accent:'#b8955d', border:'#8d744d', dark:true},
  burgundy: {bg:'#57252d', fg:'#f7eee4', muted:'#d4bdb2', line:'#87505a', accent:'#c89a68', border:'#a66f52', dark:true},
  bluegray: {bg:'#d9dfe3', fg:'#1d2730', muted:'#697681', line:'#aab4bb', accent:'#827665', border:'#8c9296', dark:false}
};
let artworkFile=null, artworkRevision=0, artworkURL=null, artworkRatingLookup=new Map();
const artValue=id=>document.getElementById(id)?.value||'';
const artShowRank=()=>document.getElementById('showRank')?.checked!==false;
const artDisplay='"Bodoni 72",Didot,"Hoefler Text","Times New Roman",serif';
const artBodySerif='"Iowan Old Style",Palatino,"Palatino Linotype","Yu Mincho",serif';
const artNumber='"Avenir Next","Helvetica Neue",Arial,sans-serif';
const artSerif=artBodySerif;
const artSans='"Avenir Next","Helvetica Neue","Hiragino Sans","Yu Gothic",Meiryo,sans-serif';
const artFonts={
  clean:{title:artSans,movie:artSans,titleWeight:650,movieWeight:650},
  // Give the third option a rounded-gothic feel, clearly separate from both serif styles
  // and the clean geometric sans option.
  classic:{title:'"Hiragino Maru Gothic ProN","Hiragino Maru Gothic Pro","Yu Gothic","Hiragino Sans",Meiryo,sans-serif',movie:'"Hiragino Maru Gothic ProN","Hiragino Maru Gothic Pro","Yu Gothic","Hiragino Sans",Meiryo,sans-serif',titleWeight:400,movieWeight:400}
};
// Bundled OFL poster fonts (JIS X 0208 subsets in assets/fonts, loaded only when chosen); missing glyphs fall back to a heavy gothic.
artFonts.reggae={title:'"Reggae One","Hiragino Kaku Gothic ProN","Hiragino Sans","Yu Gothic",Meiryo,sans-serif',movie:'"Reggae One","Hiragino Kaku Gothic ProN","Hiragino Sans","Yu Gothic",Meiryo,sans-serif',titleWeight:400,movieWeight:400};
artFonts.stick={title:'"Stick","Hiragino Kaku Gothic ProN","Hiragino Sans","Yu Gothic",Meiryo,sans-serif',movie:'"Stick","Hiragino Kaku Gothic ProN","Hiragino Sans","Yu Gothic",Meiryo,sans-serif',titleWeight:400,movieWeight:400};
// The former serif choice was retired; saved lists and backups that name it use the sans.
artFonts.modern=artFonts.clean;
const portraitTitleSize=84;
const portraitListTop=244;
const portraitFooterGap=54;
const rowInset=16;
const minimalPortraitTitleSize=76;
const minimalPortraitListTop=232;
const minimalPortraitRowHeight=154;
const minimalMedalScale=.86;
const minimalMetaAlpha=.74;
const minimalMovieWeight=600;
const minimalFooterGap=38;
const minimalSingleMovieSize=42;
const singleMovieSize=38;
const doublePortraitMovieSize=38;
const doubleCompactMovieSize=32;
const singleMetaSize=25;
const doubleMetaSize=24;

function rule(ctx,x,y,w,color,alpha=.5){ctx.save();ctx.globalAlpha=alpha;ctx.fillStyle=color;ctx.fillRect(x,y,w,1.5);ctx.restore()}
/*TITLE-WRAP-START*/
// Characters that must not begin a line (long vowel mark, middle dot, small kana, closing marks, separators).
const NO_LINE_START=new Set(Array.from('ー・、。，．,.!?！？）)」』】〕〉》ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ々:;：；／/'));
// Split a title into words so lines break between words, never inside "メアリー" or "オークストリート".
function titleTokens(text){
  const s=String(text||'');let toks=null;
  try{if(typeof Intl!=='undefined'&&Intl.Segmenter)toks=Array.from(new Intl.Segmenter('en',{granularity:'word'}).segment(s),x=>x.segment)}catch(e){toks=null}
  if(!toks)toks=Array.from(s);
  const out=[];
  for(const t of toks){if(out.length&&NO_LINE_START.has(Array.from(t)[0]))out[out.length-1]+=t;else out.push(t)}
  return out;
}
// Greedy word wrap. With allowSplit=false it fails (returns null) when a single word is wider than a line.
function wrapTitleTokens(ctx,tokens,maxWidth,allowSplit){
  const lines=[''],width=t=>ctx.measureText(t).width;
  for(const raw of tokens){
    let tok=raw,cur=lines[lines.length-1];
    if(!cur)tok=tok.replace(/^\s+/,'');
    if(!tok)continue;
    if(cur&&width(cur+tok)<=maxWidth){lines[lines.length-1]=cur+tok;continue}
    if(cur){lines.push('');tok=tok.replace(/^\s+/,'');if(!tok)continue}
    if(width(tok)<=maxWidth){lines[lines.length-1]=tok;continue}
    if(!allowSplit)return null;
    for(const ch of Array.from(tok)){
      const c=lines[lines.length-1];
      if(c&&width(c+ch)>maxWidth){
        const chars=Array.from(c);
        if(NO_LINE_START.has(ch)&&chars.length>1){lines[lines.length-1]=chars.slice(0,-1).join('');lines.push(chars[chars.length-1]+ch)}
        else lines.push(ch);
      }else lines[lines.length-1]=c+ch;
    }
  }
  return lines.map(l=>l.replace(/\s+$/,''));
}
function fittedLines(ctx,text,maxWidth,maxLines,size,minSize,family,weight=400,oneLine=false){
  const words=Array.from(String(text||'')),tokens=titleTokens(text);let lines=[];
  // Titles read better on one slightly smaller line than wrapped at full size (e.g. a lone "0").
  if(oneLine&&maxLines>1){
    for(let s=size;s>=Math.max(minSize,size*.72);s-=2){ctx.font=`${weight} ${s}px ${family}`;if(ctx.measureText(words.join('')).width<=maxWidth)return {lines:[words.join('')],size:s}}
  }
  // First choice: every line break falls between words, preferring two lines over a choppy third.
  for(const limit of [Math.min(2,maxLines),maxLines]){
    for(let s=size;s>=minSize;s-=2){
      ctx.font=`${weight} ${s}px ${family}`;lines=wrapTitleTokens(ctx,tokens,maxWidth,false);
      if(lines&&lines.length<=limit)return {lines,size:s};
    }
  }
  // Otherwise break inside words, but never leave a line starting with "ー" or similar.
  for(let s=size;s>=minSize;s-=2){
    ctx.font=`${weight} ${s}px ${family}`;lines=wrapTitleTokens(ctx,tokens,maxWidth,true);
    if(lines.length<=maxLines)return {lines,size:s};
  }
  lines=lines.slice(0,maxLines);let last=lines[maxLines-1];
  while(last&&ctx.measureText(last+'…').width>maxWidth)last=Array.from(last).slice(0,-1).join('');
  lines[maxLines-1]=last+'…';return {lines,size:minSize};
}
/*TITLE-WRAP-END*/
function writeLines(ctx,text,x,y,width,maxLines,size,minSize,family,weight=400,lineHeight=1.28,oneLine=false){
  const fit=fittedLines(ctx,text,width,maxLines,size,minSize,family,weight,oneLine);
  ctx.font=`${weight} ${fit.size}px ${family}`;
  fit.lines.forEach((line,i)=>ctx.fillText(line,x,y+i*fit.size*lineHeight));
  /* 見出し(タイトルとひとこと)が実際に描かれた範囲。編集枠をこの大きさに合わせる */
  const box=window.artworkHeadingBox;
  if(box&&ctx.textAlign==='center'&&fit.lines.length){
    const half=Math.max(...fit.lines.map(line=>ctx.measureText(line).width))/2,bottom=y+(fit.lines.length-1)*fit.size*lineHeight+fit.size*1.1;
    box.left=Math.min(box.left,x-half);box.right=Math.max(box.right,x+half);box.top=Math.min(box.top,y);box.bottom=Math.max(box.bottom,bottom);
  }
  return fit.lines.length*fit.size*lineHeight;
}
function drawMedal(ctx,x,y,rank,theme,scale=1){
  const colors=['#a98c56','#92969a','#a77b61'],metal=colors[rank-1];
  ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);ctx.strokeStyle=metal;ctx.fillStyle=metal;ctx.lineWidth=1.35;
  for(const side of [-1,1])for(let i=0;i<6;i++){
    const a=-1.02+i*.27,rx=side*(25+Math.cos(a)*12),ry=Math.sin(a)*27;
    ctx.save();ctx.translate(rx,ry);ctx.rotate(side*(.62-a*.18));ctx.beginPath();ctx.ellipse(0,0,6,2.2,0,0,Math.PI*2);ctx.stroke();ctx.restore();
  }
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=`400 31px ${artNumber}`;ctx.fillText(String(rank),0,0);ctx.restore();
}
function drawEditorialFrame(ctx,w,h,p){
  ctx.save();ctx.strokeStyle=p.border;ctx.globalAlpha=p.dark?.62:.58;ctx.lineWidth=1.5;ctx.strokeRect(62,48,w-124,h-96);
  ctx.restore();
}
function drawHeaderRule(ctx,w,p){
  const y=208,span=210;rule(ctx,w/2-span-28,y,span,p.line,.54);rule(ctx,w/2+28,y,span,p.line,.54);
  ctx.save();ctx.translate(w/2,y);ctx.rotate(Math.PI/4);ctx.fillStyle=p.accent;ctx.globalAlpha=.72;ctx.fillRect(-3.5,-3.5,7,7);ctx.restore();
}
function fillEditorialBackground(ctx,w,h,p,top,bottom){
  ctx.fillStyle=p.bg;ctx.fillRect(0,0,w,h);const wash=ctx.createLinearGradient(0,0,0,h);wash.addColorStop(0,top);wash.addColorStop(1,bottom);ctx.fillStyle=wash;ctx.fillRect(0,0,w,h);drawEditorialFrame(ctx,w,h,p);drawHeaderRule(ctx,w,p);
}
function drawMinimal(ctx,w,h,p){fillEditorialBackground(ctx,w,h,p,'rgba(255,255,255,.28)','rgba(154,143,124,.025)')}
function drawNoir(ctx,w,h,p){fillEditorialBackground(ctx,w,h,p,'rgba(255,255,255,.025)','rgba(0,0,0,.10)')}
function drawBurgundy(ctx,w,h,p){fillEditorialBackground(ctx,w,h,p,'rgba(255,238,218,.04)','rgba(43,10,17,.12)')}
function drawBlueGray(ctx,w,h,p){fillEditorialBackground(ctx,w,h,p,'rgba(255,255,255,.20)','rgba(80,98,113,.05)')}

function drawProjectionGlow(ctx,w,h,p,strength=.11){
  ctx.save();
  const g=ctx.createLinearGradient(70,h*.12,w*.72,h*.78);
  g.addColorStop(0,'rgba(255,244,216,0)');g.addColorStop(.34,`rgba(255,238,194,${strength})`);g.addColorStop(.68,'rgba(255,244,216,.015)');g.addColorStop(1,'rgba(255,244,216,0)');
  ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(78,h*.18);ctx.lineTo(w*.74,h*.34);ctx.lineTo(w*.56,h*.78);ctx.lineTo(96,h*.48);ctx.closePath();ctx.fill();
  ctx.restore();
}
function drawBurgundyArch(ctx,w,h,p){
  ctx.save();ctx.strokeStyle=p.accent;ctx.globalAlpha=.13;ctx.lineWidth=3;
  ctx.beginPath();ctx.ellipse(w*.78,h*.17,w*.28,h*.23,0,Math.PI,Math.PI*2);ctx.stroke();
  ctx.beginPath();ctx.ellipse(w*.78,h*.17,w*.20,h*.16,0,Math.PI,Math.PI*2);ctx.stroke();
  ctx.beginPath();ctx.arc(w*.18,h*.79,w*.22,-Math.PI*.10,Math.PI*.58);ctx.stroke();ctx.restore();
}
function drawBotanicalLines(ctx,w,h,p){
  ctx.save();ctx.strokeStyle=p.accent;ctx.fillStyle=p.accent;ctx.globalAlpha=.15;ctx.lineWidth=2;
  const stem=(x,y,flip=1)=>{ctx.beginPath();ctx.moveTo(x,y);ctx.bezierCurveTo(x+50*flip,y-120,x+36*flip,y-250,x+116*flip,y-360);ctx.stroke();for(let i=0;i<5;i++){const py=y-70-i*58,px=x+(18+i*12)*flip;ctx.save();ctx.translate(px,py);ctx.rotate(flip*(.52-i*.06));ctx.beginPath();ctx.ellipse(0,0,24,7,0,0,Math.PI*2);ctx.stroke();ctx.restore()}};
  stem(96,h-150,1);stem(w-94,380,-1);ctx.restore();
}
function drawArchiveGrid(ctx,w,h,p){
  ctx.save();ctx.strokeStyle=p.accent;ctx.globalAlpha=.09;ctx.lineWidth=1;
  for(let x=w*.56;x<w-64;x+=54){ctx.beginPath();ctx.moveTo(x,72);ctx.lineTo(x,h-72);ctx.stroke()}
  for(let y=h*.18;y<h*.80;y+=54){ctx.beginPath();ctx.moveTo(w*.50,y);ctx.lineTo(w-64,y);ctx.stroke()}
  ctx.globalAlpha=.12;ctx.beginPath();ctx.arc(w*.74,h*.27,150,0,Math.PI*2);ctx.stroke();ctx.restore();
}
function drawNoirGeometry(ctx,w,h,p){
  ctx.save();ctx.strokeStyle=p.accent;ctx.globalAlpha=.14;ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(w*.64,58);ctx.lineTo(w-84,h*.33);ctx.lineTo(w*.72,h*.54);ctx.stroke();
  ctx.beginPath();ctx.moveTo(84,h*.69);ctx.lineTo(w*.31,h*.48);ctx.lineTo(w*.43,h*.82);ctx.stroke();ctx.restore();
}
function drawThemeIllustration(ctx,w,h,theme,p){
  if(theme==='minimal'){drawProjectionGlow(ctx,w,h,p,.085);return}
  if(theme==='noir'){drawProjectionGlow(ctx,w,h,p,.075);drawNoirGeometry(ctx,w,h,p);return}
  if(theme==='burgundy'){drawBurgundyArch(ctx,w,h,p);return}
  if(theme==='bluegray'){drawArchiveGrid(ctx,w,h,p)}
}

function drawCinemaBackground(ctx,w,h,kind){
  if(!kind||kind==='none')return;
  ctx.save();
  const dark=kind!=='projector';
  ctx.fillStyle=dark?'#0d1014':'#efe5d2';ctx.fillRect(0,0,w,h);
  if(kind==='projector'){
    const g=ctx.createLinearGradient(0,0,w,h);g.addColorStop(0,'#f4ead8');g.addColorStop(.55,'#d7c09b');g.addColorStop(1,'#8a6a48');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
    ctx.fillStyle='rgba(55,39,27,.38)';ctx.beginPath();ctx.arc(w*.14,h*.84,110,0,Math.PI*2);ctx.arc(w*.27,h*.84,86,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='rgba(255,244,213,.28)';ctx.beginPath();ctx.moveTo(w*.28,h*.79);ctx.lineTo(w*.9,h*.32);ctx.lineTo(w*.9,h*.68);ctx.closePath();ctx.fill();
  }else if(kind==='theater'){
    ctx.fillStyle='#08131e';ctx.fillRect(0,0,w,h);ctx.fillStyle='#6d171d';ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(w*.25,0);ctx.lineTo(w*.17,h);ctx.lineTo(0,h);ctx.fill();ctx.beginPath();ctx.moveTo(w,0);ctx.lineTo(w*.75,0);ctx.lineTo(w*.83,h);ctx.lineTo(w,h);ctx.fill();
    ctx.strokeStyle='rgba(213,170,88,.5)';ctx.lineWidth=5;ctx.strokeRect(w*.23,h*.08,w*.54,h*.84);
  }else if(kind==='artdeco'){
    ctx.fillStyle='#080909';ctx.fillRect(0,0,w,h);ctx.strokeStyle='rgba(202,161,78,.58)';ctx.lineWidth=3;
    for(let i=0;i<5;i++){ctx.strokeRect(65+i*18,65+i*18,w-130-i*36,h-130-i*36)}
    ctx.beginPath();ctx.moveTo(w*.18,h*.18);ctx.lineTo(w*.5,h*.05);ctx.lineTo(w*.82,h*.18);ctx.stroke();
  }else if(kind==='archive'){
    ctx.fillStyle='#15120f';ctx.fillRect(0,0,w,h);ctx.strokeStyle='rgba(211,180,128,.38)';ctx.lineWidth=8;
    for(const x of [w*.15,w*.82]){ctx.beginPath();ctx.arc(x,h*.22,95,0,Math.PI*2);ctx.stroke();for(let i=0;i<6;i++){const a=i*Math.PI/3;ctx.beginPath();ctx.arc(x+Math.cos(a)*52,h*.22+Math.sin(a)*52,20,0,Math.PI*2);ctx.stroke()}}
    ctx.fillStyle='rgba(244,219,171,.10)';ctx.beginPath();ctx.moveTo(w*.2,h*.3);ctx.lineTo(w*.8,h*.48);ctx.lineTo(w*.8,h*.68);ctx.closePath();ctx.fill();
  }else if(kind==='screening'){
    ctx.fillStyle='#10131a';ctx.fillRect(0,0,w,h);ctx.fillStyle='#e6ddca';ctx.fillRect(w*.2,h*.12,w*.6,h*.34);
    ctx.fillStyle='#42191c';for(let r=0;r<5;r++)for(let i=0;i<8;i++){ctx.beginPath();ctx.roundRect(w*.13+i*w*.095,h*.58+r*58,90,38,8);ctx.fill()}
    const g=ctx.createLinearGradient(w*.5,h*.46,w*.5,h);g.addColorStop(0,'rgba(232,211,165,.16)');g.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=g;ctx.fillRect(0,h*.44,w,h*.56);
  }
  ctx.fillStyle=dark?'rgba(0,0,0,.34)':'rgba(255,248,235,.24)';ctx.fillRect(0,0,w,h);ctx.restore();
}

// One asset and one row renderer are shared by every export template.
const artworkImages=new Map();
let artworkMovies=[];
const officialEmblem='/assets/cinelva-icon-256.webp';
const posterRecoveryRequests=new Set();
const missingPosterRecoveryAttempts=new Set();
function artworkImage(url,movie=null){
  if(!url){if(movie)recoverPoster(movie,'');return null;}
  if(artworkImages.has(url))return artworkImages.get(url);
  const image=new Image();
  /* Bundled template art is same-origin: matching the stylesheet's request mode reuses its download. */
  if(!url.startsWith('/assets/best10-templates/'))image.crossOrigin='anonymous';
  artworkImages.set(url,image);
  let deadline;
  const finish=()=>{if(image.artworkSettled)return;image.artworkSettled=true;clearTimeout(deadline);drawArtwork(artworkMovies)};
  image.onload=finish;
  /* A failed load (transient error, or a copy cached earlier by a plain <img> that Safari refuses for CORS use) is retried
     under a separate cache key and at another size before the poster is given up on. */
  const retries=[url+(url.includes('?')?'&':'?')+'cinelva-art=1',url.replace(/\/w\d+\//,'/w500/')+'?cinelva-art=2'];
  image.onerror=()=>{if(retries.length&&!image.artworkSettled){image.src=retries.shift();return}finish();if(movie)recoverPoster(movie,url)};
  deadline=setTimeout(()=>{image.onerror=null;image.onload=null;image.src='';finish()},10000);
  image.src=url;
  return image;
}
function artworkReady(){return [...artworkImages.values()].every(image=>image.artworkSettled)}
function validMyRating(value){if(value===null||value===undefined||value==='')return null;const rating=Number(value);return Number.isFinite(rating)&&rating>=0&&rating<=5?rating:null}
function artworkMovieId(movie){return String(movie?.tmdbId||movie?.tmdb_id||movie?.id||'')}
function buildArtworkRatingLookup(movies){
  const lookup=new Map();
  (movies||[]).forEach(movie=>{const rating=validMyRating(movie?.myRating??movie?.rating),id=artworkMovieId(movie);if(id&&rating!==null)lookup.set(id,rating)});
  try{
    const records=window.CinelvaLibraryRecords?.all?.()||[];
    records.forEach(record=>{const rating=validMyRating(record?.rating),id=String(record?.tmdbId||record?.tmdb_id||record?.id||'');if(id)lookup.set(id,rating)});
  }catch{}
  return lookup;
}
function artworkRating(movie){
  const id=artworkMovieId(movie),saved=id?artworkRatingLookup.get(id):undefined;
  return saved!==undefined?saved:validMyRating(movie?.myRating??movie?.rating);
}

async function recoverPoster(movie,failedUrl){
  const id=Number(movie.tmdbId||(movie.source==='tmdb'?movie.id:0));
  if(!Number.isInteger(id)||id<1||posterRecoveryRequests.has(id))return;
  if(!failedUrl){if(missingPosterRecoveryAttempts.has(id))return;missingPosterRecoveryAttempts.add(id)}
  posterRecoveryRequests.add(id);
  try{const response=await fetch('https://cinelva-api.vongole-bianco-7.workers.dev/api/movie-detail?id='+id);if(!response.ok)return;const data=await response.json(),poster=data?.movie?.poster;if(!poster||poster===movie.poster)return;movie.poster=poster;artworkImages.delete(failedUrl);drawArtwork(artworkMovies)}catch{}finally{posterRecoveryRequests.delete(id)}
}
function posterArtworkUrl(movie){
  const wantEn=movie.posterLang==='en'||(movie.posterLang!=='ja'&&artValue('artworkPosterLang')==='english');
  if(wantEn){const en=window.CinelvaPosterLang?.get(movie);if(en)return 'https://image.tmdb.org/t/p/w342'+en}
  for(const value of [movie.poster,movie.posterUrl,movie.poster_path]){
    const raw=String(value||'').trim();
    const match=raw.match(/^(?:(?:https:)?\/\/image\.tmdb\.org\/t\/p\/(?:w\d+|original)|(?:w\d+|original))?\/([\w.-]+\.(?:jpg|jpeg|png|webp))(?:\?[^#\s]*)?$/i);
    if(match)return 'https://image.tmdb.org/t/p/w342/'+match[1];
  }
  return '';
}
function artworkMovieTitle(movie){const original=String(movie?.original_title||movie?.originalTitle||movie?.original_name||'').trim();return artValue('artworkTitleMode')==='original'&&original?original:String(movie?.title||'')}
function drawRankingMovie(ctx,m,x,y,width,height,columns,shape,font,fontScale,p){
  const rankWidth=artShowRank()?(columns===2?98:94):18;
  const fill=!!(p&&p.posterFill),posterHeight=Math.min(height-(fill?8:16),columns===2?(fill?300:246):(fill?172:132)),posterWidth=posterHeight*2/3;
  const posterX=x+rankWidth,posterY=y+(height-posterHeight)/2;
  const image=artworkImage(posterArtworkUrl(m),m);
  if(image?.complete&&image.naturalWidth)ctx.drawImage(image,posterX,posterY,posterWidth,posterHeight);
  const offset=rankWidth+posterWidth+18,tx=x+offset,tw=width-offset-8;
  const size=(columns===2?(shape==='portrait'?54:36):(shape==='portrait'?50:28))*fontScale*.92;
  const rating=artworkRating(m),showRating=!!document.getElementById('showMyRating')?.checked&&rating!==null;
  const ratingHeight=showRating?48:0,titleRegionHeight=height-12-ratingHeight;
  const maxLines=Math.max(1,Math.min(4,Math.floor((titleRegionHeight-18)/(size*1.12))));
  const title=artworkMovieTitle(m);
  const fit=fittedLines(ctx,title,tw,maxLines,size,size*.82,font.movie,font.movieWeight);
  ctx.fillStyle=p.fg;
  const starSize=columns===2?27:29,titleH=fit.lines.length*fit.size*1.12,groupH=titleH+(showRating?14+starSize:0),titleTop=y+(height-groupH)/2;
  writeLines(ctx,title,tx,titleTop,tw,maxLines,size,size*.82,font.movie,font.movieWeight,1.12);
  if(showRating){
    const gap=5,starY=titleTop+titleH+14+starSize/2;
    ctx.save();ctx.textAlign='left';ctx.textBaseline='middle';
    for(let index=0;index<5;index++){
      const fraction=Math.max(0,Math.min(1,rating-index)),cx=tx+starSize/2+index*(starSize+gap),cy=starY;
      ctx.beginPath();
      for(let point=0;point<10;point++){
        const angle=-Math.PI/2+point*Math.PI/5,radius=point%2===0?starSize/2:starSize*.22,px=cx+Math.cos(angle)*radius,py=cy+Math.sin(angle)*radius;
        if(point===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);
      }
      ctx.closePath();ctx.lineWidth=2.2;ctx.strokeStyle=p.accent;ctx.fillStyle=p.accent;ctx.globalAlpha=.9;ctx.stroke();
      if(fraction>0){ctx.save();ctx.clip();ctx.globalAlpha=1;ctx.fillRect(cx-starSize/2,cy-starSize/2,starSize*fraction,starSize);ctx.restore();}
      ctx.globalAlpha=1;
    }
    ctx.fillStyle=p.fg;ctx.font=`700 ${columns===2?25:27}px ${artSans}`;ctx.textAlign='left';ctx.fillText(rating.toFixed(1),tx+5*(starSize+gap)+8,starY);
    ctx.restore();
  }
}
function drawBrand(ctx,w,h,theme,y=h-98){
  const p=artPalettes[theme]||artPalettes.minimal;
  const tile=50,gap=12,wordWidth=156,total=tile+gap+wordWidth,x=(w-total)/2;
  const image=artworkImage(officialEmblem);
  ctx.save();ctx.globalAlpha=1;ctx.shadowBlur=0;
  if(image?.complete&&image.naturalWidth)ctx.drawImage(image,x,y,tile,tile);
  ctx.fillStyle=p.dark?'#f2dfbb':'#b18e60';ctx.textAlign='left';ctx.textBaseline='middle';
  ctx.font='600 42px Georgia,"Times New Roman",serif';ctx.fillText('Cinelva',x+tile+gap,y+tile/2);ctx.restore();
}
const CINELVA_BEST10_URL='https://cinelva.app/en/my-best10';
/* Every exported image credits the poster source. */
function drawShareFooter(ctx,w,h,p){
  ctx.save();ctx.globalAlpha=1;ctx.shadowBlur=0;ctx.textBaseline='middle';
  ctx.fillStyle=p.fg;
  ctx.globalAlpha=.55;ctx.textAlign='right';ctx.font='500 20px '+artSans;ctx.fillText('Poster images: TMDB',w-64,h-24);
  ctx.restore();
}
// #2026年映画ベスト10 follows the year in the title; without a year it is #映画ベスト10.
const best10Year=title=>(title.match(/(\d{4})\s*年/)||title.match(/\b((?:19|20)\d{2})\b/)||[])[1];
const best10Tag=year=>'\n#MyBest10 #Cinelva';
function best10ShareText(){
  const title=(artValue('title')||'').trim()||'MY BEST 10';
  const lines=(artworkMovies||[]).map((m,i)=>(i+1)+'. '+artworkMovieTitle(m));
  return title+'\n'+lines.join('\n')+'\n'+best10Tag(best10Year(title));
}
/* Counts one use of My Best 10 in Cloudflare's own request analytics: one same-origin HEAD to a path that
   serves nothing (/_m/...). Nothing about the person, list or image is sent. Skipped on Do Not Track,
   Global Privacy Control and previews. What is counted here must stay listed in privacy.html. */
function countUse(name){
  try{
    if(navigator.doNotTrack==='1'||navigator.globalPrivacyControl||location.hostname!=='cinelva.app')return;
    fetch('/_m/best10-'+String(name).replace(/[^a-z-]/g,''),{method:'HEAD',cache:'no-store',keepalive:true,credentials:'omit'}).catch(()=>{});
  }catch{}
}
function countExport(kind){
  // The image has left the page (posted, shared or saved): let the page offer the next step.
  try{window.dispatchEvent(new Event('best10-exported'))}catch{}
  countUse('export-'+kind);
}
function best10ShortShareText(){
  // The post announces the list; the image carries the ranking. The headline follows the title field.
  const title=(artValue('title')||'').trim(),year=best10Year(title);
  const allTime=/オールタイム|all[\s-]?time/i.test(title);
  const headline=year?'My Best 10 Movies of '+year:allTime?'My All-Time Best 10 Movies':(title||'My Best 10 Movies');
  return headline+best10Tag(year);
}
function openXPost(){
  const url='https://x.com/intent/post?text='+encodeURIComponent(best10ShortShareText())+'&url='+encodeURIComponent(CINELVA_BEST10_URL);
  window.open(url,'_blank','noopener');
}
function best10InstagramCaption(){return best10ShareText()+'\n'+CINELVA_BEST10_URL.replace('https://','')}
/* A web link to X carries text only. Opening it straight away let people post without their image, so this
   dialog shows the image, puts it on the clipboard (computers) or in the downloads, and says how to attach it. */
async function attachForX(file){
  const dialog=document.getElementById('xAttachDialog'),how=document.getElementById('xAttachHow'),desktop=!/Android|iPhone|iPad|Mobile/i.test(phoneAgent());
  let copied=false;
  if(desktop&&navigator.clipboard?.write&&globalThis.ClipboardItem){try{await navigator.clipboard.write([new ClipboardItem({'image/png':file})]);copied=true}catch{}}
  const inApp=insideApp()||/FBAN|FBAV|Instagram|Line\/|Twitter/i.test(phoneAgent());
  if(!copied&&!inApp)downloadArtwork(file);
  how.textContent=copied?'Image copied. Open X, then paste it into your post (Ctrl+V, or ⌘V on Mac).':inApp?'Press and hold the image below to save it, then choose it in your X post.':'Image saved. In your X post, tap the photo button and choose it.';
  document.getElementById('xAttachPreview').src=document.getElementById('artCanvas').toDataURL('image/png');
  document.getElementById('xAttachOpen').onclick=()=>{openXPost();dialog.close?.()};
  document.getElementById('xAttachClose').onclick=()=>dialog.close?.();
  if(dialog.showModal)dialog.showModal();else dialog.setAttribute('open','');
}
/* Post to X / Instagram with the image always attached.
   Web intents cannot attach images (and Instagram has none), so the PNG goes through the OS share sheet,
   where the user picks the X or Instagram app. Without a share sheet, the image is saved first. */
async function shareToSocial(target){
  const msg=document.getElementById('msg'),file=artworkFile;
  if(!file||!artworkReady()){msg.textContent='Your image is still loading. Please try again in a moment.';return}
  const isX=target==='x',isOther=target==='other',caption=(isX||isOther)?best10ShortShareText()+'\n'+CINELVA_BEST10_URL:best10InstagramCaption();
  const copied=!isX&&navigator.clipboard?.writeText?navigator.clipboard.writeText(caption).then(()=>true,()=>false):Promise.resolve(false);
  const payload=(isX||isOther)?{files:[file],text:caption}:{files:[file]};
  if(navigator.canShare?.(payload)&&navigator.share){
    try{
      await navigator.share(payload);
      countExport(isX?'share-x':isOther?'share-other':'share-ig');
      msg.textContent=isX?'Choose X to post with your image.':isOther?'Choose an app to post with your image.':(await copied?'Caption copied. Paste it into your Instagram post.':'Choose Instagram to post.');
    }catch(e){if(e?.name==='AbortError')return;if(isX)return attachForX(file);msg.textContent='Sharing did not work. Use “Save to Photos”, then post the saved image.'}
    return;
  }
  if(isX)return attachForX(file);
  downloadArtwork(file);
  if(isOther){msg.textContent='Image saved'+(await copied?' (text copied too)':'')+'. Attach the saved image to your post.';return}
  msg.textContent='Image saved'+(await copied?' (caption copied too)':'')+'. Post to Instagram from the app on your phone.';
}
/* One list area for every template, so switching templates never moves the content. */
const ART_LIST_TOP=270,ART_LIST_BOTTOM=1840;
function layoutMetrics(shape,columns,theme){
  return {titleY:112,titleSize:theme==='minimal'?minimalPortraitTitleSize:portraitTitleSize,listTop:theme==='minimal'?minimalPortraitListTop:portraitListTop,rowH:theme==='minimal'?minimalPortraitRowHeight:(columns===2?286:148),footerGap:theme==='minimal'?minimalFooterGap:portraitFooterGap,pad:128};
}
function drawArtwork(movies){
  artworkMovies=(movies||[]).slice(0,10);
  artworkRatingLookup=buildArtworkRatingLookup(artworkMovies);
  const c=document.getElementById('artCanvas'),ctx=c.getContext('2d');
  const shape='portrait',layout=artValue('layout')||'single',theme=artValue('theme')||'minimal',p=artPalettes[theme]||artPalettes.minimal;
  const fontScale={small:1,medium:1.18,large:1.36}[artValue('fontSize')]||1;
  const fontKey=artValue('fontStyle')||'modern',font=artFonts[fontKey]||artFonts.modern;
  c.width=1600;c.height=2000;
  const w=c.width,h=c.height;
  const columns=layout==='double'?2:1;
  const metrics=layoutMetrics(shape,columns,theme),pad=metrics.pad,inner=w-2*pad;
  ({minimal:drawMinimal,noir:drawNoir,burgundy:drawBurgundy,bluegray:drawBlueGray}[theme]||drawMinimal)(ctx,w,h,p);
  const cinemaBackground=artValue('cinemaBackground')||'none';
  drawCinemaBackground(ctx,w,h,cinemaBackground);
  if(cinemaBackground==='none')drawThemeIllustration(ctx,w,h,theme,p);
  ctx.textBaseline='top';ctx.fillStyle=p.fg;
  const title=artValue('title').trim()||'My Best 10 of 2026';
  ctx.textAlign='center';
  window.artworkHeadingBox={left:w,right:0,top:h,bottom:0};
  const titleHeight=writeLines(ctx,title,w/2,metrics.titleY,inner*.78,2,metrics.titleSize,40,font.title,font.titleWeight,1.04,true);
  const titleBottom=metrics.titleY+titleHeight;
  const titleToListGap=shape==='portrait'?(theme==='minimal'?72:78):70;
  const note=artValue('sub').trim();
  let listTop=Math.max(ART_LIST_TOP,titleBottom+40);
  if(note){
    ctx.fillStyle=p.muted;ctx.save();ctx.globalAlpha=theme==='minimal'?.76:1;
    const noteY=titleBottom+24,noteHeight=writeLines(ctx,note,w/2,noteY,inner*.78,2,52,40,artSans,600);
    ctx.restore();ctx.fillStyle=p.fg;listTop=Math.max(listTop,noteY+noteHeight+36)
  }
  window.artworkHeaderBottom=listTop;
  ctx.textAlign='left';
  const items=(movies||[]).slice(0,10);
  const rows=columns===2?5:10;
  const doubleListBottomTarget=h-(shape==='portrait'?150:106);
  const gap=columns===2?72:0,cellW=(inner-gap*(columns-1))/columns,rowH=Math.max(96,(ART_LIST_BOTTOM-listTop)/rows);
  const listBottom=listTop+rows*rowH;
  if(!items.length){ctx.fillStyle=p.muted;ctx.textAlign='center';ctx.font=`400 29px ${artSans}`;ctx.fillText('Add movies and they will appear here',w/2,listTop+rowH*3.5);ctx.textAlign='left';ctx.fillStyle=p.fg}
  window.artworkCells=[];
  items.forEach((m,i)=>{
    const col=columns===1?0:Math.floor(i/5),row=columns===1?i:i%5;
    const x=pad+col*(cellW+gap),y=listTop+row*rowH,numberX=x+(columns===2?42:48);
    window.artworkCells.push({x,y,w:cellW,h:rowH});
    rule(ctx,x,y,cellW,p.line,theme==='minimal'?.20:(p.dark?.27:.28));
    const medalScale=theme==='minimal'?minimalMedalScale:1;
    if(!artShowRank()){}
    else if(i<3)drawMedal(ctx,numberX-6,y+rowH*.5,i+1,theme,medalScale);
    else{ctx.save();ctx.font=`400 ${columns===2?30:32}px ${artNumber}`;ctx.fillStyle=p.muted;ctx.globalAlpha=theme==='minimal'?.78:1;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(i+1),numberX,y+rowH*.5);ctx.restore()}
    drawRankingMovie(ctx,m,x,y,cellW,rowH,columns,shape,font,fontScale,p);
  });
  rule(ctx,pad,listBottom,inner,p.line,theme==='minimal'?.22:.30);
  const footerY=Math.min(h-92,listBottom+metrics.footerGap);
  drawBrand(ctx,w,h,theme,footerY);
  drawShareFooter(ctx,w,h,p);
  c.setAttribute('aria-label',title+'. '+items.map((m,i)=>(i+1)+'. '+artworkMovieTitle(m)).join(', '));
  if(window.__artThumbDraw)return;
  artworkFile=null;clearTimeout(window.__shareLock);window.__shareLock=setTimeout(()=>{document.getElementById('share').disabled=true},450);
  const revision=++artworkRevision;
  c.toBlob(blob=>{if(!blob||revision!==artworkRevision||!artworkReady())return;artworkFile=new File([blob],'my-cinelva.png',{type:'image/png'});clearTimeout(window.__shareLock);document.getElementById('share').disabled=false},'image/png');
}
function downloadArtwork(file){if(artworkURL)URL.revokeObjectURL(artworkURL);artworkURL=URL.createObjectURL(file);const a=document.createElement('a');a.href=artworkURL;a.download='my-cinelva.png';document.body.append(a);a.click();a.remove();countExport('download')}
async function saveArtwork(){if(!artworkReady()){document.getElementById('msg').textContent='Your image is still loading. Please try again in a moment.';return}const msg=document.getElementById('msg');try{const file=artworkFile||await new Promise((resolve,reject)=>document.getElementById('artCanvas').toBlob(b=>b?resolve(new File([b],'my-cinelva.png',{type:'image/png'})):reject(new Error('encode')),'image/png'));downloadArtwork(file);msg.textContent=onAndroid()?'Image saved. Find it in your Photos app or under Downloads.':'PNG downloaded. On iPhone, use “Save to Photos” to add it to your photos.'}catch{msg.textContent='Could not save the image. Please try again.'}}
/* Android's share sheet has no "save to photos", while a download shows up in the photo app by itself.
   Pages opened inside another app (wv) often cannot download, so they keep the preview. */
const phoneAgent=()=>String(globalThis.navigator?.userAgent||''),onAndroid=()=>/Android/i.test(phoneAgent()),insideApp=()=>/; wv\)/.test(phoneAgent());
async function openImageForSaving(){if(onAndroid()&&!insideApp())return saveArtwork();if(!artworkReady()){document.getElementById('msg').textContent='Your image is still loading. Please try again in a moment.';return}const msg=document.getElementById('msg');try{const file=artworkFile||await new Promise((resolve,reject)=>document.getElementById('artCanvas').toBlob(b=>b?resolve(new File([b],'my-cinelva.png',{type:'image/png'})):reject(new Error('encode')),'image/png'));if(navigator.canShare?.({files:[file]})&&navigator.share){await navigator.share({files:[file],title:artValue('title')});countExport('share-sheet');msg.textContent='Choose “Save Image” in the share menu.';return}}catch(e){if(e.name==='AbortError')return}const dialog=document.getElementById('saveImageDialog'),image=document.getElementById('saveImagePreview');image.src=document.getElementById('artCanvas').toDataURL('image/png');if(dialog.showModal)dialog.showModal();else dialog.setAttribute('open','')}
window.addEventListener('DOMContentLoaded',()=>{
  const s=document.createElement('script');
  s.src='/en/js/my-cinemap-tools.js?v=20261229-xattach';
  s.defer=true;
  s.onload=()=>{const a=document.createElement('script');a.src='/en/js/my-cinemap-art-direction.js?v=20261229-xattach';a.defer=true;document.body.appendChild(a)};
  document.body.appendChild(s)
});
window.addEventListener('pagehide',()=>{if(artworkURL)URL.revokeObjectURL(artworkURL)});
