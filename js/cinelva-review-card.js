/* After a review is saved: the finished image, its design, and the share sheet. Loaded by cinelva-quick-rate.js only when a review is opened. */
(root=>{
'use strict';
if(root.CinelvaReviewCard||typeof document==='undefined')return;
const KEY='cinelva-review-card-v1',CREDIT='Poster images: TMDB',BASE=new URL('../',document.currentScript.src);
const GOTHIC='"Hiragino Sans","Noto Sans JP","Noto Sans CJK JP",sans-serif';
/* Everything here is on the device or in assets/fonts: no font service is contacted. */
const FONTS={gothic:['ゴシック',GOTHIC,700,500],mincho:['明朝','"Hiragino Mincho ProN","Yu Mincho","Noto Serif JP","Noto Serif CJK JP",serif',700,500],maru:['丸ゴシック','"Hiragino Maru Gothic ProN","Zen Maru Gothic",'+GOTHIC,700,500],reggae:['力強い','"Cinelva Reggae",'+GOTHIC,400,400],stick:['細い手描き','"Cinelva Stick",'+GOTHIC,400,400]};
const FILES={reggae:['Cinelva Reggae','reggae-one-jis-400.woff2'],stick:['Cinelva Stick','stick-jis-400.woff2']},loaded={};
const fontReady=name=>FILES[name]?loaded[name]??=new FontFace(FILES[name][0],`url("${new URL('assets/fonts/'+FILES[name][1],BASE)}")`).load().then(f=>{document.fonts.add(f)}).catch(()=>{delete loaded[name]}):Promise.resolve();
const PREFS={design:'auto',ratio:'post',color:0,font:'gothic',size:'m',lead:'n',poster:'m',mark:'num',spoilMode:'mosaic',show:{date:true,times:true,format:true,nospoil:false}};
const CHOICES={design:['auto','ticket','words','spine','short'],ratio:['post','story'],font:Object.keys(FONTS),size:['s','m','l'],lead:['t','n','w'],poster:['none','s','m','l'],mark:['num','star','none'],spoilMode:['mosaic','yes'],color:[0,1,2,3,'k','w']};
let P=structuredClone(PREFS);
try{const saved=JSON.parse(localStorage.getItem(KEY)||'{}');for(const k of Object.keys(CHOICES))if(CHOICES[k].includes(saved?.[k]))P[k]=saved[k];for(const k of Object.keys(P.show))if(typeof saved?.show?.[k]==='boolean')P.show[k]=saved.show[k]}catch{}
const keep=()=>{try{localStorage.setItem(KEY,JSON.stringify({...P,color:P.color==='p'?0:P.color}))}catch{}};
let S={},record=null;
function sync(){const r=record,rating=Number(r.rating)||0,text=String(r.comment||'').trim();
 S={...P,title:String(r.title||'作品'),score:rating,text,times:Math.max(1,Number(r.watchCount)||1),date:String(r.watchedAt||''),method:String(r.viewingMethod||''),venue:String(r.viewingVenue||''),mood:Array.isArray(r.moods)?r.moods.filter(x=>typeof x==='string').slice(0,3):[]};
 if(!rating)S.mark='none';
 S.spoil=(r.hasSpoilers||r.spoiler)&&text?P.spoilMode:P.show.nospoil&&text?'no':'none'}
/* ---- drawing ---- */
const NO='、。」』）！？ー…ぁぃぅぇぉっゃゅょァィゥェォッャュョ・';let F,LH;
const sans=()=>F[1],NUM='"Helvetica Neue",Arial,sans-serif';
const seg=Intl.Segmenter?new Intl.Segmenter('ja',{granularity:'word'}):null;
const words=t=>(seg?[...seg.segment(t)].map(x=>x.segment):[...t]).reduce((a,w)=>{const p=a.at(-1);if(p&&(NO.includes(w[0])||/[A-Za-z0-9]$/.test(p)&&/^[A-Za-z0-9]/.test(w)))a[a.length-1]+=w;else a.push(w);return a},[]);
function lines(c,t,max,plain){const out=[''],one=c.measureText('あ').width*1.05;if(plain)max-=Math.max(0,one-36);for(const part of plain?(t.match(/[A-Za-z0-9.]+|[^]/gu)||[]):words(t)){for(const ch of part.length>1&&c.measureText(part).width>max?[...part]:[part]){if(out.at(-1)&&c.measureText(out.at(-1)+ch).width>max+(NO.includes(ch)?one:0))out.push('');out[out.length-1]+=out.at(-1)?ch:ch.trimStart()}}return out}
function fit(c,t,max,n,from,to){for(let s=from;;s-=2){c.font=`${F[2]} ${s}px ${sans()}`;const l=lines(c,t,max);if((l.length<=n&&(l.length<2||s<=to+8||[...l.at(-1)].length>2))||s<=to){if(l.length>n){l.length=n;l[n-1]=l[n-1].slice(0,-1)+'…'}return{l,s}}}}
function put(c,f,x,y){c.font=`${F[2]} ${f.s}px ${sans()}`;f.l.forEach((t,i)=>c.fillText(t,x,y+i*f.s*1.3));return y+(f.l.length-1)*f.s*1.3}
function body(c,t,x,y,w,h,ink){const [min,max]={s:[30,38],m:[36,48],l:[46,60]}[S.size];let s=max,l;for(;;s-=2){c.font=`${F[3]} ${s}px ${sans()}`;l=t.trim().split(/\n+/).flatMap(p=>{const q=lines(c,p,w,true);q[q.length-1]+='\n';return q});if(l.length*s*LH<=h||s<=min)break}
 const n=Math.max(0,Math.floor(h/(s*LH)));c.fillStyle=ink;c.textAlign='left';l.slice(0,n).forEach((v,i)=>c.fillText(v.trimEnd(),x,y+s+i*s*LH));if(S.spoil==='mosaic'&&l.length){mosaic(c,x,y,w+36,Math.min(h,Math.min(n,l.length)*s*LH+12));return''}return l.slice(n).join('').trim()}
/* 文字を復元できないよう、1文字より大きいマスの平均色にする */
function mosaic(c,x,y,w,h){const q=46,nx=Math.ceil(w/q),ny=Math.max(1,Math.ceil(h/q)),d=c.getImageData(x,y,w,Math.ceil(h)),W=d.width,Hh=d.height;for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const r=[0,0,0];let n=0;for(let b=j*q;b<Math.min(Hh,(j+1)*q);b+=3)for(let a=i*q;a<Math.min(W,(i+1)*q);a+=3){const k=(b*W+a)*4;r[0]+=d.data[k];r[1]+=d.data[k+1];r[2]+=d.data[k+2];n++}if(n){c.fillStyle=`rgb(${r.map(v=>Math.round(v/n))})`;c.fillRect(x+i*q,y+j*q,Math.min(q,w-i*q),Math.min(q,h-j*q))}}}
function logo(c,x,y,s){c.font=`600 ${s}px Georgia,"Times New Roman",serif`;c.textAlign='left';const w=c.measureText('Cinelva').width,g=c.createLinearGradient(x,0,x+w,0);g.addColorStop(0,'#aa814c');g.addColorStop(.52,'#cbb08b');g.addColorStop(1,'#b18e60');c.fillStyle=g;c.fillText('Cinelva',x,y)}
function star(c,x,y,r,part,ink){const p=new Path2D();for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,q=i%2?r*.45:r;p[i?'lineTo':'moveTo'](x+q*Math.cos(a),y+q*Math.sin(a))}p.closePath();c.save();c.fillStyle=ink;c.globalAlpha=.24;c.fill(p);c.globalAlpha=1;c.beginPath();c.rect(x-r,y-r,2*r*part,2*r);c.clip();c.fill(p);c.restore()}
function score(c,x,y,s,ink,right){if(S.mark==='none')return;if(S.mark==='star'){const r=s*.21,g=r*2.15,l=right?x-5*g:x;for(let i=0;i<5;i++)star(c,l+r+i*g,y-s*.3,r,Math.max(0,Math.min(1,S.score-i)),ink);return}c.fillStyle=ink;c.font=`700 ${s}px ${NUM}`;c.textAlign=right?'right':'left';c.fillText(S.score.toFixed(1),x-(right?0:s*.05),y);c.textAlign='left'}
function lum(v){const q=v.map(n=>{n/=255;return n<=.03928?n/12.92:((n+.055)/1.055)**2.4});return .2126*q[0]+.7152*q[1]+.0722*q[2]}
function tones(p){const k=document.createElement('canvas');k.width=24;k.height=36;const x=k.getContext('2d',{willReadFrequently:true});x.drawImage(p,0,0,24,36);const d=x.getImageData(0,0,24,36).data,b={};
 for(let i=0;i<d.length;i+=4){const v=[d[i],d[i+1],d[i+2]],mx=Math.max(...v),mn=Math.min(...v);if(mx<95)continue;const e=b[v.map(n=>n>>5)]??=[0,0,0,0,0];v.forEach((n,j)=>e[j]+=n);e[3]++;e[4]+=.15+(mx?(mx-mn)/mx:0)}
 const out=[];for(const e of Object.values(b).sort((m,n)=>n[4]-m[4])){let v=e.slice(0,3).map(n=>n/e[3]);while(lum(v)>.13)v=v.map(n=>n*.95);v=v.map(Math.round);if(out.every(o=>Math.hypot(...o.map((n,j)=>n-v[j]))>34))out.push(v);if(out.length===4)break}
 while(out.length<4)out.push([[44,48,56],[30,62,82],[92,36,40],[38,70,54]][out.length]);return out.map(v=>`rgb(${v})`)}
