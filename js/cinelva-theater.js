/* 上映方式ガイドの劇場: 客席に座った視点で、方式ごとの画面・座席・音の違いを見せる。
 * 海中の素材(assets/theater)を重ねて映像にし、その光で劇場を照らす。外部通信なし。
 * 3D表示が使えない端末、重い端末、動きを減らす設定では、これまでの図(cinelva-format-3d.js)をそのまま使う。 */
(() => {
'use strict';
/* 作品画面では、海中や都市の代わりにその映画の場面写真を映す。{images:[…]} */
const still = window.CinelvaTheaterStill || null;
const root = document.getElementById('ratioSlider'), stage = root && root.querySelector('.ratioStage'), presets = root && root.querySelector('.f3dTop');
const hold = () => { root && root.classList.remove('theaterWait'); root && root.querySelector('.thHold')?.remove(); };
if (!stage || !presets) { hold(); return; }
const forced = window.__cinelvaTheater === 'on', reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
/* 自動テストはこれまでの図で確認し、劇場は forced で個別に確認する */
if (!forced && (navigator.webdriver || (reduce && !/Windows/.test(navigator.userAgent)))) { hold(); return; }
try { if (!forced && sessionStorage.getItem('cinelvaTheater') === 'off') { hold(); return; } } catch (e) { /* 保存できなくても続ける */ }
let R = null, A = null, ended = false;
const view = document.createElement('div');
view.className = 'thView'; view.setAttribute('role', 'img'); view.setAttribute('aria-label', still ? '客席から見た劇場。スクリーンにこの映画の場面写真が映る' : '客席から見た劇場。スクリーンに海中や未来都市の映像が映る');
const gl = (() => { try { return document.createElement('canvas').getContext('webgl2', { antialias: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: !forced }); } catch (e) { return null; } })();
if (!gl || !gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) { hold(); return; }
view.innerHTML = '<p class="thCap"></p><p class="thLoad">読み込み中</p>';
const snd = document.createElement('button'), blowB = document.createElement('button');
snd.type = blowB.type = 'button'; snd.className = 'thSnd'; blowB.className = 'thBlow'; 
/* 左右や頭上の音の動きはイヤホンで聞こえるので、印を付けておく */
const sound = on => { snd.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4.6" height="6.6" rx="1.8" fill="currentColor"/><rect x="16.4" y="14" width="4.6" height="6.6" rx="1.8" fill="currentColor"/></svg><span></span>'; snd.lastChild.textContent = on ? '音を止める' : '音を出す'; snd.title = 'イヤホン推奨'; }; sound(false); snd.setAttribute('aria-pressed', 'false'); snd.hidden = blowB.hidden = true; view.append(snd, blowB);
/* 映す場面の切り替え */
const scenes = document.createElement('div'); scenes.className = 'thScenes'; scenes.setAttribute('role', 'group'); scenes.setAttribute('aria-label', '映す場面'); scenes.hidden = true;
scenes.innerHTML = '<button type="button" data-s="sea">海中</button><button type="button" data-s="ride">都市</button>'; view.append(scenes);
const tags = document.createElement('div'); tags.className = 'thNames'; tags.hidden = true; tags.innerHTML = '<span>通常</span><span>Dolby Cinema</span>'; view.append(tags);
presets.before(view);
/* 続けられないときは、これまでの図に戻す */
function giveUp(remember) {
  if (ended) return; ended = true; root.classList.remove('theaterOn'); view.remove(); views.remove();
  if (remember) try { sessionStorage.setItem('cinelvaTheater', 'off'); } catch (e) { /* 保存できなくても続ける */ }
  try { if (A) A.c.close(); } catch (e) { /* 既に閉じている */ }
  try { if (R) R.dispose(); } catch (e) { /* 既に失われている */ }
}
const format = () => Number(stage.dataset.v) || 0;
root.classList.add('theaterOn'); hold();
/* 「体感」は客席からの劇場、「図解」は画角とスピーカー配置の図。どちらを見るかは覚えておく */
const views = document.createElement('div'); views.className = 'thViews'; views.setAttribute('role', 'group'); views.setAttribute('aria-label', '見せ方');
views.innerHTML = '<button type="button" data-w="theater">劇場で体感</button><button type="button" data-w="diagram">図解</button>';
function show(w, keep) {
  root.classList.toggle('theaterOn', w === 'theater'); views.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.w === w)));
  if (A && A.on) { if (w === 'theater') A.c.resume(); else A.c.suspend(); }
  if (keep) try { sessionStorage.setItem('cinelvaTheaterView', w); } catch (e) { /* 保存できなくても続ける */ }
  dispatchEvent(new Event('resize'));
}
views.onclick = e => { const b = e.target.closest('button'); if (b) show(b.dataset.w, true); };
if (!still) view.before(views);
try { if (!still && sessionStorage.getItem('cinelvaTheaterView') === 'diagram') show('diagram'); else show('theater'); } catch (e) { show('theater'); }
const script = src => new Promise((ok, ng) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = ng; document.head.append(s); });
const near = new IntersectionObserver(e => { if (!e[e.length - 1].isIntersecting) return; near.disconnect(); script('/js/vendor/three-r159.min.js').then(start).catch(() => giveUp()); }, { rootMargin: '500px 0px' });
near.observe(view);

