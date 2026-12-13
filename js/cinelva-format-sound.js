(()=>{
const room=document.getElementById('fmtRoom'),sense=room&&room.closest('.fmtSense');
if(!room||!sense)return;
const bar=document.createElement('div');bar.className='fsBar';bar.hidden=true;
bar.innerHTML='<button type="button" data-fs="play">音の動きを見る</button><button type="button" data-fs="snd" aria-pressed="false">音も聴く</button><small>ヘッドホン推奨。iPhoneはマナーモードだと音が出ません。</small>';
sense.after(bar);
const play=bar.querySelector('[data-fs=play]'),snd=bar.querySelector('[data-fs=snd]');
let timer=0,running=false,ctx=null;
const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
function pts(){const all=[...room.querySelectorAll('i')].map(e=>({e,x:parseFloat(e.style.left),y:parseFloat(e.style.top),up:e.classList.contains('add')}));
const ang=p=>(Math.atan2(p.x-50,50-p.y)+2*Math.PI)%(2*Math.PI);
const base=all.filter(p=>!p.up).sort((a,b)=>ang(a)-ang(b)),up=all.filter(p=>p.up).sort((a,b)=>ang(a)-ang(b));
return base.concat(up)}
function beep(p){if(!ctx||snd.getAttribute('aria-pressed')!=='true')return;
const t=ctx.currentTime,o=ctx.createOscillator(),g=ctx.createGain(),pan=ctx.createPanner();
pan.panningModel='HRTF';const X=(p.x-50)/25,Z=(p.y-50)/25,Y=p.up?2:0;
if(pan.positionX){pan.positionX.value=X;pan.positionY.value=Y;pan.positionZ.value=Z}else pan.setPosition(X,Y,Z);
o.type='triangle';o.frequency.value=p.up?880:440;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.25,t+.03);g.gain.exponentialRampToValueAtTime(.001,t+.4);
o.connect(g).connect(pan).connect(ctx.destination);o.start(t);o.stop(t+.45)}
function stop(){clearTimeout(timer);running=false;play.textContent='音の動きを見る';room.querySelectorAll('i.lit').forEach(e=>e.classList.remove('lit'));const o=room.querySelector('.fsOrb');if(o)o.remove()}
function run(){if(running){stop();return}
const list=pts();if(!list.length)return;running=true;play.textContent='止める';
const orb=document.createElement('span');orb.className='fsOrb';room.appendChild(orb);
let i=0;const step=()=>{if(!running)return;room.querySelectorAll('i.lit').forEach(e=>e.classList.remove('lit'));
if(i>=list.length){stop();return}
const p=list[i++];p.e.classList.add('lit');orb.classList.add('on');orb.classList.toggle('up',p.up);
orb.style.transition=reduce?'none':'left .45s ease,top .45s ease';orb.style.left=p.x+'%';orb.style.top=p.y+'%';beep(p);timer=setTimeout(step,reduce?700:550)};
step()}
play.addEventListener('click',()=>{if(snd.getAttribute('aria-pressed')==='true'&&!ctx){try{ctx=new(window.AudioContext||window.webkitAudioContext)()}catch(e){}}
if(ctx&&ctx.state==='suspended')ctx.resume();run()});
snd.addEventListener('click',()=>{const on=snd.getAttribute('aria-pressed')!=='true';snd.setAttribute('aria-pressed',String(on));
if(on&&!ctx){try{ctx=new(window.AudioContext||window.webkitAudioContext)()}catch(e){}}if(ctx&&ctx.state==='suspended')ctx.resume()});
const sync=()=>{bar.hidden=room.classList.contains('mute')||!room.querySelector('i')};
new MutationObserver(m=>{if(m.some(x=>[...x.addedNodes].some(n=>n.nodeType===1&&n.tagName==='I'))){stop();sync()}}).observe(room,{childList:true});
sync();
})();