function vertical(c,t,x,y,s,step){c.font=`${F[2]} ${s}px ${sans()}`;c.textAlign='center';[...t].forEach((ch,i)=>{const cy=y+i*step;c.save();if('、。'.includes(ch))c.fillText(ch,x+s*.58,cy-s*.55);else if('ー…〜～（）「」−-'.includes(ch)){c.translate(x,cy-s*.37);c.rotate(Math.PI/2);c.textBaseline='middle';c.fillText(ch,0,0)}else c.fillText(ch,x,cy);c.restore()});c.textAlign='left'}
function cover(c,p,x,y,w,h){const iw=p.width,ih=p.height,k=Math.max(w/iw,h/ih),sw=w/k,sh=h/k;c.drawImage(p,(iw-sw)/2,(ih-sh)/2,sw,sh,x,y,w,h)}
const facts=()=>[S.show.date&&S.date?S.date.split('-').map(Number).join('.'):'',S.show.times?(S.times>1?`${S.times}回目の鑑賞`:'初鑑賞'):'',S.show.format?(S.venue&&S.venue!=='通常'?S.venue:S.method==='映画館'?'映画館':S.method):''].filter(Boolean);
function tag(c,x,y,ink,bg){if(S.spoil==='none')return 0;const yes=S.spoil!=='no',t=yes?'ネタバレあり':'ネタバレなし';c.font=`700 30px "Noto Sans JP","Hiragino Sans",sans-serif`;const w=c.measureText(t).width+32;c.fillStyle=ink;c.strokeStyle=ink;c.lineWidth=3;c.beginPath();c.roundRect(x+1.5,y,w,50,8);if(yes){c.fill();c.fillStyle=bg}else c.stroke();c.textAlign='left';c.fillText(t,x+17.5,y+36);return 50}
const kind=()=>S.design!=='auto'?S.design:[...S.text].length<=40||S.spoil==='yes'?'short':'ticket';
let G;function foot(c,more){c.fillStyle='#0b0b0c';c.fillRect(0,G.B,1080,G.H-G.B);logo(c,70,G.B+68,54);c.fillStyle='#fff';c.font=`500 28px ${NUM}`;c.textAlign='right';c.fillText(CREDIT,1010,G.B+64);c.textAlign='left';if(more){c.font='700 30px "Noto Sans JP",sans-serif';c.textAlign='center';c.fillText('（以下略）',500,G.B+64);c.textAlign='left'}}
function ticket(c,bg,y,h,cut){c.fillStyle='#fff';const q=new Path2D();q.moveTo(80,y);q.arcTo(1010,y,1010,y+10,10);q.lineTo(1010,cut-26);q.arc(1010,cut,26,-Math.PI/2,Math.PI/2,true);q.arcTo(1010,y+h,1000,y+h,10);q.arcTo(70,y+h,70,y+h-10,10);q.lineTo(70,cut+26);q.arc(70,cut,26,Math.PI/2,-Math.PI/2,true);q.arcTo(70,y,80,y,10);q.closePath();c.fill(q);c.strokeStyle='#8a8a8e';c.lineWidth=3;c.setLineDash([4,13]);c.beginPath();c.moveTo(110,cut);c.lineTo(970,cut);c.stroke();c.setLineDash([])}
/* 作品情報のかたまり。draw=falseなら高さだけ返す */
function info(c,x,y,w,ink,draw){const big=S.mark==='star'?120:150,f=fit(c,S.title,w,3,50,36);let e=y+44+(f.l.length-1)*f.s*1.3;if(draw){c.fillStyle=ink;put(c,f,x,y+44)}e+=20;
 c.font=`500 32px "Noto Sans JP","Hiragino Sans",sans-serif`;const l=facts().flatMap(t=>lines(c,t,w));if(draw){c.fillStyle=ink;c.globalAlpha=.8;l.forEach((t,i)=>c.fillText(t,x,e+34+i*46));c.globalAlpha=1}e+=l.length*46;
 if(S.mark!=='none'){if(draw)score(c,x,e+big*.72+24,big,ink);e+=big*.72+30}return e-y}