async function start() {
const calm = reduce;
/* 番号は方式のボタン(stage の data-v)と同じ。W: 画面の横幅(m)、r: 縦横比、D: 客席からの距離(m)、fit: 視界に占める横幅。大きさは一例 */
const STD = { W: 13.5, r: 2.39, D: 13, fit: .84, black: .013, peak: .80, sp: 'wall' };
const F = [
  { ...STD },
  { ...STD, W: 15, fit: .9, black: 0, peak: 1.62, sp: 'atmos' },
  { W: 19, r: 1.9, D: 15, fit: .92, black: .007, peak: 1.0, sp: 'imax6', curve: 1, soft: 1 },
  { W: 21, r: 1.9, D: 15, fit: .94, black: .002, peak: 1.25, sp: 'imax', curve: 1 },
  { W: 25.8, r: 1.43, D: 18, fit: .945, black: .0015, peak: 1.32, sp: 'imax', curve: 1, tall: 1 },
  { ...STD, D: 12, peak: .94, fx: 1, seat: 1 },
  { ...STD, D: 12, peak: .94, fx: 1, seat: 2 },
  { ...STD, W: 14, D: 10.5, fit: .62, black: .004, peak: 1.06, side: 1 },
  { ...STD, W: 14, D: 10.5, fit: .62, black: .004, peak: 1.06, side: 1, fx: 1, seat: 1 },
  { ...STD, loud: 1 },
  { ...STD, W: 18, D: 14, fit: .96, black: .006, peak: 1.0, loud: .4 },
  { ...STD, seat: 3 },
  { ...STD, r: 1.85, W: 12, fit: .8, peak: .8, film: 1 },
  { ...STD, pens: 1 },
  { ...STD, live: 1 },
  { ...STD, W: 14, D: 10.5, fit: .62, black: .004, peak: 1.06, side: 1, sp: 'atmos' }
];
let open = 0, cmp = false, shown = 'sea', ride = null, asked = null, cur = format(), blow = false, T = 20, call = 99, nextCall = 22, since = 0;
const upscale = () => document.querySelector('#imax-upscale [data-blow="' + (blow ? 0 : 1) + '"]');
function label() {
  const f = F[cur], big = f.curve && blow;
  view.querySelector('.thCap').textContent = (big ? '2.39' : f.r.toFixed(2)) + ':1　横' + Math.round(f.W) + 'm';
  blowB.hidden = still ? cur !== 1 : !(cur >= 1 && cur <= 3); blowB.textContent = cur === 1 ? (cmp ? '全面で見る' : '通常と並べる') : blow ? '本来の画角に戻す' : '拡大上映だとこうなる'; blowB.setAttribute('aria-pressed', String(cur === 1 ? cmp : blow));
  scenes.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.s === shown)));
  scenes.hidden = !!still || !!F[cur].live || snd.hidden;
}
const inRide = () => shown === 'ride' && ride && !F[cur].live;
/* 未来都市の素材は、選ばれたときに初めて読み込む */
function toRide() {
  asked = asked || script('/js/cinelva-theater-city.js?v=20261224f').then(() => window.CinelvaTheaterCity({ THREE, R, load, mat, val, noise, pass }));
  return asked.then(x => { ride = x; });
}
scenes.onclick = e => {
  const b = e.target.closest('button'); if (!b || b.dataset.s === shown) return; const go = () => { shown = b.dataset.s; dip = 1; since = 0; nextCall = T + .8; label(); };
  if (b.dataset.s === 'sea' || ride) { go(); return; }
  b.classList.add('wait'); toRide().then(go).catch(() => { asked = null; }).finally(() => b.classList.remove('wait'));
};
/* 方式と「拡大上映」の選択は、これまでの図と同じ場所から受け取る */
function sync() {
  if (ended) return; const n = format(), up = still ? !!still.bars && n >= 2 && n <= 4 : (n === 2 || n === 3) && document.querySelector('#imax-upscale [data-blow="1"]')?.getAttribute('aria-pressed') === 'true';
  if (n !== cur) { if (F[n].live || F[cur].live) dip = 1; cur = n; since = 0; cmp = false; if (still && open > 4.3) open = 3.01 + Math.floor((open - 3) / 9) * 9; nextCall = Math.min(nextCall, T + 1.5); } blow = up; label();
}
new MutationObserver(sync).observe(stage, { attributes: true, subtree: true, attributeFilter: ['data-v', 'aria-pressed'] });
blowB.onclick = () => { if (cur === 1) { cmp = !cmp; label(); } else upscale()?.click(); };
const legacyUpscale = window.showUpscale;
if (legacyUpscale) window.showUpscale = () => { legacyUpscale(); if (!ended && root.classList.contains('theaterOn')) view.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
if (still) sync(); else label();

/* ---------- 描画の土台 ---------- */
const canvas = gl.canvas; canvas.setAttribute('aria-hidden', 'true');
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); giveUp(); });
try { R = new THREE.WebGLRenderer({ canvas, context: gl, antialias: false }); } catch (e) { giveUp(); return; }
R.autoClear = false;
const HF = THREE.HalfFloatType, V3 = THREE.Vector3, V2 = THREE.Vector2, LIN = THREE.LinearFilter, TRI = THREE.LinearMipmapLinearFilter, val = v => ({ value: v });
const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: HF, depthBuffer: false, minFilter: LIN, magFilter: LIN, ...o }), mip = { generateMipmaps: true, minFilter: TRI };
const N = 256, nd = new Uint8Array(N * N * 4); { let s = 7; for (let i = 0; i < nd.length; i++) { s = (s * 16807) % 2147483647; nd[i] = s >> 8 & 255; } }
const noise = new THREE.DataTexture(nd, N, N); noise.wrapS = noise.wrapT = THREE.RepeatWrapping; noise.magFilter = LIN; noise.minFilter = TRI; noise.generateMipmaps = true; noise.needsUpdate = true;
const tex = {}, names = ['plate.webp', 'depth.jpg', 'wl.webp', 'wr.webp', 'whale.webp', 'diver.webp', 'turtle.webp', 'fish.webp', 'fg-left.webp', 'fg-right.webp', 'seat.webp', 'seat4dx.webp', 'seatmx.webp', 'seatpr.webp'];
const load = async f => { const im = new Image(); im.src = '/assets/theater/' + f + '?v=20261224b'; await im.decode(); const t = new THREE.Texture(im); t.premultiplyAlpha = true; t.generateMipmaps = true; t.minFilter = TRI; t.magFilter = LIN; t.anisotropy = 8; t.flipY = false; t.needsUpdate = true; if (f.startsWith('seat')) t.wrapS = THREE.RepeatWrapping; return t; };
const shots = [], picture = async src => { const im = new Image(); im.crossOrigin = 'anonymous'; im.src = src; await im.decode(); const t = new THREE.Texture(im); t.generateMipmaps = true; t.minFilter = TRI; t.magFilter = LIN; t.anisotropy = 8; t.flipY = false; t.needsUpdate = true; return t; };
try {
  /* 1枚目だけ待つ。残りは届いた順に加える */
  if (still) { shots.push(await picture(still.images[0])); still.images.slice(1).forEach(src => picture(src).then(t => shots.push(t)).catch(() => {})); }
  await Promise.all(names.filter(f => !still || /^seat(4dx|mx)?\.webp$/.test(f)).map(async f => { tex[f.split('.')[0]] = await load(f); }));
} catch (e) { giveUp(); return; }
if (ended) return;
view.querySelector('.thLoad').remove(); view.prepend(canvas); snd.hidden = !!still; scenes.hidden = !!still || !!F[cur].live;
let film = rt(1500, 1049, mip), sideL = rt(1000, 560, mip), sideR = rt(1000, 560, mip);
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene(), qc = new THREE.Camera(); quad.frustumCulled = false; qs.add(quad);
const mat = (fs, u, o = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'out vec2 q;void main(){q=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'precision highp float;out vec4 o;in vec2 q;' + fs, uniforms: u, depthTest: false, depthWrite: false, ...o });
function pass(m, target) { quad.material = m; R.setRenderTarget(target); R.render(qs, qc); }

/* ---------- 映画の中身 ----------
 * 座標は元の絵の 0〜1(上が0)。ScreenXの壁は左へ -0.8、右へ 1.8 まで続く。 */
const fu = { T: val(0), noiseT: val(noise), plate: val(tex.plate), depth: val(tex.depth), wl: val(tex.wl), wr: val(tex.wr), whale: val(tex.whale), diver: val(tex.diver), turtle: val(tex.turtle), fgl: val(tex['fg-left']), fgr: val(tex['fg-right']), fish: val(tex.fish),
  span: val(new THREE.Vector4()), wp: val(new V3()), swim: val(new V3()), surge: val(0), px: val(1), live: val(0), wide: val(0) };
const WATER = `uniform float T,surge;uniform sampler2D noiseT,whale;uniform vec3 wp;const float AR=1.43;const vec2 SUN=vec2(.47,-.20);
float n2(vec2 p){return texture(noiseT,p/256.).r;}
float sm(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return n2(i+f+.5);}
/* クジラ: 背骨のしなりに沿って曲げる。頭はわずかに、尾へ行くほど大きく遅れて動き、尾びれは最後にしなる。
    s=頭から尾への位置(0〜1)、swim.x=尾の打つ位相、swim.y=体の傾き */
 uniform vec3 swim;vec2 wu;
 float spine(float s){float b=max(s-.30,0.),f=max(s-.785,0.);return .040*b*b*sin(swim.x-2.1*b)+.075*f*sin(swim.x-2.15);}
 vec4 whaleAt(vec2 p,float lod){const float H=.3816;vec2 v=(p-wp.xy)/(vec2(988./1500.,377./1049.)*wp.z)*vec2(1.,H);
  vec2 c=vec2(.42,.19);float ca=cos(swim.y),sa=sin(swim.y);v=c+mat2(ca,sa,-sa,ca)*(v-c);
  float s=v.x,n=v.y-.18;for(int i=0;i<3;i++){float y=spine(s),t=atan(spine(s+.01)-y,.01);n=(v.y-.18-y)/max(cos(t),.6);s=v.x+n*sin(t);}
  vec2 u=vec2(s,.18+n);
  /* 胸びれ: 付け根から先へ、体より遅れて前後にそよぐ */
  float w=smoothstep(.235,.345,u.y)*smoothstep(.58,.50,u.x);u.x+=w*.008*sin(swim.x-1.5);
  u.y/=H;wu=u;if(u.x<0.||u.x>1.||u.y<0.||u.y>1.)return vec4(0);return lod<0.?texture(whale,u,-.5):textureLod(whale,u,lod+1.);}
float caus(vec2 p){float a=sm(p+vec2(T*.35,T*.12)),b=sm(p*1.13+vec2(-T*.28,T*.21)+17.),c=sm(p*2.1+vec2(T*.2,-T*.33)+5.);
 float r=1.-abs(a-b)*3.6;float s=1.-abs(b-c)*3.2;return pow(max(r,0.),7.)*.75+pow(max(s,0.),9.)*.4;}
/* 水面から差す光の筋。クジラの体が光をさえぎり、影の筋が落ちる */
float shafts(vec2 p,float j){vec2 d=vec2((p.x-SUN.x)*AR,p.y-SUN.y);float a=atan(d.x,d.y),l=length(d);
 float s=sm(vec2(a*13.+T*.05,T*.10))*.6+sm(vec2(a*31.-T*.07,T*.16+9.))*.4;s=smoothstep(.42,.80,s);s+=.55*smoothstep(.45,.8,sm(vec2(a*6.-T*.03,3.+T*.05)));
 float oc=0.;for(int i=0;i<10;i++){vec2 k=mix(p,SUN,(float(i)+j)/10.*.75);oc+=whaleAt(k,4.5).a;}
 return s*exp(-l*1.35)*exp(-oc*.42);}`;
const rays = rt(500, 350); fu.rays = val(rays.texture);
const raysM = mat(WATER + `uniform vec4 span;void main(){vec2 p=vec2(mix(span.x,span.y,q.x),mix(span.w,span.z,q.y));float s=0.;for(int i=0;i<5;i++)s+=whaleAt(mix(p,SUN,.10+float(i)*.12),4.5).a;o=vec4(shafts(p,.5),min(s,3.),0.,1.);}`, fu);
const filmM = mat(WATER + `uniform sampler2D rays,plate,depth,wl,wr,diver,turtle,fgl,fgr;uniform vec4 span;uniform float px,wide;
uniform float live;
/* ライブビューイング: 照明の動くステージと客席の影 */
vec3 concert(vec2 p){vec2 u=vec2((p.x-.5)*2.39,(.5-p.y)/.6*2.)/vec2(1.2,1.);float hz=.55+.75*sm(vec2(u.x*3.+T*.25,u.y*3.-T*.12))*sm(vec2(u.x*7.-T*.2,u.y*6.));
 vec3 c=vec3(.010,.006,.024)+vec3(.022,.007,.050)*exp(-abs(u.y+.35)*2.6)*hz;float beat=.72+.28*pow(.5+.5*sin(T*5.),3.);
 for(int i=0;i<8;i++){float k=float(i),x=(k-3.5)*.31,a=.55*sin(T*.7+k*1.1)+.16*sin(T*1.3+k*2.);vec2 d=u-vec2(x,1.02);float l=max(-d.y,0.),w=.018+l*.085,off=d.x-tan(a)*l;
  float b=exp(-off*off/(w*w))/(1.+l*1.5)*step(d.y,0.)*smoothstep(-.62,-.2,u.y);vec3 h=mod(k,3.)<.5?vec3(1.,.16,.50):mod(k,3.)<1.5?vec3(.18,.45,1.):vec3(1.,.62,.22);c+=h*b*hz*1.5*beat;c+=h*exp(-dot(d,d)*900.)*7.;}
 float fl=smoothstep(-.40,-.44,u.y)*smoothstep(-.75,-.44,u.y);c+=vec3(.40,.22,.60)*fl*(.03+.34*sm(vec2(u.x*5.+T*.4,3.)))*beat;
 for(int j=0;j<3;j++){float k=float(j),w=.060+k*.030,x=u.x/w+k*.37,id=floor(x);vec2 f=vec2((fract(x)-.5)*w,u.y+.74+k*.075-.025*n2(vec2(id*5.3,k*9.)+.5)-.012*sin(T*5.+id*1.7));float m=smoothstep(.006,-.004,min(length(f)-w*.27,max(abs(f.x)-w*.42,f.y+w*.30)));if(n2(vec2(id*3.1,k*4.)+.5)>.62){vec2 h=f-vec2(.02*sin(T*4.+id),w*.75);m=max(m,smoothstep(.006,-.003,max(abs(h.x)-.010,abs(h.y)-w*.62)));}c=mix(c,vec3(.0022,.0016,.004)*(3.-k),m);}
 return c;}
vec3 lin(vec3 c){return pow(max(c,0.),vec3(2.2));}
vec3 un(vec4 c){return lin(c.rgb/max(c.a,.004));}
vec4 spr(sampler2D t,vec2 u,float b){if(u.x<0.||u.x>1.||u.y<0.||u.y>1.)return vec4(0);return texture(t,u,b);}
void main(){
 vec2 p=vec2(mix(span.x,span.y,q.x),mix(span.w,span.z,q.y));if(live>.5){o=vec4(concert(p),1.);return;}
 /* ゆっくり寄るカメラ。近いものほど大きく動く */
 float push=.075+.040*sin(T*.17);vec2 pan=vec2(sin(T*.21),.45*sin(T*.29))*.017*mix(1.,smoothstep(0.,.16,p.x)*smoothstep(1.,.84,p.x),wide);
 vec2 c=vec2(.5,.52),uv=c+(p-c)/(1.+push);
 float mainp=step(0.,p.x)*step(p.x,1.);
 float dn=texture(depth,clamp(uv,0.,1.)).r*mainp;
 uv=c+(p-c)/(1.+push*(.55+1.3*dn))-pan*(.3+1.7*dn)*mainp;
 /* 水のゆらぎ。水面に近いほど強い */
 float top=smoothstep(.30,.0,p.y);
 vec2 wob=vec2(sm(p*vec2(9.,14.)+vec2(0.,T*.55))-.5,sm(p*vec2(8.,17.)+vec2(T*.5,7.))-.5);
 {float sch=smoothstep(.62,.40,p.y)*mainp*smoothstep(0.,.05,p.x)*smoothstep(1.,.95,p.x);vec2 h=vec2(sm(p*vec2(15.,11.)+vec2(T*.42,3.)),sm(p*vec2(13.,15.)+vec2(8.,T*.36)))-.5;uv+=sch*(h*vec2(.017,.013)+vec2(.006*sin(T*.5+p.y*9.),.004*sin(T*.62+p.x*11.)));
  float weed=smoothstep(.62,.80,p.y)*mainp*smoothstep(0.,.05,p.x)*smoothstep(1.,.95,p.x);uv.x+=weed*(1.05-p.y)*.012*sin(T*1.1+p.x*17.+p.y*6.);}
  uv+=wob*mix(.0022,.020,top)*(1.-dn*.8);
 vec3 bg;
 if(p.x<0.)bg=texture(wl,vec2(1.+uv.x/.8,uv.y)).rgb;else if(p.x>1.)bg=texture(wr,vec2((uv.x-1.)/.8,uv.y)).rgb;
 else{vec2 k=clamp(uv,.001,.999);bg=texture(plate,k,-1.).rgb;vec3 s1=textureLod(plate,k,2.2).rgb,s2=textureLod(plate,k,5.).rgb;bg=clamp(bg+(bg-s1)*.32+(s1-s2)*.16,0.,1.);}
 vec3 col=lin(bg);
 float lum=dot(col,vec3(.2,.7,.1));
 /* 海底とサンゴにゆらめく光 */
 float bed=smoothstep(.56,.80,p.y);float cz=caus(vec2(p.x*AR*16.,pow(max(p.y-.45,0.),.75)*40.));
 col*=1.+bed*(cz*2.6-.25);
 col+=vec3(.10,.26,.30)*top*caus(p*vec2(20.,46.))*1.3;
 vec2 ry=texture(rays,q).rg;float s=ry.x;
 vec3 beam=vec3(.36,.70,.86);
 col*=1.-.10*ry.y*smoothstep(.1,.5,p.y);
 /* カメ */
 {vec2 o=vec2(1235./1500.+.055*sin(T*.21),446./1049.+.016*sin(T*.5));vec2 z=vec2(218./1500.,160./1049.);vec2 u=(p-o)/z-.5;float a=.07*sin(T*1.1);u=mat2(cos(a),sin(a),-sin(a),cos(a))*u+.5;u.x-=.05*max(0.,u.y-.45)/.55*sin(T*2.2);vec4 t=spr(turtle,u,-.5);col=mix(col,un(t)*1.05+beam*s*.10,t.a);}
 /* クジラ */
 {vec4 w=whaleAt(p,-1.);vec2 u=wu;vec3 k=un(w);float up=smoothstep(.62,.12,u.y-.16*u.x);
  k*=.52+up*(caus(p*vec2(17.,24.)+3.)*2.0+.22);k=mix(k,vec3(.012,.11,.21),.10+.55*swim.z+.16*smoothstep(.3,1.,u.x));col=mix(col,k,w.a);}
 /* ダイバー */
 {vec2 o=vec2(513./1500.+.018*sin(T*.41),468./1049.+.012*sin(T*.83));vec2 u=(p-o)/vec2(270./1500.,308./1049.);u.x-=.06*max(0.,u.y-.42)/.58*sin(T*3.4-u.y*5.);vec4 d=spr(diver,u,-.5);
  vec3 k=un(d);k*=1.+1.1*caus(p*30.)*smoothstep(.6,.1,u.y);col=mix(col,k,d.a);}
 col+=beam*s*(.20+.14*surge)*(1.-.55*dn);
 /* 遠くのかすみ */
 col+=vec3(.004,.022,.036)*(1.-dn)*smoothstep(.95,.35,p.y);
 /* 手前のサンゴ。少しだけ焦点を外す */
 if(mainp>.5){float nz=1.+push*2.1;vec2 zl=vec2(731./1500.,594./1049.)*nz*1.03,zr=vec2(380./1500.,284./1049.)*nz;vec2 sw=vec2(.0035*sin(T*.7),0.)-pan*2.4;
  vec4 a=spr(fgl,(p-vec2(-.034,1.02-zl.y)-sw)/zl,.3);col=mix(col,un(a)*(.95+cz*1.5*bed),a.a);
  a=spr(fgr,(p-vec2(1.034-zr.x,1.02-zr.y)-sw)/zr,.3);col=mix(col,un(a)*(.95+cz*1.5*bed),a.a);}
 /* 明るい所は本物の光のように伸ばす */
 lum=dot(col,vec3(.2,.7,.1));col*=1.+1.5*smoothstep(.45,1.1,lum);
 /* 映画の階調: 影は深い青へ沈め、光は暖かい白へ。画面の端と下を落として視線を中央へ */
 lum=dot(col,vec3(.2,.7,.1));col*=mix(.32,1.12,smoothstep(.0,.40,lum));col=max(mix(vec3(lum),col,mix(1.0,.84,smoothstep(.25,.9,lum))),0.);
 col*=mix(vec3(.80,.94,1.06),vec3(1.14,1.02,.88),smoothstep(.10,.75,lum));
 float warm=smoothstep(.02,.16,col.r-col.b);col*=1.+warm*vec3(.95,.62,.42);
 vec2 vg=(p-vec2(.48,.36))*vec2(.95,1.05);if(mainp>.5)col*=1.-.62*smoothstep(.18,.75,length(vg));else col*=.62;
 o=vec4(col,1.);}`, fu);

/* 魚の群れ・泡・ただよう粒 */
const rnd = i => { const x = Math.sin(i * 91.7) * 43758.5; return x - Math.floor(x); };
const bits = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1, 8, 1)); { const n = 420, a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([rnd(i), rnd(i + 500), rnd(i + 1000), i < 210 ? 0 : i < 262 ? 1 : i < 392 ? 2 : 3], i * 4); bits.setAttribute('at', new THREE.InstancedBufferAttribute(a, 4)); bits.instanceCount = n; }
const bitsM = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: fu, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  vertexShader: `in vec4 at;out vec2 u;out float k,a,z;out vec2 pp;uniform vec4 span;uniform float T;
  void main(){k=at.w;vec2 g=position.xy;u=uv;vec2 c,s;float r=0.;a=1.;z=at.z;
   if(k<.5){float set=floor(at.x*3.);float dir=set==1.?-1.:1.;float sp=.020+.012*set;float t=fract(T*sp*.95+set*.37)*3.2-1.1;t=dir>0.?t:1.-t;
     float ph=T*(.5+.25*at.y)+at.z*6.28;vec2 off=vec2((fract(at.x*3.)-.5)*.62,(at.y-.5)*.20)+vec2(cos(ph),sin(ph)*.7)*.022;off.y+=.035*sin(off.x*9.+T*.6+set);
     c=vec2(t,.30+set*.17)+off;float sz=mix(.009,.020,at.z*at.z)*(set==2.?1.5:1.);s=vec2(sz*1.75,sz*1.43);g.x*=dir;float tail=max(0.,.5-uv.x);g.y+=tail*tail*.9*sin(T*9.+at.y*30.);r=.10*cos(ph)*dir;
     float kind=floor(at.y*3.99);vec4 F0=kind<1.?vec4(0.,110.,62.,0.):kind<2.?vec4(114.,94.,50.,0.):kind<3.?vec4(212.,92.,52.,0.):vec4(406.,88.,44.,0.);u=vec2((F0.x+uv.x*F0.y)/498.,(1.-uv.y)*F0.z/62.);a=mix(.55,1.,at.z);}
   else if(k<1.5){float t=fract(T*(.10+.05*at.y)+at.x);float burst=floor(at.z*3.)*.333;t=fract(T*.16+burst+at.x*.10);c=vec2(.455+.018*sin(T*.41)+(at.y-.5)*.022*(.3+t*2.)+.006*sin(T*3.+at.z*20.)*t,.50-t*.52);float sz=(.0022+.0062*at.y*at.y)*(.6+t);s=vec2(sz,sz*1.43);a=smoothstep(0.,.04,t)*smoothstep(1.,.75,t);}
   else{float b=k<2.5?0.:1.;float d=mix(.3,1.,at.z);c=vec2(fract(at.x+T*.0105*d)*2.6-.8,fract(at.y-T*.0050*d+.01*sin(T*.5+at.x*20.)));float sz=b<.5?mix(.0009,.0022,at.z):mix(.010,.030,at.z);s=vec2(sz,sz*1.43);a=b<.5?.5*d:.050;}
   g=mat2(cos(r),-sin(r),sin(r),cos(r))*g;vec2 p=c+vec2(g.x,-g.y)*s;pp=p;
   gl_Position=vec4((p.x-span.x)/(span.y-span.x)*2.-1.,1.-(p.y-span.z)/(span.w-span.z)*2.,0.,1.);}`,
  fragmentShader: 'precision highp float;out vec4 o;in vec2 u;in float k,a,z;in vec2 pp;' + WATER + `uniform sampler2D fish;void main(){
   if(k<.5){vec4 f=texture(fish,u);vec3 c=pow(f.rgb/max(f.a,.01),vec3(2.2))*1.15+vec3(.16,.42,.52)*caus(pp*34.)*.5;c=mix(vec3(.015,.13,.23),c,mix(.35,.95,z));float al=f.a*a;o=vec4(c*al,al);}
   else{vec2 c=u*2.-1.;float r=length(c);if(r>1.)discard;
    if(k<1.5){float e=smoothstep(.62,.95,r)*smoothstep(1.,.93,r);float g=exp(-dot(c-vec2(-.35,.4),c-vec2(-.35,.4))*22.);float b=exp(-dot(c-vec2(.3,-.4),c-vec2(.3,-.4))*9.)*.3;vec3 v=vec3(.45,.85,1.)*(e*.9+b)+g*2.6;o=vec4(v*a,(.10+e*.4)*a);}
    else if(k<2.5)o=vec4(vec3(.40,.70,.80)*a*smoothstep(1.,.2,r)*.55,0.);
    else o=vec4(vec3(.30,.70,.90)*a*(smoothstep(1.,.88,r)*(.55+.45*smoothstep(.5,.95,r)))*smoothstep(.95,.2,pp.y),0.);}}` });
