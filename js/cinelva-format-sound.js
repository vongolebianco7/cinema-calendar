(()=>{
const room=document.getElementById('fmtRoom'),sense=room&&room.closest('.fmtSense');
if(!room||!sense)return;
const bar=document.createElement('div');bar.className='fsBar';bar.hidden=true;
const SCENES=[['jet','ジェット機'],['siren','サイレン'],['wave','波'],['bird','鳥']];
bar.innerHTML='<span class="fsScenes" role="group" aria-label="鳴らす音">'+SCENES.map(([k,n],i)=>'<button type="button" data-fs-scene="'+k+'" aria-pressed="'+(i===0)+'">'+n+'</button>').join('')+'</span><button type="button" data-fs="play">再生</button><button type="button" data-fs="snd" aria-pressed="true">音：オン</button><small>ヘッドホン推奨。iPhoneはマナーモードだと音が出ません。音はイメージの合成音で、上からの音はイヤホンや本体スピーカーでは実感しにくいです。</small>';
sense.after(bar);
const play=bar.querySelector('[data-fs=play]'),snd=bar.querySelector('[data-fs=snd]');
let timer=0,running=false,ctx=null;
/* Each scene is a path over the seats (x, y in % of the room; h = height 0 to 1) and a synthesized sound. */
const PATHS={
 jet:t=>({x:35+30*t,y:-5+110*t,h:Math.sin(Math.PI*t)}),
 siren:t=>({x:-5+110*t,y:28,h:0}),
 wave:t=>({x:50+44*Math.sin(2*Math.PI*t*1.5),y:55+38*Math.cos(2*Math.PI*t*1.5),h:0}),
 bird:t=>({x:50+40*Math.sin(2*Math.PI*t*1.3),y:50+30*Math.sin(2*Math.PI*t*2.1+1),h:.6+.4*Math.sin(2*Math.PI*t*3)})
};
const SECONDS={jet:5,siren:6,wave:7,bird:6};
const soundOn=()=>snd.getAttribute('aria-pressed')==='true';
function noise(){const n=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate),d=n.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;const src=ctx.createBufferSource();src.buffer=n;src.loop=true;return src}
/* Returns {nodes to start, output node}; t0 is the start time, dur the length in seconds. */
function voice(kind,t0,dur){
 const out=ctx.createGain(),src=[];
 const env=out.gain;env.setValueAtTime(0,t0);
 const gain=v=>{const g=ctx.createGain();g.gain.value=v;return g};
 const filter=(type,f,q)=>{const n=ctx.createBiquadFilter();n.type=type;n.frequency.value=f;if(q)n.Q.value=q;return n};
 const osc=(type,f)=>{const o=ctx.createOscillator();o.type=type;o.frequency.value=f;src.push(o);return o};
 if(kind==='jet'){
  const n=noise(),low=filter('lowpass',300),whine=osc('sawtooth',1900),wg=gain(.03);src.push(n);
  low.frequency.setValueAtTime(300,t0);low.frequency.exponentialRampToValueAtTime(3800,t0+dur*.5);low.frequency.exponentialRampToValueAtTime(250,t0+dur);
  whine.frequency.setValueAtTime(2100,t0);whine.frequency.exponentialRampToValueAtTime(900,t0+dur);
  n.connect(low).connect(out);whine.connect(wg).connect(out);
  env.linearRampToValueAtTime(.9,t0+dur*.5);env.linearRampToValueAtTime(0,t0+dur);
 }else if(kind==='siren'){
  const o=osc('square',870),soft=filter('lowpass',2200);
  for(let i=0;i*.65<dur;i++)o.frequency.setValueAtTime(i%2?650:870,t0+i*.65);
  o.connect(soft).connect(out);
  env.linearRampToValueAtTime(.08,t0+dur*.45);env.linearRampToValueAtTime(.22,t0+dur*.55);env.linearRampToValueAtTime(0,t0+dur);
 }else if(kind==='wave'){
  const n=noise(),low=filter('lowpass',500);src.push(n);n.connect(low).connect(out);
  for(let k=0;k<3;k++){const at=t0+k*dur/3,len=dur/3;
   env.linearRampToValueAtTime(.75,at+len*.45);env.linearRampToValueAtTime(.05,at+len*.98);
   low.frequency.setValueAtTime(300,at);low.frequency.linearRampToValueAtTime(2400,at+len*.45);low.frequency.linearRampToValueAtTime(300,at+len*.98)}
  env.linearRampToValueAtTime(0,t0+dur);
 }else{
  const o=osc('sine',3200);o.connect(out);
  for(let at=t0+.1;at<t0+dur-.4;at+=.55+Math.random()*.25)for(let c=0;c<3;c++){const s=at+c*.11;
   o.frequency.setValueAtTime(2600+Math.random()*500,s);o.frequency.exponentialRampToValueAtTime(4300,s+.07);
   env.setValueAtTime(0,s);env.linearRampToValueAtTime(.22,s+.015);env.linearRampToValueAtTime(0,s+.08)}
 }
 return {src,out}
}
function start(kind,dur,hasHeight){
 if(!ctx||!soundOn())return;
 const t0=ctx.currentTime+.03,v=voice(kind,t0,dur),pan=ctx.createPanner(),air=ctx.createBiquadFilter();
 pan.panningModel='HRTF';pan.rolloffFactor=.6;air.type='highshelf';air.frequency.value=6000;
 /* Position and, for layouts with ceiling speakers, height. A treble lift is added as a cue for "above". */
 for(let i=0;i<=40;i++){const k=i/40,q=PATHS[kind](k),at=t0+k*dur,h=hasHeight?q.h:0,X=(q.x-50)/20,Y=h*4,Z=(q.y-50)/20;
  if(pan.positionX){const f=i?'linearRampToValueAtTime':'setValueAtTime';pan.positionX[f](X,at);pan.positionY[f](Y,at);pan.positionZ[f](Z,at)}else if(!i)pan.setPosition(X,Y,Z);
  air.gain[i?'linearRampToValueAtTime':'setValueAtTime'](h*9,at)}
 v.out.connect(air).connect(pan).connect(ctx.destination);
 v.src.forEach(n=>{n.start(t0);n.stop(t0+dur+.1)});playing=v
}
let scene='jet',playing=null,frame=0;
function hush(){if(!playing)return;playing.src.forEach(n=>{try{n.stop()}catch(e){}});try{playing.out.disconnect()}catch(e){}playing=null}
function stop(){cancelAnimationFrame(frame);hush();running=false;play.textContent='再生';room.querySelectorAll('i.lit').forEach(e=>e.classList.remove('lit'));const o=room.querySelector('.fsOrb');if(o)o.remove()}
function run(){
 const spk=[...room.querySelectorAll('i')].map(e=>({e,x:parseFloat(e.style.left),y:parseFloat(e.style.top),up:e.classList.contains('add')}));
 if(!spk.length)return;running=true;play.textContent='止める';
 const hasHeight=spk.some(p=>p.up),dur=SECONDS[scene],kind=scene;
 const orb=document.createElement('span');orb.className='fsOrb on';room.appendChild(orb);
 start(kind,dur,hasHeight);
 const t0=performance.now();
 const tick=()=>{if(!running)return;const k=(performance.now()-t0)/(dur*1000);if(k>=1){stop();return}
  const q=PATHS[kind](k),above=hasHeight&&q.h>.5;
  orb.style.left=Math.max(4,Math.min(96,q.x))+'%';orb.style.top=Math.max(4,Math.min(96,q.y))+'%';orb.classList.toggle('up',above);orb.style.transform='scale('+(1+(hasHeight?q.h:0))+')';
  const near=spk.map(p=>({p,d:Math.hypot(p.x-q.x,p.y-q.y)+(p.up===above?0:25)})).sort((a,b)=>a.d-b.d);
  near.forEach((n,i)=>n.p.e.classList.toggle('lit',i<2));
  frame=requestAnimationFrame(tick)};
 frame=requestAnimationFrame(tick)
}
function wake(){if(soundOn()&&!ctx){try{ctx=new(window.AudioContext||window.webkitAudioContext)()}catch(e){}}if(ctx&&ctx.state==='suspended')ctx.resume()}
play.addEventListener('click',()=>{if(running){stop();return}wake();run()});
snd.addEventListener('click',()=>{const on=!soundOn();snd.setAttribute('aria-pressed',String(on));snd.textContent=on?'音：オン':'音：オフ';if(on){wake();if(running){stop();run()}}else hush()});
bar.querySelectorAll('[data-fs-scene]').forEach(b=>b.addEventListener('click',()=>{scene=b.dataset.fsScene;bar.querySelectorAll('[data-fs-scene]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));stop();wake();run()}));
const sync=()=>{bar.hidden=room.classList.contains('mute')||!room.querySelector('i')};
new MutationObserver(m=>{if(m.some(x=>[...x.addedNodes].some(n=>n.nodeType===1&&n.tagName==='I'))){stop();sync()}}).observe(room,{childList:true});
sync();
})();