const PW={none:0,s:220,m:320,l:420},D={
 ticket(c,p,i,t,o){const bg=o.bg==='#ffffff'?'#d9dade':o.bg,y=G.T+60,h=G.B-G.T-120;paint(c,bg);const ink='#111';let top;
  if(!i){const w=PW[S.poster],x=w?110+w+44:110;const ih=info(c,x,0,970-x,ink,false),hh=Math.max(w*1.5,ih);top=y+40+hh+40;ticket(c,bg,y,h,top);if(w)cover(c,p,110,y+40,w,w*1.5);info(c,x,y+40,970-x,ink,true)}
  else{top=y+130;ticket(c,bg,y,h,top);c.fillStyle=ink;put(c,fit(c,S.title,620,1,42,28),110,y+82);score(c,970,y+92,72,ink,true)}
  let b=top+40;const g=!i?tag(c,110,b,ink,'#fff'):0;if(g)b+=g+18;const mm=i?0:moods(c,110,b,860,ink);if(mm)b+=mm+26;return body(c,t,110,b,860,y+h-30-b,ink)},
 words(c,p,i,t,o){paint(c,o.bg);const w=i?0:PW[S.poster]*.8;
  if(i){const r=body(c,t,70,G.T+56,940,G.B-G.T-210,o.ink);c.fillStyle=o.ink;put(c,fit(c,S.title,700,1,42,28),70,G.B-50);score(c,1010,G.B-44,72,o.ink,true);return r}
  const x=w?70+w+44:70,ih=info(c,x,0,1010-x,o.ink,false),hh=Math.max(w*1.5,ih),y=G.B-44-hh;if(w)cover(c,p,70,y,w,w*1.5);info(c,x,y,1010-x,o.ink,true);let b=G.T+56;const g=tag(c,70,b,o.ink,o.bg);if(g)b+=g+18;const mm=moods(c,70,b,940,o.ink);if(mm)b+=mm+26;return body(c,t,70,b,940,y-30-b,o.ink)},
 spine(c,p,i,t,o){if(!i){c.fillStyle='#0b0b0c';c.fillRect(0,0,1080,G.H);const y=(G.H-1350)/2;cover(c,p,0,y,900,1350);if(S.mark!=='none'){c.textAlign='center';c.fillStyle='#fff';c.font=`700 92px ${NUM}`;c.fillText(S.score.toFixed(1),990,y+124);c.textAlign='left'}c.fillStyle='#fff';const n=[...S.title].length,step=Math.min(66,830/n);vertical(c,S.title,990,y+236,step*.82,step);c.save();c.translate(1007,y+1310);c.rotate(-Math.PI/2);logo(c,0,0,46);c.restore();c.fillStyle='#000a';c.fillRect(0,y+1302,340,48);c.fillStyle='#fff';c.font=`500 26px ${NUM}`;c.fillText(CREDIT,24,y+1335);return t}
  paint(c,o.bg);let y=G.T+56;if(i===1){const h=info(c,70,y,940,o.ink,true);y+=h+34;const g=tag(c,70,y,o.ink,o.bg);if(g)y+=g+18;const mm=moods(c,70,y,940,o.ink);if(mm)y+=mm+26}return body(c,t,70,y,940,G.B-36-y,o.ink)}
};
/* 選んだ感想の印。幅に合わせて折り返し、使った高さを返す */
function moods(c,x,y,w,ink){let a=x,b=y;c.font='700 34px "Noto Sans JP","Hiragino Sans",sans-serif';c.textAlign='left';c.strokeStyle=c.fillStyle=ink;c.lineWidth=3;if(!S.mood.length)return 0;for(const t of S.mood){const q=c.measureText(t).width+44;if(a>x&&a+q>x+w){a=x;b+=78}c.beginPath();c.roundRect(a+1.5,b,q,62,31);c.stroke();c.fillText(t,a+23,b+43);a+=q+14}return b-y+62}
D.short=(c,p,i,t,o)=>{paint(c,o.bg);if(i)return body(c,t,70,G.T+56,940,G.B-G.T-90,o.ink);
 const h=G.B-G.T-112,y=G.T+56,w=PW[S.poster]?{s:360,m:460,l:540}[S.poster]:0,x=w?70+w+50:70,cw=1010-x;if(w)cover(c,p,70,y,w,w*1.5);c.fillStyle=o.ink;
 let e=y+48;const f=fit(c,S.title,cw,4,56,38);e=put(c,f,x,e)+40;c.font='500 32px "Noto Sans JP","Hiragino Sans",sans-serif';c.globalAlpha=.85;for(const q of facts().flatMap(v=>lines(c,v,cw))){c.fillText(q,x,e+22);e+=46}c.globalAlpha=1;
 let low=w?y+w*1.5:e;if(S.mark==='star'){low=Math.max(e+120,low);score(c,x,low-6,Math.min(200,cw*.44),o.ink)}else if(S.mark==='num'){const z=Math.min(300,cw*.62);low=Math.max(e+z*.8+20,low);score(c,x,low,z,o.ink)}
 let b=low+48;const g=tag(c,70,b,o.ink,o.bg);if(g)b+=g+22;const m=moods(c,70,b,940,o.ink);if(m)b+=m+20;return body(c,t,70,b,940,G.B-30-b,o.ink)};