const bitsMesh = new THREE.Mesh(bits, bitsM), bitsScene = new THREE.Scene(); bitsMesh.frustumCulled = false; bitsScene.add(bitsMesh);
/* 場面写真: 横の写る範囲はどの方式でも同じにし、縦だけ方式の画角で変わる。ゆっくり寄り、9秒ごとに次の1枚へ溶ける */
const su = { a: val(null), b: val(null), k: val(0), za: val(1), zb: val(1), on: val(0), span: fu.span };
const stillM = mat(`uniform sampler2D a,b;uniform float k,za,zb,on;uniform vec4 span;
vec3 one(sampler2D t,vec2 p,float z){vec2 g=vec2(textureSize(t,0));float ar=g.x/g.y;vec2 u=vec2(.5+(p.x-.5)*1.43/ar,p.y);u=.5+(u-.5)/z;float w=max(0.,max(-u.x,u.x-1.));u.x=u.x<0.?-u.x:u.x>1.?2.-u.x:u.x;vec3 c=w>0.?textureLod(t,u,3.+w*6.).rgb:texture(t,u,-.5).rgb;c=pow(c,vec3(2.2))*exp(-w*1.4);float l=dot(c,vec3(.2,.7,.1));return c*(1.+.55*smoothstep(.55,1.,l));}
void main(){vec2 p=vec2(mix(span.x,span.y,q.x),mix(span.w,span.z,q.y));vec3 c=one(a,p,za);if(k>0.)c=mix(c,one(b,p,zb),k);o=vec4(c*on,1.);}`, su);
const HOLD = 9, breathe = t => .06 * (.5 - .5 * Math.cos(t * .11)), ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function reel() {
  const t = Math.max(0, open - 3), i = Math.floor(t / HOLD), n = shots.length, f = t - i * HOLD, zoom = x => calm ? 1 : 1 + .007 * x;
  su.a.value = shots[i % n]; su.b.value = shots[(i + 1) % n]; su.k.value = n > 1 ? ease(HOLD - 1.6, HOLD, f) : 0; su.za.value = zoom(f + 1.6); su.zb.value = zoom(Math.max(0, f - HOLD + 1.6));
  if (n === 1) su.za.value = calm ? 1 : 1 + breathe(t);   // 1枚だけのときは、ゆっくり寄って戻る
  su.on.value = calm ? 1 : ease(2.2, 4.2, open); hu.house.value = calm ? 0 : 1 - ease(.7, 3.2, open);
}
function shoot(target, x0, x1, y0, y1) { if (still) { fu.span.value.set(x0, x1, y0, y1); target.texture.generateMipmaps = true; pass(stillM, target); return; } if (inRide()) { ride.shoot(target, x0, x1, y0, y1); return; } fu.span.value.set(x0, x1, y0, y1); pass(raysM, rays); target.texture.generateMipmaps = false; pass(filmM, target); target.texture.generateMipmaps = true; R.setRenderTarget(target); bitsMesh.visible = !fu.live.value; R.render(bitsScene, qc); }

/* ---------- 劇場 ---------- */
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(80, 1, .05, 90);
let glowA = rt(4, 2), glowB = rt(4, 2), glowT = -9;
const hu = { house: val(0), film: val(film.texture), glow: val(glowA.texture), sL: val(sideL.texture), sR: val(sideR.texture), seat: val(tex.seat), seat4: val(tex.seat4dx), jolt: val(0), kind: val(0), filmy: val(0), split: val(0), pens: val(0), S: val(new THREE.Vector4()), bar: val(1), room: val(new THREE.Vector4()), black: val(0), peak: val(1), side: val(0), fx: val(0), sway: val(1), rise: val(.38), T: val(0), curve: val(0), led: val(0), noiseT: val(noise), px: val(new V2()), surge: fu.surge };
const LIT = `uniform sampler2D film,sL,sR,noiseT;uniform vec4 S,room;uniform float bar,black,peak,side,fx,T,led,surge,house;
flat in vec3 E[8];vec3 lit(vec3 p,vec3 n){vec3 c=vec3(0);float A=S.x*S.y*4./6.;
 for(int i=0;i<6;i++){vec2 g=vec2(float(i%3)-1.,float(i/3)-.5);vec3 l=vec3(g.x*S.x*.66,S.z+g.y*S.y*bar,S.w)-p;float d2=dot(l,l);l/=sqrt(d2);
  c+=E[i]*max(dot(n,l)*.85+.15,0.)*max(-l.z,.05)*A*bar/(3.14*d2+A*.5);}
 if(side>.01){vec3 a=E[6],b=E[7];c+=side*peak*.45*(a*max(-n.x*.6+.4,0.)+b*max(n.x*.6+.4,0.));}
 return mix(vec3(dot(c,vec3(.2,.7,.1))),c,.62)*2.6+house*vec3(1.,.69,.42)*(.9+1.1*max(n.y,0.));}`;
const LV = `flat out vec3 E[8];uniform sampler2D glow;uniform float peak;void main(){for(int i=0;i<6;i++)E[i]=texelFetch(glow,ivec2(i%3,i/3),0).rgb*peak;E[6]=texelFetch(glow,ivec2(3,0),0).rgb;E[7]=texelFetch(glow,ivec2(3,1),0).rgb;`;
const glowU = { film: val(film.texture), sL: val(sideL.texture), sR: val(sideR.texture), old: val(null), k: val(1) };
const glowM = mat(`uniform sampler2D film,sL,sR,old;uniform float k;void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec3 c=p.x>2?(p.y<1?textureLod(sL,vec2(.6,.5),6.).rgb:textureLod(sR,vec2(.4,.5),6.).rgb):textureLod(film,.5+vec2((float(p.x)-1.)*.33,(float(p.y)-.5)*.5),6.).rgb;o=vec4(mix(texelFetch(old,p,0).rgb,min(c,vec3(1.5)),k),1.);}`, glowU);
const hallM = (vs, fs, o = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: hu, vertexShader: 'precision highp float;' + vs.replace('void main(){', LV), fragmentShader: 'precision highp float;out vec4 o;' + LIT + fs, ...o });
const add = m => { m.frustumCulled = false; scene.add(m); return m; };
/* 壁・天井・床: 暗い布と吸音板 */
{
  const g = new THREE.BufferGeometry(), p = [], n = [], f = (a, b, c, d, nn) => [a, b, c, a, c, d].forEach(v => { p.push(...v); n.push(...nn); });
  f([-1, 0, 0], [-1, 1, 0], [-1, 1, 1], [-1, 0, 1], [1, 0, 0]); f([1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1], [-1, 0, 0]); f([-1, 1, 0], [1, 1, 0], [1, 1, 1], [-1, 1, 1], [0, -1, 0]); f([-1, 0, 0], [1, 0, 0], [1, 0, 1], [-1, 0, 1], [0, 1, 0]); f([-1, 0, 1], [1, 0, 1], [1, 1, 1], [-1, 1, 1], [0, 0, 1]);
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  add(new THREE.Mesh(g, hallM(`out vec3 P,NN;uniform vec4 room;void main(){vec3 p=position;P=vec3(p.x*room.x,mix(room.z,room.y,p.y),mix(6.,room.w,p.z));NN=normal;gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}`,
  `in vec3 P,NN;float sn(vec2 p){return texture(noiseT,p/256.).r;}void main(){vec3 n=NN;float a;
   if(abs(n.x)>.5){/* ひだのある幕 */float f=P.z*7.+.6*sin(P.z*2.3)+.25*sin(P.y*.7+P.z*3.);float c=cos(f);n=normalize(vec3(n.x,0.,c*.75));a=.050*(.55+.45*sin(f))*(.8+.4*sn(P.zy*vec2(60.,9.)));a*=1.-.96*side;}
   else if(n.y<-.5){vec2 t=P.xz/vec2(1.2,1.2),i=floor(t),g=abs(fract(t)-.5);float r=sn(i*3.7+.5);a=.030*(.45+.9*r)*(1.-.8*smoothstep(.475,.49,max(g.x,g.y)));a*=.75+.5*sn(P.xz*40.);}
   else a=n.y>.5?.030*(.7+.6*sn(P.xz*30.)):.012;
   float cy=min(P.y-room.z,room.y-P.y);vec3 c=lit(P,n)*a*(.35+.65*smoothstep(0.,2.2,cy))*1.5;o=vec4(c,1.);}`, { side: THREE.DoubleSide })));
}
/* スクリーン */
const SCR = `vec3 grade(vec3 c,float pk,float bk){c*=pk;float g=dot(c,vec3(.2,.7,.1)),hi=smoothstep(1.2,1.6,pk),lo=smoothstep(1.,.8,pk);c=max(mix(vec3(g),c,1.+.08*hi-.10*lo),0.);c*=mix(1.,mix(.50,1.,smoothstep(0.,.16,g)),hi);return c+bk*vec3(.80,.95,1.);}vec3 show(vec3 c){return grade(c,peak,black);}`;
add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2, 48, 1), hallM(`out vec2 q;uniform vec4 S;uniform float curve;void main(){q=uv;float b=curve*position.x*position.x*S.x*.08,k=1.+b/S.w;/* 端が手前に来ても、客席から見た縦横比が変わらないようにする */vec3 p=vec3(position.x*S.x*k,S.z*k+position.y*S.y*k,S.w+b);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
  `in vec2 q;uniform float filmy,split;${SCR}float hh(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}void main(){float fr=floor(T*18.);vec2 s=(q-.5)/vec2(1.,bar);s+=filmy*(vec2(hh(vec2(fr,1.)),hh(vec2(fr,2.)))-.5)*.0009;vec2 fw=fwidth(q)*1.2;vec2 tx=max(1./vec2(textureSize(film,0)),fwidth(q)*.62);vec3 f0=texture(film,.5+s,-.8).rgb,fa=texture(film,.5+s+vec2(tx.x,0.)).rgb,fb=texture(film,.5+s-vec2(tx.x,0.)).rgb,fc=texture(film,.5+s+vec2(0.,tx.y)).rgb,fd=texture(film,.5+s-vec2(0.,tx.y)).rgb;vec3 lo=min(f0,min(min(fa,fb),min(fc,fd))),hi=max(f0,max(max(fa,fb),max(fc,fd)));f0=clamp(f0+(f0*4.-fa-fb-fc-fd)*.24*(1.-filmy),lo*.86,hi*1.14+.002);
 vec3 c=vec3(black*.6);vec3 fin=show(f0)+house*vec3(.060,.045,.032)*(1.2-.5*abs(q.x-.5));if(split>0.){fin=mix(grade(f0,.80,.013),fin,smoothstep(split-.0015,split+.0015,q.x));fin=mix(fin,vec3(.9),smoothstep(.0022,.0008,abs(q.x-split))*step(split,.985));}c=mix(c,fin,smoothstep(.5,.5-fw.y/bar,abs(s.y)));if(filmy>.01){float l=dot(c,vec3(.2,.7,.1));vec3 w=mix(vec3(l),c,.90)*vec3(1.07,1.0,.90);w*=.985+.03*hh(vec2(fr,3.));w*=1.+(hh(floor(q*vec2(520.,300.))+fr)-.5)*.15;
   float sx=hh(vec2(floor(T*1.7),7.));w+=vec3(.022,.020,.014)*smoothstep(.0009,.0,abs(q.x-sx-.002*sin(q.y*9.)))*step(.80,hh(vec2(floor(T*1.7),9.)));w*=1.-.30*smoothstep(.006,.002,length((q-vec2(hh(vec2(fr,4.)),hh(vec2(fr,5.))))*vec2(1.85,1.)))*step(.93,hh(vec2(fr,6.)));c=mix(c,w,filmy);}
  vec2 e=smoothstep(vec2(.5),.5-fw,abs(q-.5));o=vec4(c*mix(e.x,1.,side)*e.y,1.);}`)));
/* スクリーンの額縁: 暗い場面でも画面の大きさがわかるよう、映像の光を受けて縁が見える */
add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2, 48, 1), hallM(`out vec2 d;uniform vec4 S;uniform float curve;void main(){vec2 h=S.xy+.24;d=position.xy*h;float b=curve*position.x*position.x*S.x*.08,k=1.+b/S.w;vec3 p=vec3(d.x*k,S.z*k+d.y*k,S.w-.03+b);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
  `in vec2 d;void main(){vec2 e=abs(d)-S.xy;e.x-=side*9.;float m=max(e.x,e.y),w=fwidth(m);if(m<-.05)discard;vec3 a=vec3(0);for(int i=0;i<6;i++)a+=E[i]/6.;a=mix(vec3(dot(a,vec3(.2,.7,.1))),a,.55);
   float inner=smoothstep(.02,.06+w,m),edge=smoothstep(.055+w,.015,abs(m-.21));float top=e.y>e.x?(d.y>0.?.75:1.25):1.;
   vec3 c=(vec3(.0045,.0048,.0055)+a*.018*exp(-m*3.))*inner*top;c+=(vec3(.0100,.0108,.0125)+a*.028)*edge*top;o=vec4(c,1.);}`)));