let art=null,pal=[],bgArt=null;
/* No poster found: the title on a plain card, never another work's poster. */
function titleCard(title){const k=document.createElement('canvas');k.width=600;k.height=900;const c=k.getContext('2d');c.fillStyle='#2b3038';c.fillRect(0,0,600,900);c.fillStyle='#fff';c.textAlign='left';const keep=F;F=FONTS.gothic;const f=fit(c,title,500,7,64,36);put(c,f,50,120);F=keep;return k}
function paint(c,bg){c.fillStyle=bg;c.fillRect(0,0,1080,G.H);if(S.color==='p'&&bgArt){cover(c,bgArt,0,0,1080,G.H);if(kind()!=='ticket'){c.fillStyle='#0009';c.fillRect(0,0,1080,G.H)}}}
const scheme=()=>{const bg=S.color==='k'||S.color==='p'?'#0b0b0c':S.color==='w'?'#ffffff':pal[S.color]||pal[0];return{bg,ink:bg==='#ffffff'?'#111':'#fff'}};
function make(text,count){F=FONTS[S.font];LH={t:1.5,n:1.7,w:1.95}[S.lead];G=S.ratio==='post'?{H:1350,T:0,B:1250}:{H:1920,T:180,B:1660};const out=[],o=scheme();let t=S.spoil==='yes'&&text.trim()?'ネタバレになるため、\n本文は載せていません。':text;
 do{const k=document.createElement('canvas');k.width=1080;k.height=G.H;const c=k.getContext('2d');const i=out.length; t=D[kind()](c,art,i,t,o);
  out.push(k);const more=t.trim()&&out.length===4;if(!(kind()==='spine'&&!i))foot(c,more)}while(t.trim()&&out.length<4);return count?{n:out.length,over:!!t.trim()}:{out,rest:t.trim().length}}