/* ScreenXの左右の壁。正面と同じ黒い額縁で四辺を囲む */
for (const k of [-1, 1]) add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), hallM(`out vec3 P;out vec2 q;out vec2 d;out vec2 h;uniform vec4 S,room;void main(){float L=-1.4-S.w;h=vec2(L*.5,S.y);d=(uv-.5)*2.*(h+.24);q=d/h*.5+.5;float z=(S.w-1.4)*.5+d.x*${k < 0 ? '-1.' : '1.'};vec3 p=vec3(${k}.*(S.x+.004),S.z+d.y,z);P=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
  `in vec3 P;in vec2 q,d,h;${SCR}void main(){vec2 e=vec2(d.x*${k < 0 ? '-1.' : '1.'}<0.?abs(d.x)-h.x:d.x*0.-1.,abs(d.y)-h.y);if(P.z<S.w)discard;float m=max(e.x,e.y),w=fwidth(m);vec3 a=E[${k < 0 ? 6 : 7}];a=mix(vec3(dot(a,vec3(.2,.7,.1))),a,.55);
   float sc=h.x/(S.x*.8);vec3 c=show(texture(${k < 0 ? 'sL' : 'sR'},clamp(vec2(${k < 0 ? '1.-(1.-q.x)*sc' : 'q.x*sc'},q.y),0.,1.),-.6).rgb*.86);float inner=smoothstep(.02,.06+w,m),edge=smoothstep(.055+w,.015,abs(m-.21));
   vec3 f=(vec3(.0045,.0048,.0055)+a*.018*exp(-m*3.))*inner+(vec3(.0100,.0108,.0125)+a*.028)*edge;o=vec4(mix(c,f,smoothstep(-w,w,m)),side);}`, { side: THREE.DoubleSide, transparent: true, depthWrite: false })));
/* 座席は写真の素材を列ごとに並べ、前の席ほど焦点を外す。観客は頭の影 */
let normalSeats, moveSeats;
const ROWS = 15, PITCH = 1.12, RISE = .38, EYE = .40, AISLE = 3.55;
{
  const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1)), a = []; for (let r = ROWS; r >= 1; r--) a.push(r); g.setAttribute('row', new THREE.InstancedBufferAttribute(new Float32Array(a), 1)); g.instanceCount = ROWS;
  normalSeats = add(new THREE.Mesh(g, hallM(`in float row;out vec3 P;out vec2 t;flat out float R0;uniform vec4 S,room;uniform float fx,T,rise;void main(){R0=row;float w=30.,h=1.5;vec3 p=vec3((uv.x-.5)*w,-1.2-${EYE}-rise*row-.12+uv.y*h,-${PITCH}*row-.15);t=vec2(p.x/.66+mod(row,2.)*.5+.5,uv.y*h/.86);
    float a=fx*sin(T*2.1+row*.25)*.020;p.y+=p.x*a+fx*.05*sin(T*3.7+row*.35);if(p.z<S.w+2.6)p*=0.;P=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
  `in vec3 P;in vec2 t;flat in float R0;uniform float kind;uniform sampler2D seat;float h1(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}
   void main(){if(abs(P.x)>room.x-.35-1.15*side)discard;float id=floor(t.x);vec2 f=vec2(fract(t.x),t.y);float ax=abs(abs(P.x)-${AISLE});if(ax<.62)discard;if(kind>2.5&&R0<2.5)discard;
    float lod=max(0.,3.6-R0*.9);vec2 u=vec2(f.x,1.-f.y);vec4 s=f.y<1.?textureLod(seat,u,max(lod,log2(max(fwidth(t.y)*512.,1.)))):vec4(0);float al=smoothstep(.25,.75,s.a);
    float up=al*(1.-(u.y>.03?smoothstep(.25,.75,textureLod(seat,u-vec2(0.,.018+.006*lod),lod+1.).a):0.));
    vec3 l=lit(P,vec3(0.,.55,-.83)),lb=lit(P,vec3(0.,.98,-.2));float lum=dot(s.rgb,vec3(.33))/max(s.a,.01);
    vec3 c=l*(pow(lum,1.35)*.95+.008)+lb*up*.36;
    /* 観客 */
    float who=h1(vec2(id,R0*3.1));if(who<.42&&R0>1.5){vec2 h=(vec2(f.x-.5+(who-.2)*.16,t.y-.98-.10*h1(vec2(id*2.,R0))))*vec2(.66,.86);h.y*=.80;float r=length(h)+.004*(texture(noiseT,h*.9+who*7.).r-.5)*2.;float sf=.006+.012*lod;float m=smoothstep(.108+sf,.108-sf,r);float nk=smoothstep(.055+sf,.055-sf,abs(h.x))*step(h.y,0.);m=max(m,nk*step(-.16,h.y));m*=1.-al;
      float rim=smoothstep(.070,.108,r)*smoothstep(-.03,.09,h.y);vec3 hc=l*.007+lb*rim*.11;c=mix(hc,c,al/max(al+m,.001));al=max(al,m);}
    if(al<.5)discard;o=vec4(c,1.);}`, { side: THREE.DoubleSide })));
}
/* 4DXとMX4Dの座席: 4席ひと組の台ごと傾く。列の間隔も広い */
{
  const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1)), a = []; for (let r = 11; r >= 1; r--) for (let b = -3; b <= 3; b++) a.push(b * 3.62 + .40, r); g.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(a), 2)); g.instanceCount = a.length / 2;
  moveSeats = add(new THREE.Mesh(g, hallM(`in vec2 at;out vec3 P;out vec2 t;flat out vec2 id;uniform vec4 S,room;uniform float fx,T,jolt,kind,sway,side,rise;void main(){float bx=kind>2.5?1.34:1.;id=at;float w=3.2*bx,h=kind>2.5?1.34:1.22;vec2 l=vec2((uv.x-.5)*w,uv.y*h);t=vec2(uv.x*4.,l.y/(kind>2.5?1.32:.96));
    float ph=at.y*.10,a=fx*(kind<1.5?.075*sin(T*2.1+ph):.055*sin(T*1.7+ph)+jolt*.012*sin(T*31.))*sway;float lift=fx*sway*(kind<1.5?.06*sin(T*3.7+ph):.03*sin(T*2.9+ph)+jolt*.05);
    l.y-=.1;l=mat2(cos(a),sin(a),-sin(a),cos(a))*l;vec3 p=vec3((at.x-.40)*bx*(kind>2.5?.915:1.)+(kind>2.5?0.:.40)+l.x,-1.2-${EYE}-(kind>2.5?.98:rise*1.26*at.y)+l.y+.06+lift,-(kind>2.5?2.25:1.4*at.y)-.10);if(p.z<S.w+2.4||(kind>2.5&&(abs(at.y-1.)>.5||abs(at.x-.40)>4.))||abs(p.x)>room.x+(kind>2.5?2.:-.1)||abs(at.x)>room.x-(kind>2.5?-1.:1.75+.6*side))p*=0.;P=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
  `in vec3 P;in vec2 t;flat in vec2 id;uniform sampler2D seat4;uniform float kind,jolt;float h1(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}
   void main(){if(abs(P.x)>room.x-.15)discard;float k=floor(t.x),R0=id.y;vec2 f=vec2(fract(t.x),t.y),u=vec2(f.x,1.-f.y);float lod=max(0.,2.4-R0*.9),L=max(lod,log2(max(fwidth(t.y)*768.,1.))-.3);
    vec4 s=f.y<1.?textureLod(seat4,vec2(t.x,u.y),L):vec4(0);float al=smoothstep(.25,.75,s.a);if(t.x<.02||t.x>3.98)al*=step(.4,u.y);
    float up=al*(1.-(u.y>.02?smoothstep(.25,.75,textureLod(seat4,vec2(t.x,u.y-.014-.005*lod),L+.7).a):0.));
    vec3 l=lit(P,vec3(0.,.55,-.83)),lb=lit(P,vec3(0.,.98,-.2));float lum=pow(s.g/max(s.a,.01),2.2);vec3 c=(l*(lum*2.8+.004)+lb*up*.24)*(kind>2.5?vec3(1.75,1.02,.82):vec3(1.))+s.b/max(s.a,.01)*(kind>2.5?vec3(1.,.52,.20)*.16:vec3(.10,.42,.75)*(.25+.5*surge));
    float who=h1(vec2(k+id.x*7.,R0*3.1));if(kind<2.5&&who<.45&&(R0>1.5||abs(P.x)>1.6)){vec2 h=(vec2(f.x-.5+(who-.2)*.12,t.y-1.035))*vec2(.8,.86);float r=length(h*vec2(1.,.82));float sf=.006+.012*lod;float m=smoothstep(.108+sf,.108-sf,r)*(1.-al);float rim=smoothstep(.070,.108,r)*smoothstep(-.03,.09,h.y);c=mix(l*.007+lb*rim*.11,c,al/max(al+m,.001));al=max(al,m);}
    if(al<.5)discard;o=vec4(c,1.);}`, { side: THREE.DoubleSide })));
}
/* 自分のプレミア席: 両脇の仕切り、木の縁、間接照明、サイドテーブル */
let booth;
{ const b = [[-.66, -.80, -.55, .06, .72, 1.25, 0], [.66, -.80, -.55, .06, .72, 1.25, 0], [-.66, -.425, -.55, .085, .03, 1.27, 1], [.66, -.425, -.55, .085, .03, 1.27, 1], [.49, -.66, -.82, .27, .025, .36, 2], [-.52, -.92, -.60, .20, .07, .95, 3], [.52, -.92, -.60, .20, .07, .95, 3]], g = new THREE.InstancedBufferGeometry().copy(new THREE.BoxGeometry(1, 1, 1));
  g.setAttribute('a0', new THREE.InstancedBufferAttribute(new Float32Array(b.flatMap(x => x.slice(0, 3))), 3)); g.setAttribute('a1', new THREE.InstancedBufferAttribute(new Float32Array(b.flatMap(x => x.slice(3))), 4)); g.instanceCount = b.length;
  booth = add(new THREE.Mesh(g, hallM(`in vec3 a0;in vec4 a1;out vec3 P,N,K;flat out float M;void main(){K=position;N=normal;M=a1.w;P=a0+position*a1.xyz;gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}`,
    `in vec3 P,N,K;flat in float M;void main(){vec3 l=lit(P,normalize(N+vec3(0.,.25,-.55)));float g=texture(noiseT,P.zy*vec2(1.7,.9)).r,f=texture(noiseT,P.zy*3.1).r;vec3 c;
     if(M<.5){float s=smoothstep(.012,.004,abs(fract(P.z*3.2)-.5)/3.2);c=l*vec3(.17,.13,.125)*(.75+.5*f)*(1.-.5*s)+vec3(1.,.56,.24)*(.036*exp(-(-.44-P.y)*9.)+.003);}
     else if(M<1.5||M<2.5&&M>1.5){float w=.55+.7*texture(noiseT,vec2(P.x*2.6+P.y*2.,P.z*.10)).r;c=l*vec3(.42,.25,.13)*w+vec3(.014,.007,.003)*w+(M<1.5?vec3(1.,.60,.28)*.07*smoothstep(-.2,-.5,K.y):vec3(0));if(M>1.5)c*=1.-.8*smoothstep(.042,.036,length((P.xz-vec2(.49,-.90))));}
     else c=l*vec3(.15,.11,.105)*(.8+.4*f)+vec3(.010,.005,.002);
     o=vec4(c,1.);}`, { side: THREE.DoubleSide }))); }
/* 通路の階段: 1列に2段。段の縁の灯りが、前へ下っていく傾斜を見せる */
let stairs;
{ const a = []; for (let k = ROWS * 2 + 2; k >= 0; k--) for (const x of [-1, 1]) a.push(x, k * .5);
  const g = new THREE.InstancedBufferGeometry(), v = [], f = (y0, z0, y1, z1, e) => { for (const [x, m] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) v.push(x, m ? y1 : y0, m ? z1 : z0, e, m); }; f(0, 0, 0, 1, 0); f(0, 1, -1, 1, 1);
  const b = new THREE.InterleavedBuffer(new Float32Array(v), 5); g.setAttribute('position', new THREE.InterleavedBufferAttribute(b, 3, 0)); g.setAttribute('fc', new THREE.InterleavedBufferAttribute(b, 2, 3)); g.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(a), 2)); g.instanceCount = a.length / 2;
  stairs = add(new THREE.Mesh(g, hallM(`in vec2 at,fc;out vec3 P;out vec2 e;out float X;uniform vec4 S,room;uniform float rise;void main(){e=fc;X=position.x;vec3 p=vec3(at.x*${AISLE}+position.x*.60,-1.2-${EYE}-rise*at.y-.02+position.y*rise*.5,-${PITCH}*at.y+.30-position.z*${PITCH / 2});if(-${PITCH}*at.y-.4<S.w+1.6||${AISLE}+.6>room.x)p*=0.;P=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    `in vec3 P;in vec2 e;in float X;void main(){float tread=1.-e.x;vec3 l=lit(P,tread>.5?vec3(0.,1.,0.):vec3(0.,.2,-.98));float g=texture(noiseT,P.xz*.35).r;vec3 c=l*(tread>.5?.050:.018)*(.7+.6*g);float n=tread*smoothstep(.86,.93,e.y)*smoothstep(1.02,.99,e.y);float w=.35+.65*smoothstep(1.,.2,abs(X));c+=vec3(1.,.62,.30)*(n*.42*w+tread*.010*exp(-(1.-e.y)*3.));o=vec4(c,1.);}`, { side: THREE.DoubleSide }))); }
/* 客席の上を通る映写の光 */
/* スピーカーの位置。箱は描かず、鳴っている所から客席へ、水面のような波が広がる */
const LAY = { wall: [], atmos: [], imax: [], imax6: [] };
for (const x of [-1, 1]) { for (let i = 0; i < 5; i++) { LAY.wall.push([x, .62, .12 + i * .2]); } LAY.imax6.push([x, .66, .35], [x, .66, .9]); LAY.imax.push([x, .66, .35], [x, .66, .9], [x * .42, 1, .3], [x * .42, 1, .7]); }
/* Dolby Atmosの映画館は最大64系統。正面5・左右24・天井26・後ろ8と低音1。1台ずつ別々に鳴らし、音がその間を渡っていく */
for (const x of [-1, 1]) { for (let i = 0; i < 12; i++) LAY.atmos.push([x, .62, -.12 + i * .095]); for (let i = 0; i < 13; i++) LAY.atmos.push([x * .42, 1, -.16 + i * .09]); for (let i = 0; i < 4; i++) LAY.atmos.push([x * (.2 + i * .2), .62, -.22]); }
for (const x of [-.8, -.4, 0, .4, .8, .1]) LAY.atmos.push([x, 0, .99]);
const halo = LAY.atmos.map(() => new V3());
const waves = halo.map((h, i) => {
  const u = { e: val(0), t: val(0), to: val(new V2(0, -1)), z: val(3.2) };
  const m = add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: u, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    vertexShader: 'out vec2 q;uniform float z;void main(){q=position.xy;vec4 v=modelViewMatrix*vec4(0,0,0,1);v.xy+=q*z;v.z+=.3;gl_Position=projectionMatrix*v;}',
    fragmentShader: `precision highp float;in vec2 q;out vec4 o;uniform float e,t;uniform vec2 to;void main(){float r=length(q);if(r>1.||r<.03)discard;vec2 n=q/r;float g=atan(n.x*to.y-n.y*to.x,dot(n,to));
     /* 波面: 前の縁が明るく、後ろへなだらかに消える。広がるほど間隔が開いて薄れる */
     float x=fract(t*.62-pow(r,.75)*3.9+.03*sin(g*3.+t*1.7)*r);
     float crest=smoothstep(0.,.13,x)*exp(-x*6.5)*2.5;
     float fan=exp(-g*g*1.9),fade=smoothstep(.04,.26,r)*pow(1.-r,1.6);
     vec3 c=mix(vec3(.16,.42,.80),vec3(.62,.90,1.),crest);o=vec4(c*crest*fan*fade*e*.62,1.);}` })));
  m.position.copy(h); m.renderOrder = 9; m.u = u; m.u.seed = i * .37; return m; });
/* 4DXの水しぶきと煙 */
const PN = 260, pa = new Float32Array(PN * 3); for (let i = 0; i < PN * 3; i++) pa[i] = rnd(i + 5);
const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pa, 3));
const pts = add(new THREE.Points(pg, hallM(`uniform float T,fx;uniform vec4 S,room;uniform vec2 px;uniform float kind;out float k,a;out vec3 P;void main(){vec3 s=position;k=gl_VertexID<44?1.:0.;vec3 p;float sz;
  if(k>.5){float t=fract(s.x+T*.045);p=vec3((s.y-.5)*room.x*2.,-5.+s.z*1.2+t*2.4,S.w+2.+s.z*5.+t*3.);sz=3.+t*2.6;a=smoothstep(0.,.3,t)*smoothstep(1.,.5,t)*.20;}
  else{float c=smoothstep(.55,.80,sin(T*1.05-1.2)),t=fract(s.x+T*(.9+s.y*.5));vec2 d=vec2(s.y-.5,fract(s.z*7.3)-.5);
    if(kind<1.5){/* 4DX: 前の席の吹き出し口から顔へ */float seat=floor(s.z*3.)-1.;p=vec3(seat*.8+d.x*.9*t,-1.02+t*1.15-t*t*.35+d.y*.55*t,-1.32+t*1.25);}
    else{/* MX4D: 自分の左右のひじ掛けから */float sd=s.z<.5?-1.:1.;p=vec3(sd*(.42-.34*t)+d.x*.30*t,-.62+t*.95-t*t*.35+d.y*.30*t,-.72-.10*t+d.y*.2*t);}
    sz=(.003+.010*fract(s.z*17.)*fract(s.y*13.))*(kind<1.5?1.:.55);a=c*smoothstep(0.,.06,t)*smoothstep(1.,.55,t);}
  P=p;vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=min(sz*px.y*projectionMatrix[1][1]/max(-v.z,.2)*.5,k>.5?420.:26.);a*=fx;}`,
  `in float k,a;in vec3 P;void main(){vec2 c=gl_PointCoord*2.-1.;float r=dot(c,c);if(r>1.)discard;vec3 l=lit(P,vec3(0,0,-1));if(k>.5){float n=texture(noiseT,gl_PointCoord*.05+P.xz*.01+T*.002).r;o=vec4(l*.55,a*(1.-r)*(1.-r)*(.4+n));}else o=vec4((l*2.2+.01)*(.4+smoothstep(.3,.9,r)+3.*exp(-dot(c-vec2(-.3,-.35),c-vec2(-.3,-.35))*14.)),a*smoothstep(1.,.6,r)*.75);}`, { transparent: true, depthWrite: false })));