/* ---- poster ---- */
const image=url=>new Promise(done=>{if(!url)return done(null);const m=new Image(),t=setTimeout(()=>done(null),12000),end=v=>{clearTimeout(t);done(v)};m.crossOrigin='anonymous';m.onload=()=>end(m);m.onerror=()=>end(null);m.src=url});
const sized=url=>String(url||'').replace(/(image\.tmdb\.org\/t\/p\/)(w\d+|original)\//,'$1w780/');
async function posterOf(movie){const id=root.CinelvaMovieIdentity,first=sized(id?.posterFor?.(movie)||movie.poster);let m=await image(first)||(first&&await image(first+'?retry=1'));
 if(!m){const found=await Promise.resolve(id?.fetchOne?.(movie)).catch(()=>null),other=sized(found?.poster);if(other&&other!==first)m=await image(other)}return m||titleCard(String(movie.title||'作品'))}
/* ---- screens ---- */
const host=document.createElement('div');host.id='cinelva-review-card';const ui=host.attachShadow({mode:'open'});
ui.innerHTML=`<style>
:host{--bg:#fff;--ink:#111214;--sub:#5b5c63;--line:#dcdde1;--stage:#e6e7ea;color-scheme:light}
:host([data-dark]){--bg:#0c0d10;--ink:#f4f4f5;--sub:#a9abb3;--line:#303238;--stage:#17181c;color-scheme:dark}
*{box-sizing:border-box;min-width:0}[hidden]{display:none!important}
dialog{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;border:0;padding:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,"Hiragino Sans","Noto Sans JP",sans-serif;overflow:hidden auto;overscroll-behavior:contain}
button{font:inherit;color:inherit;cursor:pointer;min-height:44px;touch-action:manipulation}:focus-visible{outline:3px solid #b18e60;outline-offset:2px}
.top{display:grid;grid-template-columns:80px 1fr 80px;align-items:center;padding:env(safe-area-inset-top) 8px 0;min-height:56px}.top h1{font-size:17px;margin:0;text-align:center}.top button{border:0;background:none;font-weight:700}
.stage{display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;background:var(--stage);padding:12px 16px}.stage img{height:100%;width:auto;flex:none;scroll-snap-align:center;box-shadow:0 2px 12px #0003}.stage img:first-child{margin-left:auto}.stage img:last-child{margin-right:auto}
.result .stage{height:58vh;height:58svh}.design .stage{height:44vh;height:44svh}
.wrap{max-width:560px;margin:auto;padding:12px 16px calc(24px + env(safe-area-inset-bottom))}.note{margin:0 0 12px;color:var(--sub);font-size:15px;text-align:center;min-height:22px}
.stack{display:grid;gap:8px}.main{background:var(--ink);color:var(--bg);border:0;border-radius:12px;font-weight:700;min-height:50px}.main:disabled{opacity:.45}.line{background:none;border:1px solid var(--line);border-radius:12px;min-height:50px}
.fixed{position:sticky;top:0;background:var(--bg);z-index:1}.count{margin:0;padding:8px 16px 0;font-size:15px;color:var(--sub)}.count b{color:var(--ink)}
.tabs{display:grid;grid-template-columns:repeat(4,1fr);padding:0 8px;border-bottom:1px solid var(--line)}.tabs button{border:0;border-bottom:3px solid transparent;background:none;padding:0;font-size:15px;color:var(--sub)}.tabs [aria-selected=true]{color:var(--ink);font-weight:700;border-color:var(--ink)}
h2{font-size:16px;margin:24px 0 8px}section>h2:first-child{margin-top:4px}.row{display:flex;flex-wrap:wrap;gap:8px}.row button,.file{border:1px solid var(--line);background:var(--bg);border-radius:12px;padding:8px 16px;font-size:15px;min-height:44px}.row [aria-pressed=true]{background:var(--ink);color:var(--bg);border-color:var(--ink)}
.sw button{width:48px;height:48px;padding:0;border-radius:50%}.sw [aria-pressed=true]{outline:3px solid var(--ink);outline-offset:3px}.hint{color:var(--sub);font-size:15px;margin:8px 0 0}
.file{display:inline-flex;align-items:center;cursor:pointer}.file input{position:absolute;opacity:0;width:1px;height:1px}.file:focus-within{outline:3px solid #b18e60}
.snack{position:fixed;left:12px;right:12px;bottom:calc(16px + env(safe-area-inset-bottom));max-width:496px;margin:auto;background:var(--ink);color:var(--bg);border-radius:12px;padding:4px 8px 4px 16px;display:flex;align-items:center;justify-content:space-between;z-index:10000;font:16px/1.5 system-ui,sans-serif}.snack button{border:0;background:none;color:inherit;font-weight:700;text-decoration:underline;padding:0 12px}
@media(min-width:900px){dialog{inset:4vh 0;height:92vh;max-width:720px;margin:auto;border-radius:16px}dialog::backdrop{background:#0009}}
</style><dialog aria-labelledby="h"><div class="result" id="result"><div class="fixed"><div class="top"><span></span><h1 id="h"></h1><button id="close">閉じる</button></div></div><div class="stage" id="s1" tabindex="0" aria-label="完成画像"></div><div class="wrap"><p class="note" id="note" role="status"></p><div class="stack"><button class="main" id="share" disabled>投稿する</button><button class="line" id="edit">デザインを変える</button><button class="line" id="x" hidden>Xの投稿画面を開く</button></div></div></div>
<div class="design" id="design" hidden><div class="fixed"><div class="top"><span></span><h1>デザイン</h1><button id="done">完了</button></div><div class="stage" id="s2" tabindex="0" aria-label="完成画像"></div><p class="count" id="count"></p><div class="tabs" role="tablist" id="tabs"></div></div><div class="wrap">
<section><h2>レイアウト</h2><div class="row" data-g="design"></div><h2>サイズ</h2><div class="row" data-g="ratio"></div><h2>色</h2><div class="row sw" id="color"></div><p class="hint">左の4色はポスターの色です。</p><h2>背景の画像</h2><div class="row"><label class="file">写真から選ぶ<input type="file" id="bg" accept="image/*"></label><button id="bgon" hidden>背景に使う</button></div><p class="hint">選んだ画像はこの端末の中だけで使います。</p></section>
<section hidden><h2>フォント</h2><div class="row" data-g="font"></div><h2>文字の大きさ</h2><div class="row" data-g="size"></div><h2>行の間隔</h2><div class="row" data-g="lead"></div></section>
<section hidden><h2>ポスターの大きさ</h2><div class="row" data-g="poster"></div><p class="hint" id="posterNote"></p></section>
<section hidden><h2>点数</h2><div class="row" data-g="mark"></div><h2>画像に載せる</h2><div class="row" data-g="show"></div><div id="spoilWrap"><h2>ネタバレの感想</h2><div class="row" data-g="spoilMode"></div></div></section></div></div></dialog>
<div class="snack" id="snack" role="status" hidden><span>記録しました</span><button id="make">画像にする</button></div>`;
document.body.append(host);
const $=id=>ui.getElementById(id),sheet=ui.querySelector('dialog'),button=(text,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=fn;return b};
const LABELS={design:{auto:'自動',ticket:'半券',words:'本文が主役',spine:'ポスターが主役',short:'点数だけでも'},ratio:{post:'投稿用 4:5',story:'ストーリーズ 9:16'},font:Object.fromEntries(Object.entries(FONTS).map(([k,v])=>[k,v[0]])),size:{s:'小',m:'中',l:'大'},lead:{t:'せまい',n:'ふつう',w:'ゆったり'},poster:{none:'なし',s:'小',m:'中',l:'大'},mark:{num:'数字',star:'星',none:'載せない'},spoilMode:{mosaic:'モザイクにする',yes:'本文を載せない'},show:{date:'鑑賞日',times:'観た回数',format:'上映方式・配信',nospoil:'ネタバレなしの印'}};
for(const box of ui.querySelectorAll('[data-g]')){const g=box.dataset.g;for(const [v,t] of Object.entries(LABELS[g])){const b=button(t,()=>{if(g==='show')P.show[v]=!P.show[v];else P[g]=v;change()});b.dataset.v=v;box.append(b)}}
CHOICES.color.forEach((v,i)=>{const b=button('',()=>{P.color=v;change()});b.dataset.v=v;b.setAttribute('aria-label',v==='k'?'黒':v==='w'?'白':`ポスターの色${i+1}`);$('color').append(b)});
let tab=0;['形と色','文字','ポスター','情報'].forEach((t,i)=>{const b=button(t,()=>{tab=i;controls()});b.setAttribute('role','tab');$('tabs').append(b)});
const sections=[...ui.querySelectorAll('section')];
function controls(){sync();for(const box of ui.querySelectorAll('[data-g]'))for(const b of box.children)b.setAttribute('aria-pressed',box.dataset.g==='show'?P.show[b.dataset.v]:P[box.dataset.g]===b.dataset.v);
 [...$('color').children].forEach((b,i)=>{b.style.background=i<4?pal[i]||'#888':i===4?'#0b0b0c':'#fff';b.setAttribute('aria-pressed',String(P.color)===b.dataset.v)});
 [...$('tabs').children].forEach((b,i)=>{b.setAttribute('aria-selected',i===tab);sections[i].hidden=i!==tab});$('bgon').hidden=!bgArt;$('bgon').setAttribute('aria-pressed',P.color==='p');$('spoilWrap').hidden=!(record.hasSpoilers||record.spoiler)||!S.text;$('posterNote').textContent=kind()==='spine'?'「ポスターが主役」では大きさは変わりません。':''}
let token=0,timer=0,files=[],urls=[];
const change=()=>{keep();controls();files=[];$('share').disabled=true;clearTimeout(timer);timer=setTimeout(render,160)};
async function render(){const me=++token;sync();await fontReady(S.font);if(me!==token||!art)return;const {out,rest}=make(S.text);
 const blobs=await Promise.all(out.map(k=>new Promise(r=>k.toBlob(r,'image/jpeg',.92))));if(me!==token)return;
 if(blobs.some(b=>!b)){$('note').textContent='画像を作れませんでした。閉じてからもう一度お試しください。';return}
 const old=urls;urls=blobs.map(b=>URL.createObjectURL(b));files=blobs.map((b,i)=>new File([b],`cinelva-review${blobs.length>1?'-'+(i+1):''}.jpg`,{type:'image/jpeg'}));
 for(const st of[$('s1'),$('s2')]){while(st.children.length>urls.length)st.lastChild.remove();urls.forEach((u,i)=>{let m=st.children[i];if(!m){m=new Image();st.append(m)}m.src=u;m.alt=`完成画像 ${i+1}枚目`})}setTimeout(()=>old.forEach(u=>URL.revokeObjectURL(u)),3000);
 const b=document.createElement('b');b.textContent=`${[...S.text].length}文字・画像${out.length}枚`;$('count').replaceChildren(b,rest?`　${rest}文字が入りきりません`:'');
 $('note').textContent=rest?`4枚に入りきらない${rest}文字は省きます。`:out.length>1?`画像${out.length}枚。横に動かすと続きが見られます。`:'';$('share').disabled=false}
const caption=()=>{const id=Number(root.CinelvaMovieIdentity?.id?.(record)||record.tmdbId||record.tmdb_id);return[`『${S.title}』${S.mark==='none'?'':' '+S.score.toFixed(1)}`,Number.isInteger(id)&&id>0&&id<1e12?`https://cinelva.app/movie/${id}`:'https://cinelva.app','#Cinelva'].join('\n')};
/* The files are ready before the tap: iPhone opens the share sheet only right after one. */
$('share').onclick=async()=>{if(!files.length)return;const data={files,text:caption()};if(navigator.canShare?.(data)){try{await navigator.share(data);return}catch(error){if(error.name==='AbortError')return}}
 urls.forEach((u,i)=>{const a=document.createElement('a');a.href=u;a.download=files[i].name;a.click()});$('note').textContent='画像を保存しました。投稿画面で選んでください。';$('x').hidden=false};
$('x').onclick=()=>root.open('https://x.com/intent/post?text='+encodeURIComponent(caption()),'_blank','noopener');
const pane=name=>{$('result').hidden=name!=='result';$('design').hidden=name!=='design';sheet.scrollTop=0};
$('edit').onclick=()=>{controls();pane('design')};$('done').onclick=()=>pane('result');$('close').onclick=()=>sheet.close();
$('bgon').onclick=()=>{P.color='p';change()};
$('bg').onchange=e=>{const f=e.target.files[0];e.target.value='';if(!f)return;const u=URL.createObjectURL(f),m=new Image();m.onload=()=>{const k=document.createElement('canvas'),z=Math.min(1,1920/Math.max(m.width,m.height));k.width=m.width*z;k.height=m.height*z;k.getContext('2d').drawImage(m,0,0,k.width,k.height);bgArt=k;P.color='p';URL.revokeObjectURL(u);change()};m.onerror=()=>URL.revokeObjectURL(u);m.src=u};
function theme(){const c=(getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g)||[255,255,255]).map(Number);host.toggleAttribute('data-dark',c.length!==4||c[3]>0?lum(c)<.3:document.documentElement.dataset.theme==='dark')}
async function open(next,{title='画像にする'}={}){record=next;theme();hideSnack();$('h').textContent=title;$('x').hidden=true;$('s1').replaceChildren();$('s2').replaceChildren();files=[];$('share').disabled=true;$('note').textContent='画像を作っています…';pane('result');if(!sheet.open)sheet.showModal();
 const me=record;art=null;token++;F=FONTS.gothic;const found=await posterOf(next);if(me!==record)return;art=found;try{pal=tones(art)}catch{art=titleCard(String(next.title||'作品'));pal=tones(art)}controls();await render()}
let snackTimer=0;const hideSnack=()=>{clearTimeout(snackTimer);$('snack').hidden=true};
function snack(next){theme();hideSnack();$('make').onclick=()=>open(next);$('snack').hidden=false;snackTimer=setTimeout(hideSnack,7000)}
/* A review with words opens the image; a score alone only offers it. */
const saved=next=>String(next.comment||'').trim()||next.moods?.length?open(next,{title:'記録しました'}):snack(next);
root.CinelvaReviewCard={open,saved};
})(window);