/* 応援上映のペンライト */
{
  const n = 46, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const w = 1 + Math.floor(rnd(i + 31) * 10); a.set([(rnd(i * 3 + 2) - .5) * 15, w, rnd(i + 77)], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
  add(new THREE.Points(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: hu, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float T,pens,rise;uniform vec2 px;uniform vec4 S,room;flat out float id,an;void main(){id=position.z;float w=position.y;an=sin(T*4.2+floor(id*3.)*.5)*.55;vec3 p=vec3(position.x+an*.16,-1.2-${EYE}-rise*w+1.02+.05*sin(T*8.4+id*9.),-${PITCH}*w-.2);if(p.z<S.w+2.8||abs(p.x)>room.x-.5)p.y=-99.;vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=.62*px.y*projectionMatrix[1][1]/max(-v.z,.2)*.5;}`,
    fragmentShader: `precision highp float;flat in float id,an;out vec4 o;uniform float pens;void main(){vec2 c=(gl_PointCoord-.5)*vec2(1.,-1.);float s=sin(-an),k=cos(-an);c=mat2(k,-s,s,k)*c;c.y-=clamp(c.y,-.26,.26);float d=length(c);vec3 h=id<.25?vec3(.15,.55,1.):id<.5?vec3(1.,.18,.42):id<.72?vec3(1.,.75,.15):id<.88?vec3(.25,1.,.45):vec3(.75,.35,1.);o=vec4((h*(exp(-d*d*900.)*1.5+exp(-d*26.)*.22)+vec3(1.)*exp(-d*d*3800.)*.9)*pens*smoothstep(.5,.3,length(gl_PointCoord-.5)),1.);}` }))).onBeforeRender = () => {};
  scene.children.at(-1).userData.pens = 1;
}

/* ---------- 仕上げ: 光のにじみ・フィルムの階調と粒子 ---------- */
const hall = rt(4, 4, { depthBuffer: true, samples: (devicePixelRatio || 1) > 2 ? 2 : 4 }), b1 = rt(4, 4), b2 = rt(4, 4), b3 = rt(4, 4), b4 = rt(4, 4), du = { t: val(null), d: val(new V2()) };
const blurM = mat(`uniform sampler2D t;uniform vec2 d;void main(){vec3 c=texture(t,q).rgb*.1964;float w[4]=float[4](.2969,.0945,.0104,.0002);float x[4]=float[4](1.411,3.294,5.176,7.06);for(int i=0;i<4;i++)c+=(texture(t,q+d*x[i]).rgb+texture(t,q-d*x[i]).rgb)*w[i];o=vec4(min(c,vec3(6.)),1.);}`, du);
const eu = { t: val(hall.texture), a: val(b2.texture), b: val(b4.texture), T: val(0), px: hu.px, dip: val(0) };
const endM = mat(`uniform sampler2D t,a,b;uniform float T,dip;uniform vec2 px;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
 void main(){vec3 c=texture(t,q).rgb;vec3 A=texture(a,q).rgb,B=texture(b,q).rgb;c=c*.92+A*.07+B*vec3(.075,.085,.10);c*=1.9*(1.-dip)*(1.-dip);
 c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);c=pow(clamp(c,0.,1.),vec3(1./2.2));vec2 v=q-.5;c*=1.-dot(v,v)*.45;
 float l=dot(c,vec3(.33));float g=(h(q*px+fract(T)*61.)+h(q*px*.5+fract(T*1.3)*37.)-1.);c+=g*.020*(1.-l)*(.25+smoothstep(0.,.25,l));o=vec4(c+(h(q*px+3.)-.5)/255.,1.);}`, eu);

/* ---------- 音: 本物のザトウクジラの歌(米国立公園局がグレイシャー湾で録音、パブリックドメイン)と、海の響き・泡 ---------- */
let wavs = null;
function audio() {
  wavs = Object.fromEntries(['whale0', 'whale1', 'whale2', 'whale3', 'bubble0', 'bubble1', 'over0', 'over1', 'pass0', 'pass1', 'pass2', 'bridge', 'gates'].map(f => [f, fetch('/assets/theater/' + f + '.mp3').then(r => (r.ok ? r.arrayBuffer() : null)).catch(() => null)]));
  const c = new (window.AudioContext || window.webkitAudioContext)(), sr = c.sampleRate, out = c.createGain(), comp = c.createDynamicsCompressor(), rev = c.createConvolver(), wet = c.createGain(), sea = c.createGain(), drive = c.createGain(), ir = c.createBuffer(2, sr * 5, sr);
  /* 海の中らしい、長く暗い残響 */
  for (let k = 0; k < 2; k++) { const x = ir.getChannelData(k); let y = 0; for (let i = 0; i < x.length; i++) { const t = i / sr; y += ((Math.random() * 2 - 1) - y) * (.30 * Math.exp(-t * 1.3) + .03); x[i] = y * Math.exp(-t * 1.05) * Math.min(1, t * 12); } }
  comp.threshold.value = -8; comp.ratio.value = 2; rev.buffer = ir; wet.gain.value = .5; out.gain.value = .8; const bass = c.createBiquadFilter(); bass.type = 'lowshelf'; bass.frequency.value = 220; const lim = c.createDynamicsCompressor(), end = c.createGain(); lim.threshold.value = -5; lim.knee.value = 4; lim.ratio.value = 20; lim.attack.value = .002; lim.release.value = .12; end.gain.value = .85; out.connect(bass).connect(comp).connect(lim).connect(end).connect(c.destination); rev.connect(wet).connect(sea);
  sea.connect(out); drive.connect(out); sea.gain.value = inRide() ? 0 : 1; drive.gain.value = 1 - sea.gain.value;
  const pan = () => { const p = c.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 6; p.rolloffFactor = .45; p.connect(sea); return p; };
  A = { c, out, bass, rev, on: true, b: {}, whale: { p: pan() }, bub: { p: pan() }, nextBub: T + 1.5, n: 0, sea, drive, live: new Set(), ev: motor(c, drive) };
  for (const [k, p] of Object.entries(wavs)) p.then(x => x && new Promise((ok, ng) => c.decodeAudioData(x.slice(0), ok, ng))).then(x => { if (!x) return; A.b[k] = x; if (k === 'whale0' && !inRide()) sing(); }).catch(() => {});
}
const place = (v, x, y, z) => { if (v.p.positionX) { v.p.positionX.value = x; v.p.positionY.value = y; v.p.positionZ.value = z; } else v.p.setPosition(x, y, z); };
/* 自分の車: モーターのうなりと、濡れた路面を転がるタイヤの音。速さに合わせて高さが変わる */
function motor(c, to) {
  const lp = c.createBiquadFilter(), g = c.createGain(), hum = [[1, 'sawtooth', .20], [1.006, 'sawtooth', .16], [1.5, 'triangle', .30], [2, 'triangle', .26], [3.01, 'sine', .14], [8.02, 'sine', .035], [12.05, 'sine', .016]].map(([k, type, a]) => { const o = c.createOscillator(), v = c.createGain(); o.type = type; o.frequency.value = 118 * k; v.gain.value = a; o.connect(v).connect(k > 5 ? g : lp); o.start(); return [o, k]; });
  lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 3; g.gain.value = .10; lp.connect(g).connect(to);
  const b = c.createBuffer(2, c.sampleRate * 3, c.sampleRate); for (let k = 0; k < 2; k++) { const x = b.getChannelData(k); for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1; }
  const n = c.createBufferSource(), hp = c.createBiquadFilter(), l2 = c.createBiquadFilter(), tire = c.createGain(); n.buffer = b; n.loop = true; hp.type = 'highpass'; hp.frequency.value = 900; l2.type = 'lowpass'; l2.frequency.value = 4200; tire.gain.value = .022; n.connect(hp).connect(l2).connect(tire).connect(to); n.start();
  return { hum, lp, g, tire };
}
function drift(p, v, s) { p.setTargetAtTime ? p.setTargetAtTime(v, A.c.currentTime, s) : p.value = v; }
function mix() {
  const city = inRide(), live = !!F[cur].live, want = city ? 'city' : live ? 'live' : 'sea';
  if (want !== A.scene) { /* 映像を切り替えたら、前の場面の音は残響ごとすぐに消す */
    A.scene = want; drift(A.sea.gain, want === 'sea' ? 1 : 0, .06); drift(A.drive.gain, city ? 1 : 0, .10);
    A.live.forEach(x => { if (x.scene !== want) try { x.n.stop(A.c.currentTime + .35); } catch (e) { /* もう止まっている */ } });
  }
  if (!city) return; const m = ride.motion(), f = 118 * m.rev, e = A.ev; e.hum.forEach(([o, k]) => drift(o.frequency, f * k, .08)); drift(e.lp.frequency, 520 + 900 * (m.rev - .8), .1); drift(e.g.gain, .075 + .07 * Math.max(0, m.rev - .95), .1); drift(e.tire.gain, .020 + .05 * Math.abs(m.bank), .15);
}
/* 通り過ぎる音: 左は追い抜く車、右は対向車、上は橋。前から横を通って後ろへ動く。天井に音がない方式は横まで */
function passing({ k, side, lead, vol }) {
  if (forced) (window.__theaterLog = window.__theaterLog || []).push({ k, side, at: T + lead }); const x = A && A.on && A.b[k]; if (!x) return; const c = A.c, kind = F[cur].sp, one = kind === 'atmos', roof = one || kind === 'imax', n = c.createBufferSource(), g = c.createGain(), p = c.createPanner(), t = c.currentTime, z = side ? 5.5 : 4, y = side ? 0 : roof ? 3.5 : .8, X = side * 2.2;
  n.buffer = x; g.gain.value = vol; p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 2.4; p.rolloffFactor = .35; n.connect(g).connect(p).connect(A.drive);
  if (p.positionX) { p.positionX.value = X; p.positionY.value = y; p.positionZ.setValueAtTime(-z, t); p.positionZ.linearRampToValueAtTime(-.2, t + lead); p.positionZ.linearRampToValueAtTime(one || st.side > .5 ? z : z * .35, t + lead * 1.7 + .2); } else p.setPosition(X, y, -.4);
  const it = { n, scene: 'city' }; A.live.add(it); n.onended = () => A.live.delete(it); n.start();
}
function clip(k, rate, dry, wetness, to) { const x = A && A.on && A.b[k]; if (!x) return; const n = A.c.createBufferSource(), g = A.c.createGain(), w = A.c.createGain(); n.buffer = x; n.playbackRate.value = rate; g.gain.value = dry; w.gain.value = wetness; n.connect(g).connect(to.p); n.connect(w).connect(A.rev); const it = { n, scene: 'sea' }; A.live.add(it); n.onended = () => A.live.delete(it); n.start(); }
function sing() { if (!still && A && !inRide() && !F[cur].live) clip('whale' + (A.n++ % 4), .74 + Math.random() * .08, .85, .55, A.whale); }
function bubbles() { if (!F[cur].live && !inRide()) clip('bubble' + (Math.random() < .5 ? 0 : 1), .82 + Math.random() * .12, .20, .05, A.bub); }
snd.onclick = () => { if (!A) { audio(); nextCall = T + 9; call = 0; } else A.on = !A.on; A.on ? A.c.resume() : A.c.suspend(); sound(A.on); snd.setAttribute('aria-pressed', String(A.on)); };
document.addEventListener('visibilitychange', () => { if (A && A.on && root.classList.contains('theaterOn')) document.hidden ? A.c.suspend() : A.c.resume(); });

/* ---------- 毎コマ ---------- */
const penPoints = scene.children.find(m => m.userData.pens);
const st = { W: F[cur].W, r: F[cur].r, D: F[cur].D, black: F[cur].black, peak: F[cur].peak, fit: F[cur].fit, curve: 0, side: 0, fx: 0, led: 0, bar: 1, film: 0, pens: 0, soft: 0, tall: F[cur].tall || 0, sway: 1 };
let seatNow = 0, dip = 0, jolt = 0;
let yaw = 0, pitch = 0, vy = 0, vp = 0, held = null, W = 1, H = 1, q = 1;
view.onpointerdown = e => { if (e.target.closest('button')) return; held = [e.clientX, e.clientY]; view.setPointerCapture(e.pointerId); };
view.onpointermove = e => { if (!held) return; vy += (e.clientX - held[0]) * .0034; vp += (e.clientY - held[1]) * .0028; held = [e.clientX, e.clientY]; vy = Math.max(-1.15, Math.min(1.15, vy)); vp = Math.max(-.5, Math.min(.6, vp)); };
view.onpointerup = view.onpointercancel = () => { held = null; };
/* 映像は、画面に映る画素数に合わせた細かさで作る */
let fitKey = '';
function fit() {
  const b = Math.max(1.43, Math.min(2.39, st.r / st.bar)), w = Math.round(Math.min(2800, Math.max(1100, W * 1.45)) * (F[cur].soft ? .5 : 1) / 8) * 8, h = Math.ceil(w / b / 96) * 96, k = w + 'x' + h; if (k === fitKey) return; fitKey = k;
  film.setSize(w, h); [sideL, sideR].forEach(t => t.setSize(Math.round(w * .62), h));
}
let ready = false;
function size() {
  const b = view.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 3) * q; W = Math.max(2, Math.round(b.width * d)); H = Math.max(2, Math.round(b.height * d));
  R.setPixelRatio(1); R.setSize(W, H, false); hall.setSize(W, H); [b1, b2].forEach(t => t.setSize(W >> 2, H >> 2)); [b3, b4].forEach(t => t.setSize(W >> 4, H >> 4)); hu.px.value.set(W, H); cam.aspect = W / H; fit();
}
new ResizeObserver(() => { if (!view.clientWidth) return; const w = W, h = H; size(); if ((w !== W || h !== H) && ready) draw(); }).observe(view); size();
function step(dt) {
  hu.split.value = cmp && cur === 1 ? .5 : 0;
  gaze = -.27 * Math.cos(since * .16);
  T += dt; since += dt; open += dt; const f = F[cur], k = 1 - Math.exp(-dt * 2.4);
  for (const [a, b] of [['W', f.W], ['r', f.r], ['D', f.D], ['black', f.black], ['peak', f.peak], ['fit', f.fit], ['curve', f.curve || 0], ['side', f.side || 0], ['fx', f.fx || 0], ['film', f.film || 0], ['pens', f.pens || 0], ['soft', f.soft || 0], ['tall', f.tall || 0], ['sway', inRide() ? 1 : .22], ['led', f.sp === 'atmos' ? 1 : 0], ['bar', f.curve && blow ? f.r / 2.39 : 1]]) st[a] += (b - st[a]) * k;
  const want = f.seat || 0; if (want !== seatNow) { dip = Math.min(1, dip + dt * 5); if (dip >= 1) { seatNow = want; if (want) hu.seat4.value = [tex.seat4dx, tex.seatmx, tex.seatpr][want - 1]; } } else dip = Math.max(0, dip - dt * 2.2);
  /* MX4Dは短く突き上げる。強い点滅は使わない */
  const beat = (T * .42) % 1; jolt = seatNow === 2 && !calm ? Math.exp(-beat * 9) + (beat > .16 ? .8 * Math.exp(-(beat - .16) * 11) : 0) : 0;
  call += dt; if (T > nextCall) { call = 0; nextCall = T + 12 + Math.random() * 4; sing(); }
  if (A && A.on && T > A.nextBub) { A.nextBub = T + 5.5 + Math.random() * 1.5; bubbles(); }
  yaw += (vy - yaw) * (1 - Math.exp(-dt * 9)); pitch += (vp - pitch) * (1 - Math.exp(-dt * 9)); if (!held) { vy *= Math.exp(-dt * .8); vp *= Math.exp(-dt * .8); }
}
const beat = t => t * .55, whaleX = t => .245 + .008 * Math.sin(t * .16);
/* ScreenXでは、右の壁から左の壁へゆっくり見渡す */
let gaze = -.3; const look = () => gaze;
function draw() {
  const hw = st.W / 2, hh = hw / st.r, fxs = calm ? 0 : st.fx, voice = !still && call < 7.5 ? Math.min(1, call * 1.2, (7.5 - call) * .7) * (.72 + .28 * Math.sin(call * 2.1)) : 0;
  const yc = hh * (.03 + .18 * st.tall) + .10 * st.curve + (hh * .97 - 1.0) * st.side, rw = hw + .06 + (1 - st.side) * 1.05, rise = RISE + .09 * st.tall - .23 * st.side, floor = -1.2 - EYE - rise * (st.D / PITCH) + .2;
  hu.S.value.set(hw, hh, yc, -st.D); hu.room.value.set(rw, Math.max(yc + hh + 1.4, 4.2), floor, -st.D - .25);
  hu.bar.value = st.bar; hu.black.value = st.black; hu.peak.value = st.peak; hu.curve.value = st.curve; hu.side.value = st.side; hu.fx.value = fxs; hu.sway.value = st.sway; hu.rise.value = rise; hu.led.value = st.led; hu.T.value = T; fu.T.value = T; fu.surge.value = voice; fu.live.value = F[cur].live || 0; fu.wide.value = st.side; normalSeats.visible = !seatNow || seatNow === 3; stairs.visible = normalSeats.visible; booth.visible = seatNow === 3; moveSeats.visible = !!seatNow; hu.kind.value = seatNow; hu.jolt.value = jolt;
  /* クジラ: どの方式でも同じ場所に、ほぼ止まって浮かぶ */
  const x = whaleX(T), city = inRide(); if (city) { ride.frame(T, st.side, since); ride.motion().events.splice(0).forEach(passing); }
  { const ph = beat(T); fu.wp.value.set(x, .002 + .008 * Math.sin(T * .33), 1 + .012 * Math.sin(T * .12)); fu.swim.value.set(ph, .006 * Math.sin(ph + 1.1), 0); }
  const half = .5 * 1.43 / Math.max(1.43, Math.min(2.39, st.r / st.bar)), cy = .5 - (.5 - half) * .10;
  if (still) reel();
  fit(); shoot(film, 0, 1, cy - half, cy + half);
  if (st.side > .02) { shoot(sideL, -.8, 0, cy - half, cy + half); shoot(sideR, 1, 1.8, cy - half, cy + half); }
  { const gap = T - glowT; glowU.k.value = gap < 0 || gap > .5 ? 1 : 1 - Math.exp(-gap * 2.6); glowT = T; glowU.old.value = glowA.texture; pass(glowM, glowB); [glowA, glowB] = [glowB, glowA]; hu.glow.value = glowA.texture; }
  /* 音の位置。Atmosは1台ずつ、ほかは同じ側の壁がまとめて鳴る */
  const kind = F[cur].sp, one = kind === 'atmos', a = city ? ride.motion().a : Math.PI - (Math.min(1, Math.max(0, (x + .33 + .8) / 2.6)) - .5) * Math.PI, up = kind === 'wall' || kind === 'imax6' ? 0 : city ? ride.motion().up : one ? .85 : .5, sx = Math.sin(a) * rw, sz = -st.D * .45 + Math.cos(a) * st.D * .42, hy = hu.room.value.y, sy0 = one ? Math.min(hy - .6, yc + hh + .75) : 1.5, sy = sy0 + up * (hy - sy0), lay = LAY[kind], src = new V3(sx, sy, sz); let snap = null, best = 1e9;
  halo.forEach((m, i) => { const p = lay[i], w = waves[i]; w.visible = false; if (!p) return; const top = p[1] === 1; m.set(p[0] * (rw - .12), top ? hy - .15 : p[1] ? Math.min(hy - .6, yc + hh + .75) : yc, -p[2] * st.D); const d = m.distanceToSquared(src); if (d < best) { best = d; snap = m; }
    const loud = F[cur].loud || 0, imax = kind.startsWith('imax'), mo = city ? ride.motion() : null, side = mo && (top ? mo.over : Math.max(p[0] < 0 ? mo.left : mo.right, one || kind === 'imax' ? 0 : .6 * mo.over)), lvl = one ? (p[1] ? 1.7 * Math.exp(-d / 2.4) : 0) * (mo ? side : 1) : mo ? (imax || !top ? .95 * side : 0) : imax ? .25 + .75 * Math.exp(-d / 60) : .9 * Math.max(0, .5 + .5 * p[0] * Math.sin(a)) ** 2;
    w.position.copy(m); w.u.t.value = T; w.u.to.value.set(top ? 0 : -Math.sign(p[0]) * .9, top ? -1 : -.45).normalize(); w.u.z.value = (imax ? 4.6 : one ? 2.3 : 2.9) * (1 + .75 * loud); w.u.e.value += (Math.min(1.5, lvl * (city ? 1 : Math.min(1, voice * 1.6)) * 1.1 * (1 + .7 * loud)) - w.u.e.value) * (city ? .4 : .2); w.visible = w.u.e.value > .02; });
  if (A && A.on) { const imax = kind.startsWith('imax'); A.out.gain.value += ((imax ? 1.35 : one ? 1.2 : 1) * (1 + 1.5 * (F[cur].loud || 0)) - A.out.gain.value) * .05; place(A.bub, -.6, one ? 2 + ((T * .3) % 1) * 4 : .5, -st.D * .8); one || !snap ? place(A.whale, sx, sy, sz) : imax ? place(A.whale, snap.x, snap.y, snap.z) : place(A.whale, Math.sin(a) * rw, 1.6, -3); mix(); A.bass.gain.value = (F[cur].loud || 0) * 10 + (imax ? 4 : 0) + (fxs ? 3 : 0); }
  /* 客席の視点 */
  let th = hw / st.D / st.fit, tv = th / (W / H); const need = hh / st.D / .70; if (tv < need) tv = need; cam.fov = Math.min(118, 2 * Math.atan(tv) * 180 / Math.PI);
  const aim = 0;   // カメラは水平。画面を上寄りに置くのは、傾けずに像をずらして行う(縦の線がすぼまらない)
  cam.position.set(Math.sin(T * .3) * .03, .02 + fxs * st.sway * ((seatNow === 2 ? .025 * Math.sin(T * 2.9) + jolt * .045 : .06 * Math.sin(T * 3.7)) + voice * .012 * Math.sin(T * 34)), 0);
  cam.rotation.set(aim + pitch + fxs * st.sway * .025 * Math.sin(T * 1.8 + 1), yaw + (calm ? 0 : st.side * look()), (inRide() ? fxs * ride.motion().bank * .32 : 0) - (inRide() ? .35 : st.sway) * fxs * (seatNow === 2 ? .045 * Math.sin(T * 1.7) + jolt * .006 * Math.sin(T * 31) : .065 * Math.sin(T * 2.1)), 'YXZ'); cam.updateProjectionMatrix(); cam.projectionMatrix.elements[9] = yc / st.D / tv - .17; pts.visible = fxs > .02; penPoints.visible = st.pens > .02; hu.filmy.value = st.film; hu.pens.value = st.pens;
  /* 見回すと、音の聞こえる向きも一緒に変わる */
  if (A && A.on) { const l = A.c.listener, f = cam.getWorldDirection(new V3()), u = new V3(0, 1, 0); if (l.forwardX) { l.forwardX.value = f.x; l.forwardY.value = f.y; l.forwardZ.value = f.z; l.upX.value = u.x; l.upY.value = u.y; l.upZ.value = u.z; } else if (l.setOrientation) l.setOrientation(f.x, f.y, f.z, u.x, u.y, u.z); }
  { /* 比べている間は、画面の下に「通常」「Dolby Cinema」と出す */
    const x = hu.split.value, on = x > 0 && Math.abs(yaw) < .06 && Math.abs(pitch) < .06, w = hw / st.D / (tv * W / H); if (tags.hidden === on) tags.hidden = !on;
    if (on) { tags.style.top = (50 - 50 * (.17 - (hh + .30) / st.D / tv)) + '%'; tags.style.left = (50 - 50 * w) + '%'; tags.style.width = 100 * w + '%'; tags.firstChild.style.width = x * 100 + '%'; tags.firstChild.style.opacity = x > .16 ? 1 : 0; tags.lastChild.style.opacity = x < .72 ? 1 : 0; } }
  R.setRenderTarget(hall); R.clear(); R.render(scene, cam);
  const blur = (s, d, x, y) => { du.t.value = s.texture; du.d.value.set(x, y); pass(blurM, d); };
  blur(hall, b1, 2 / W, 0); blur(b1, b2, 0, 4 / H); blur(b2, b3, 6 / W, 0); blur(b3, b4, 0, 16 / H); blur(b4, b3, 24 / W, 0); blur(b3, b4, 0, 24 / H);
  eu.T.value = T; eu.dip.value = dip; pass(endM, null);
}
let last = 0, slow = 0, n = 0, seen = true; new IntersectionObserver(e => { seen = e[e.length - 1].isIntersecting; }).observe(view);
function loop(t) {
  if (ended) return; if (!view.isConnected) { giveUp(); return; } requestAnimationFrame(loop); if (!seen || document.hidden) { last = t; return; } const raw = t - last; last = t; if (raw <= 0) return;
  /* 重い端末では映像の細かさを自動で落とす */
  /* 30コマ/秒(省電力モードなど)までは画質を保つ。一瞬の引っかかりは平均に大きく響かせない */
  if (raw < 3000 && since > 1.5) { slow += Math.min(raw, 250); if (++n >= 60 || slow > 5000) { if (slow / n > 36 && q > .72) { q *= .88; size(); } else if (slow / n > 48) { giveUp(true); return; } n = slow = 0; } }
  step(Math.min(raw / 1000, .05)); draw(); ready = true;
}
if (forced) window.__theater = { probe: () => { const top = waves.reduce((m, w) => (w.visible && w.u.e.value > (m ? m.u.e.value : .02) ? w : m), null), P = A && A.whale.p; return { T, whale: whaleX(T) + .33, voice: call < 7.5, wave: top && { x: top.position.x, y: top.position.y, z: top.position.z, e: top.u.e.value }, snd: P && P.positionX && [P.positionX.value, P.positionY.value, P.positionZ.value], city: inRide() ? { ...ride.motion(), cars: ride.near(T) } : null }; }, step, draw, st, film: () => { eu.t.value = eu.a.value = eu.b.value = film.texture; pass(endM, null); eu.t.value = hall.texture; eu.a.value = b2.texture; eu.b.value = b4.texture; }, set: (t, w) => { for (let j = 0; j < 90; j++) step(.04); T = t; since = w || 4; call = 1.6; draw(); } };
if (window.__cinelvaTheaterHold) { step(.01); draw(); } else requestAnimationFrame(loop);
}
})();
