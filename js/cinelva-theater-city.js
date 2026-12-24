/* 上映方式ガイドの劇場に映す「未来都市」の場面。雨上がりの夜、高架の道路を車の低い視点で走り抜ける。選んだときだけ読み込む。
 * 単位はm。道路の進行方向は奥(-z)。物は L ごとに繰り返す。 */
window.CinelvaTheaterCity = async ({ THREE, R, load, mat, val, noise, pass }) => {
const HF = THREE.HalfFloatType, L = 720, V = 31, LEFT = -6.4, RIGHT = 13.6, MID = 3.7;
const walls = await Promise.all(['city-a.webp', 'city-b.webp', 'city-c.webp', 'city-d.webp'].map(load)); walls.forEach(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; });
let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, pick = a => a[Math.floor(rnd() * a.length)];
const u = { T: val(0), S: val(0), C: val(new THREE.Vector2()), mir: val(1), cx: val(0), noiseT: val(noise) };
/* 共通: 道のうねりに沿わせる、映り込み用に上下を返す、遠くを霞ませる */
const VTX = `precision highp float;uniform float S,mir,T,cx;uniform vec2 C;out vec3 P;out float D;
 vec4 put(vec3 p){D=p.z;P=p;p.x+=C.x*p.z*p.z;p.y+=C.y*p.z*p.z;p.y*=mir;return projectionMatrix*viewMatrix*vec4(p.xy,-p.z,1.);}`;
const AIR = `precision highp float;in vec3 P;in float D;out vec4 o;uniform float T,S,mir,cx;uniform vec2 C;uniform sampler2D noiseT;
 float n2(vec2 p){return texture(noiseT,p/256.).r;}float sm(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return n2(i+f+.5);}
 vec3 haze(float a,float h){vec3 c=mix(vec3(.007,.034,.062),vec3(.062,.026,.030),smoothstep(-.35,.75,a+.25*sin(a*5.+1.)));return c*(.40+.95*exp(-max(h,0.)*2.4));}
 vec3 air(vec3 c){float d=max(D,0.);vec3 r=vec3(P.x-cx,P.y,d);float l=length(r);return mix(haze(r.x/l*1.2,r.y/l),c,exp(-l*.0030-l*l*.0000030));}
 void clipM(){if(mir<0.&&P.y<.02)discard;}`;
const sm = (vs, fs, uni, opt = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...u, ...uni }, side: THREE.DoubleSide, vertexShader: VTX + vs, fragmentShader: AIR + fs, ...opt });
const GLOW = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
const scene = new THREE.Scene(), add = (g, m, order = 0) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; scene.add(o); return o; };
const inst = (base, attrs, n) => { const g = new THREE.InstancedBufferGeometry(); g.index = base.index; for (const k in base.attributes) g.setAttribute(k, base.attributes[k]); for (const [k, v] of Object.entries(attrs)) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(v), v.length / n)); g.instanceCount = n; return g; };

/* ---------- 街並み ---------- */
const B = [[], [], [], []], signs = [], beacons = [];   // B[k]: 中心x, 下端y, 手前z / 幅, 高さ, 奥行 / 乱数, 縁の光, 色
const box = (k, x, y, z, w, h, d, edge = 0, hue = rnd()) => B[k].push([x, y, z, w, h, d, rnd(), edge, hue]);
for (const s of [-1, 1]) for (const [row, off, hmin, hmax] of [[0, 11, 16, 96], [1, 46, 60, 190], [2, 96, 110, 300]]) {
  let z = rnd() * 20; const edge = s < 0 ? LEFT : RIGHT;
  while (z < L - 8) {
    const d = Math.min(L - z, (row ? 26 : 17) + rnd() * (row ? 26 : 19)), w = (row ? 26 : 20) + rnd() * 12, h = hmin + (hmax - hmin) * Math.pow(rnd(), 1.5), x = edge + s * (off + rnd() * 5 + w / 2), k = row ? pick([0, 0, 1, 3, 3, 2]) : pick([0, 1, 1, 2, 2, 3]);
    box(k, x, -34, z, w, h + 34, d - (rnd() < .4 ? 3 : .4), row && rnd() < .35 ? 1 : 0);
    if (rnd() < .75) box(pick([2, 3, 0]), x + s * w * .08, h, z + d * .15, w * .66, h * (.18 + .35 * rnd()), d * .62, rnd() < .4 ? 1 : 0);
    if (!row) { /* 手前の棟には張り出しと設備を付けて、面をのっぺりさせない */
      box(2, x - s * (w / 2 + .9), 3 + rnd() * h * .4, z + d * rnd() * .6, 2.2, 7 + rnd() * h * .45, 2.4 + rnd() * 3.5, rnd() < .5 ? 1 : 0);
      for (let i = 0; i < 3; i++) box(2, x - s * (w / 2 + .5), 4 + rnd() * h * .7, z + d * rnd() * .8, 1.6, .7 + rnd() * 2.2, 2 + rnd() * 6);
      if (rnd() < .26) signs.push([x - s * (w / 2 + 1.7), 7 + rnd() * h * .35, z + d * rnd() * .8, 2.6, 5 + rnd() * 13, .35, rnd(), 0, rnd()]);
      if (rnd() < .28) signs.push([x - s * (w / 2 + .12), 10 + rnd() * h * .35, z + 2, .2, 5 + rnd() * 9, Math.min(d - 5, 8 + rnd() * 12), rnd(), 1, rnd()]);
    }
    if (h > 120 || rnd() < .2) beacons.push(x, h * 1.02 + 2, z + d / 2, rnd(), 2);
    z += d + (rnd() < .4 ? 7 + rnd() * 16 : .5);
  }
}
/* 道をまたぐ連絡橋 */
for (const [z, y, h] of [[96, 17, 5], [232, 30, 7], [388, 15, 4.5], [520, 24, 6], [640, 40, 9]]) { box(2, 4, y, z, 62, h, 7 + rnd() * 6, 2, rnd()); box(0, 4, y + h, z + 1, 60, 3.4, 5, 0); }
const cube = new THREE.BoxGeometry(1, 1, 1); cube.translate(0, .5, -.5);
const BV = `in vec3 a0,a1,a2;out vec2 q;out vec3 N,K;flat out vec3 R3;flat out vec3 Z;void main(){vec3 p=position*a1;float z0=mod(a0.z-S,${L}.)-52.;P=vec3(0);N=normal;R3=a2;Z=a1;K=position;
 q=abs(N.x)>.5?vec2(-p.z,p.y):vec2(p.x,p.y);if(abs(N.y)>.5)q=vec2(p.x,-p.z);gl_Position=put(vec3(a0.x+p.x,a0.y+p.y,z0-p.z));}`;
const BF = `in vec2 q;in vec3 N,K;flat in vec3 R3,Z;uniform sampler2D wall;
 vec3 hue(float h){return h<.45?vec3(.10,.75,.85):h<.78?vec3(1.,.50,.16):vec3(1.,.16,.30);}
 void main(){clipM();vec2 t=(q+floor(R3.x*vec2(37.,53.))*4.)/32.;vec3 c=pow(texture(wall,vec2(t.x,-t.y),-.8).rgb,vec3(2.2))*1.5;
  float fl=floor((q.y+R3.x*90.)/4.),l=dot(c,vec3(.3,.5,.2)),em=smoothstep(.07,.24,l);
  /* 階ごとの明るさの差。壁には道路と看板の光が下から回る */
  float v=.45+1.1*sm(vec2(fl*.9+R3.x*70.,floor(q.x/6.4)*.8+R3.x*30.));
  float low=exp(-max(P.y,0.)*.055);vec3 amb=vec3(.70,.95,1.2)*.16+vec3(1.9,1.10,.55)*low*.55+hue(fract(R3.z*7.))*.45*exp(-abs(P.y-14.)*.07)*sm(vec2(P.z*.03+S*.03,R3.x*9.));
  float sh=abs(N.x)>.5?1.:.55;c=mix(c*amb*sh,c*v*1.55,em);
  if(abs(N.y)>.5)c=vec3(.004,.005,.006)+(N.y<0.?vec3(.05,.035,.022)*step(P.y,60.):vec3(0));
  if(R3.y>.5&&R3.y<1.5&&abs(N.y)<.5){float e=min(K.z+1.,-K.z)*Z.z;if(abs(N.x)<.5)e=(.5-abs(K.x))*Z.x;float w=max(.09,fwidth(e)*.8);c+=hue(R3.z)*1.5*smoothstep(w,w*.4,abs(e-.25))*min(1.,.18/w);}
  if(R3.y>1.5&&N.y<-.5){float e=abs(abs(K.z+.5)*Z.z-Z.z*.32);c+=vec3(1.,.74,.46)*2.6*smoothstep(.16,.05,e)*smoothstep(.12,.2,abs(fract(q.x/3.)-.5));}
  if(R3.y>1.5&&abs(N.z)>.5){float e=abs(q.y-.35);c+=hue(R3.z)*1.6*smoothstep(.10,.04,e);}
  o=vec4(air(c),1./max(D,1.));}`;
B.forEach((a, k) => { const n = a.length; add(inst(cube, { a0: a.flatMap(b => b.slice(0, 3)), a1: a.flatMap(b => b.slice(3, 6)), a2: a.flatMap(b => b.slice(6)) }, n), sm(BV, BF, { wall: val(walls[k]) })); });
/* 光る看板: 文字のない、流れる色と模様 */
add(inst(cube, { a0: signs.flatMap(b => b.slice(0, 3)), a1: signs.flatMap(b => b.slice(3, 6)), a2: signs.flatMap(b => b.slice(6)) }, signs.length), sm(BV, `in vec2 q;in vec3 N,K;flat in vec3 R3,Z;
 void main(){clipM();float w=abs(N.x)>.5?Z.z:Z.x;vec2 f=vec2(q.x/w+(abs(N.x)>.5?0.:.5),q.y/Z.y);vec2 e=min(f,1.-f)*vec2(w,Z.y);vec3 c=vec3(.012);
  if(abs(N.y)<.5&&w>1.){vec3 A=R3.z<.4?vec3(.06,.62,.80):R3.z<.7?vec3(1.,.36,.10):vec3(.95,.10,.32),Bc=R3.z<.4?vec3(.55,.95,1.):R3.z<.7?vec3(1.,.82,.45):vec3(1.,.55,.35);
   vec2 g=q*.55+R3.x*40.;float t=T*.25+R3.x*20.,n=sm(g*vec2(.8,1.1)+vec2(sm(g*1.3+t)*2.2,-t)),ln=smoothstep(.40,.50,sin(n*22.+t*2.)*.5+.5);
   float vg=pow(.5+.5*sin(f.y*5.+t*1.6),2.);vec3 s=mix(A*.05,A*.85,vg*n*1.5);s+=Bc*.55*exp(-pow((n-.55)*16.,2.))*vg;s*=.70+.30*step(.35,fract(q.y*5.))*step(.2,fract(q.x*5.));c=s*.95*smoothstep(.10,.18,min(e.x,e.y));c+=Bc*.8*smoothstep(.09,.04,abs(min(e.x,e.y)-.06));}
  o=vec4(air(c),1./max(D,1.));}`, {}));
/* 光のトンネル: 光の線は進む向きに途切れず続く。横切る枠は光らせない(くぐるたびに明滅しないように) */
{ const g = [], mid = (LEFT + RIGHT) / 2; for (let i = 0; i < 13; i++) { const z = 286 + i * 6.5, seg = 6.52; for (const x of [LEFT - .2, RIGHT + .2]) g.push([x, 6.3, z, .16, .22, seg, 1], [x, 3.4, z, .10, .10, seg, .55]); g.push([mid - 3.2, 7.15, z, .30, .08, seg, 1], [mid + 3.2, 7.15, z, .30, .08, seg, 1]); if (i % 2 === 0) g.push([LEFT - .5, 0, z, .4, 7.5, .5, 0], [RIGHT + .5, 0, z, .4, 7.5, .5, 0], [mid, 7.3, z, RIGHT - LEFT + 1.4, .4, .5, 0]); }
  add(inst(cube, { a0: g.flatMap(b => b.slice(0, 3)), a1: g.flatMap(b => b.slice(3, 6)), a2: g.flatMap(b => [0, b[6], 0]) }, g.length), sm(BV, `in vec2 q;in vec3 N,K;flat in vec3 R3,Z;void main(){clipM();vec3 c=R3.y>.01?vec3(.55,.84,1.)*1.7*R3.y:vec3(.030,.040,.048);o=vec4(air(c),.35/max(D,1.));}`, {})); }

/* ---------- 道路 ---------- */
const NS = 150, dist = i => -4 + 760 * Math.pow(i / NS, 2.6);
function ribbon(prof) { const p = [], uv = [], ix = [], M = prof.length; let w = 0; const ws = prof.map((a, i) => (i ? w += Math.hypot(a[0] - prof[i - 1][0], a[1] - prof[i - 1][1]) : 0)); for (let i = 0; i <= NS; i++) prof.forEach((a, j) => { p.push(a[0], a[1], dist(i)); uv.push(ws[j], j); }); for (let i = 0; i < NS; i++) for (let j = 0; j < M - 1; j++) { const a = i * M + j; ix.push(a, a + 1, a + M, a + 1, a + M + 1, a + M); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return g; }
const RV = 'out vec2 q;void main(){q=uv;gl_Position=put(position);}';
const LAMPS = `float lamp(vec3 p,float side){float z=mod(p.z+S,36.)-18.;vec3 r=vec3(p.x-side,p.y-8.6,z);float d=dot(r,r);return 74./(d+22.)*max(.15,-r.y/sqrt(d+.01));}`;
const refl = val(null), res = val(new THREE.Vector2());
const road = add(ribbon(Array.from({ length: 13 }, (_, i) => [LEFT + (RIGHT - LEFT) * i / 12, 0])), sm(RV, `in vec2 q;uniform sampler2D refl;uniform vec2 res;${LAMPS}
 void main(){float s=P.z+S;vec2 w=vec2(P.x,s);float fz=fwidth(s),far=smoothstep(2.,.2,fz);
  float g=mix(.5,sm(w*vec2(26.,17.)),smoothstep(.10,.02,fz))*.6+mix(.5,sm(w*vec2(5.,2.2)),far)*.4;
  float wet=smoothstep(.36,.62,sm(w*vec2(.42,.13))*.62+sm(w*vec2(1.5,.55)+9.)*.38+.06*sin(P.x*1.75+.8));   /* わだちに溜まった水 */
  vec3 al=vec3(.034,.036,.040)*(.55+.9*g);
  /* 白線。少しかすれている */
  float ln=0.;float fx=max(fwidth(P.x),.01);float dash=smoothstep(0.,.3+fz,min(mod(s,18.),7.-mod(s,18.)));
  ln+=smoothstep(.075+fx,.075-fx,abs(P.x+1.55))*dash+smoothstep(.075+fx,.075-fx,abs(P.x-8.7))*dash;ln+=smoothstep(.09+fx,.09-fx,abs(P.x-(${LEFT}+.75)))+smoothstep(.09+fx,.09-fx,abs(P.x-(${RIGHT}-.75)));ln+=smoothstep(.09+fx,.09-fx,abs(abs(P.x-${MID})-.95));
  al=mix(al,vec3(.44,.43,.40),clamp(ln,0.,1.)*(.55+.45*g)*.85);
  float jt=smoothstep(.10+fz,.05,abs(mod(s,30.)-15.));al*=1.-.6*jt*far;
  vec3 li=vec3(1.,.70,.42)*(lamp(P,${LEFT}+1.6)+lamp(P,${RIGHT}-1.6))*.62+vec3(.05,.07,.09);
  li+=vec3(.75,.88,1.)*2.0*exp(-pow((P.x-cx)/(1.2+P.z*.13),2.))*smoothstep(1.,7.,P.z)*exp(-P.z*.055);     /* 自分の車の前照灯 */
  vec3 c=al*li*mix(1.,.5,wet);
  /* 濡れた路面: 縦に長くのびる映り込み */
  vec3 e=normalize(vec3(P.x-cx,-1.05,P.z));float fr=.035+.965*pow(1.-abs(e.y),5.);
  vec2 uv=gl_FragCoord.xy/res;float rip=(sm(w*vec2(3.2,1.3)+T*.2)-.5)*.6+(g-.5);uv.x+=rip*mix(.016,.0045,wet);
  float ro=mix(.085,.018,wet)*(.35+.65*smoothstep(0.,30.,P.z)+.4),j=n2(gl_FragCoord.xy+T*37.);vec3 rf=vec3(0);float ws=0.;
  for(int i=0;i<8;i++){float k=(float(i)+j)/8.,a=exp(-k*k*2.2);vec2 v=uv+vec2((n2(gl_FragCoord.xy*1.7+float(i)*7.)-.5)*ro*.10,(k*1.5-.35)*ro);rf+=min(textureLod(refl,v,mix(2.2,.6,wet)).rgb,vec3(5.))*a;ws+=a;}
  rf/=ws;c+=rf*fr*mix(.50,.96,wet)*1.05;
  o=vec4(air(c),1./max(P.z,1.));}`, { refl, res }), 1);
/* 側壁と中央の仕切り: コンクリートと光の線 */
for (const [x, s] of [[LEFT, 1], [RIGHT, -1], [MID, 0]]) { const half = s ? [[x + s * .55, 0], [x + s * .38, .30], [x + s * .12, .95], [x + s * .10, 1.12], [x - s * .25, 1.12], [x - s * .3, -3]] : [[x - .42, 0], [x - .30, .25], [x - .13, .82], [x + .13, .82], [x + .30, .25], [x + .42, 0]];
  add(ribbon(half), sm(RV, `in vec2 q;${LAMPS}void main(){clipM();float s=P.z+S,fz=fwidth(s);float g=mix(.5,sm(vec2(s*2.2,P.y*7.)),smoothstep(1.5,.2,fz))*.6+sm(vec2(s*.35,P.y*2.))*.5;float str=mix(.5,sm(vec2(s*3.1,3.)),smoothstep(1.,.2,fz));
   vec3 c=vec3(.085,.084,.082)*(.5+.8*g)*(1.-.55*str*smoothstep(.2,1.,P.y))*mix(.35,1.,smoothstep(0.,.35,P.y));c*=1.-.7*smoothstep(.06+fz,.03,abs(mod(s,6.)-3.));
   vec3 li=vec3(1.,.70,.42)*(lamp(P,${LEFT}+1.6)+lamp(P,${RIGHT}-1.6))*.40+vec3(.05,.08,.10);float led=smoothstep(.045+fwidth(P.y),.02,abs(P.y-${s ? '.70' : '.56'}));vec3 lc=${s ? 'vec3(1.,.55,.20)' : 'vec3(.35,.80,1.)'};
   c=c*(li+lc*.9*exp(-abs(P.y-.6)*5.))+lc*led*1.9*smoothstep(.02,.06,abs(mod(s,6.)-3.)-.02);o=vec4(air(c),1./max(P.z,1.));}`, {})); }
/* 街灯 */
{ const g = []; for (let i = 0; i < L / 36; i++) for (const s of [-1, 1]) { const x = s < 0 ? LEFT - .1 : RIGHT + .1, z = i * 36 + 18; g.push([x, .9, z, .16, 7.9, .16, 0], [x - s * .95, 8.65, z, 2.1, .10, .22, 0], [x - s * 1.5, 8.55, z, 1.0, .06, .30, 1]); }
  add(inst(cube, { a0: g.flatMap(b => b.slice(0, 3)), a1: g.flatMap(b => b.slice(3, 6)), a2: g.flatMap(b => [0, b[6], 0]) }, g.length), sm(BV, 'in vec2 q;in vec3 N,K;flat in vec3 R3,Z;void main(){clipM();vec3 c=R3.y>.5?vec3(1.,.74,.44)*7.:vec3(.03,.028,.026)*(1.+N.z);o=vec4(air(c),1./max(D,1.));}', {})); }

/* ---------- 車 ---------- */
function hull() { const st = [[0, .78, .22, .58, .66], [.10, .88, .16, .66, .76], [.7, .96, .13, .75, .78], [1.35, .97, .13, .88, .74], [2.0, .97, .13, 1.16, .60], [2.7, .97, .13, 1.21, .56], [3.5, .97, .13, 1.10, .60], [4.1, .96, .16, .95, .72], [4.5, .92, .22, .89, .78], [4.6, .86, .28, .82, .76]], N = 20, p = [], ix = [];
  st.forEach(([z, w, y0, y1, top]) => { const belt = Math.min(y1, .84); for (let j = 0; j < N; j++) { const a = j / N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), sg = v => Math.sign(v) * Math.pow(Math.abs(v), .42); let x = sg(c) * w, y = s > 0 ? .5 + sg(s) * (y1 - .5) : .5 + sg(s) * (.5 - y0); if (y > belt) x *= 1 - (1 - top / w) * Math.min(1, (y - belt) / Math.max(.05, y1 - belt)); p.push(x, y, -z); } });
  for (let i = 0; i < st.length - 1; i++) for (let j = 0; j < N; j++) { const a = i * N + j, b = i * N + (j + 1) % N; ix.push(a, b, a + N, b, b + N, a + N); }
  for (const [o, f] of [[0, 1], [(st.length - 1) * N, -1]]) for (let j = 1; j < N - 1; j++) ix.push(o, f > 0 ? o + j + 1 : o + j, f > 0 ? o + j : o + j + 1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g; }
/* c0: 横位置, 初めの位置, 進む速さ(道路に対して), 乱数 */
const cars = []; for (let i = 0; i < 11; i++) cars.push([i % 3 ? 6.6 : 10.9, i * 66 + rnd() * 24, -25 - (i % 3 ? 0 : 4), rnd()]); for (let i = 0; i < 6; i++) cars.push([-3.95, i * 120 + 24, 16, rnd()]); cars.push([.25, 0, 0, .5]);
const CZ = `float cz(vec4 c){if(c.z==0.)return 25.+5.*sin(T*.31);return mod(c.y+c.z*T-S,${L}.)-14.;}float cxo(vec4 c){return c.z==0.?.35+.5*sin(T*.23+1.):c.x;}`;
add(inst(hull(), { c0: cars.flat() }, cars.length), sm(`in vec4 c0;out vec3 N,Q;flat out vec4 I;out vec3 W;${CZ}void main(){float f=c0.z<0.?-1.:1.;Q=position;N=vec3(normal.x*f,normal.y,normal.z*f);I=c0;vec3 p=position;p.z=-p.z-2.3;gl_Position=put(vec3(cxo(c0)+p.x*f,p.y,cz(c0)+p.z*f));W=P;}`, `in vec3 N,Q,W;flat in vec4 I;
 void main(){clipM();vec3 n=normalize(N),e=normalize(vec3(W.x-cx,W.y-1.05,-W.z));if(dot(n,e)>0.)n=-n;vec3 r=reflect(e,n);float fr=.05+.95*pow(1.-abs(dot(n,e)),4.);bool on=I.z<0.;
  float glass=smoothstep(.80,.84,Q.y)*smoothstep(-1.2,-1.5,Q.z)*smoothstep(-4.35,-4.1,Q.z);
  vec3 paint=I.w<.35?vec3(.10,.11,.12):I.w<.6?vec3(.016,.018,.022):I.w<.8?vec3(.14,.022,.016):vec3(.02,.05,.08);
  /* 車体に流れる街灯と街の光 */
  float up=max(r.y,0.);vec3 env=mix(vec3(.10,.075,.055),vec3(.012,.026,.036),smoothstep(0.,.6,up));float z=mod((W.z+S)+r.z*-5./max(r.y,.12),36.)-18.;env+=vec3(1.,.72,.42)*3.4*exp(-z*z*.10)*smoothstep(.15,.45,up)*.42;env+=vec3(.12,.50,.62)*.5*smoothstep(.35,0.,abs(r.y-.12))*sm(vec2((W.z+S)*.12+r.x*6.,3.));if(r.y<0.)env*=.35;
  vec3 c=mix(paint*(.10+.55*max(n.y,0.)),vec3(.004),glass)+env*mix(fr*.75+.03,fr+.07,glass);c*=smoothstep(.14,.46,Q.y)*.94+.02;
  float ax=abs(Q.x);if(on){/* 前: 細い光の帯と両端の灯 */if(Q.z>-.35){c+=vec3(.80,.92,1.)*(smoothstep(.022,.008,abs(Q.y-.66))*3.5+smoothstep(.16,.05,length(vec2(max(abs(ax-.62)-.10,0.),(Q.y-.57)*2.4)))*16.);}}
  else if(Q.z<-4.36){c+=vec3(1.,.045,.022)*(smoothstep(.034,.014,abs(Q.y-.74))*7.+smoothstep(.07,.03,length(vec2(max(abs(ax-.70)-.10,0.),Q.y-.74)))*5.);c+=vec3(.9,.8,.6)*.10*smoothstep(.17,.13,ax)*smoothstep(.06,.04,abs(Q.y-.56));}
  float a=on?1.8/max(D,1.):.10/max(D,1.);o=vec4(air(c),a);}`, {}));
add(inst(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), { c0: cars.flat() }, cars.length), sm(`in vec4 c0;out vec2 q;${CZ}void main(){q=position.xz;gl_Position=put(vec3(cxo(c0)+position.x*1.45,.012,cz(c0)+position.z*2.95));if(cz(c0)<3.)gl_Position=vec4(0,0,-9,1);}`, 'in vec2 q;void main(){if(mir<0.)discard;vec2 k=max(abs(q)-vec2(.52,.70),0.)/vec2(.48,.30);o=vec4(0.,0.,0.,.93*smoothstep(1.,.0,length(k)));}', {}, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }), 2);
/* 光のにじみ: 前照灯・尾灯・街灯・航空灯 */
const quad = new THREE.PlaneGeometry(2, 2), HF2 = `in vec2 q;in vec3 K;void main(){if(mir<0.&&P.y<0.)discard;float r=length(q);float g=exp(-r*r*26.)*.9+exp(-r*5.2)*.30;g*=smoothstep(1.,.6,r);o=vec4(K*g*exp(-max(D,0.)*.0030),0.);}`;
{ const a = []; cars.forEach(c => { for (const s of c[2] < 0 ? [-1, 1] : [-1, 1]) a.push([...c, s]); });
  add(inst(quad, { c0: a.flatMap(b => b.slice(0, 4)), c1: a.map(b => b[4]) }, a.length), sm(`in vec4 c0;in float c1;out vec2 q;out vec3 K;${CZ}void main(){q=position.xy;float z=cz(c0);bool on=c0.z<0.;K=on?vec3(.80,.90,1.)*2.6:vec3(1.,.06,.03)*.62;float s=on?.9+z*.010:.62;vec4 v=put(vec3(cxo(c0)+c1*.66,on?.58:.74,z+(on?-2.35:-2.35)));if(z<2.)v=vec4(0,0,-9,1);vec4 e=projectionMatrix*vec4(position.xy*s,0.,0.);gl_Position=v+vec4(e.xy,0.,0.);}`, HF2, {}, GLOW), 5); }
{ const a = []; for (let i = 0; i < L / 36; i++) for (const s of [-1, 1]) a.push(s < 0 ? LEFT + 1.4 : RIGHT - 1.4, 8.4, i * 36 + 18, .3, 0); a.push(...beacons);
  for (let i = 0; i < 120; i++) a.push((rnd() < .5 ? -1 : 1) * (18 + rnd() * 70) + 4, 38 + Math.floor(rnd() * 5) * 13 + rnd() * 3, rnd() * L, rnd(), 1);
  add(inst(quad, { a0: a.filter((_, i) => i % 5 < 3), a1: a.filter((_, i) => i % 5 > 2) }, a.length / 5), sm(`in vec3 a0;in vec2 a1;out vec2 q;out vec3 K;void main(){q=position.xy;float k=a1.y,dir=a0.x>4.?-1.:1.,z=mod(a0.z-S+(k==1.?dir*T*(16.+a1.x*14.):0.),${L}.)-10.;K=k<.5?vec3(1.,.70,.40)*1.5:k<1.5?(dir<0.?vec3(.85,.93,1.):vec3(1.,.16,.08))*1.1:vec3(1.,.07,.04)*1.6*pow(.5+.5*sin(T*2.2+a1.x*30.),4.);float s=k<.5?1.9:k<1.5?.75+z*.0035:2.6;vec4 v=put(vec3(a0.x,a0.y,z));if(z<3.)v=vec4(0,0,-9,1);vec4 e=projectionMatrix*vec4(position.xy*s,0.,0.);gl_Position=v+vec4(e.xy,0.,0.);}`, HF2, {}, GLOW), 5); }
/* 空: 街明かりを受けた低い雲 */
const dome = add(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...u, inv: val(new THREE.Matrix4()), rot: val(new THREE.Matrix3()) }, depthTest: false, depthWrite: false, vertexShader: 'out vec3 d;uniform mat4 inv;uniform mat3 rot;void main(){vec4 v=inv*vec4(position.xy,1.,1.);d=rot*(v.xyz/v.w);gl_Position=vec4(position.xy,1.,1.);}',
  fragmentShader: AIR.replace('in vec3 P;in float D;', 'const vec3 P=vec3(0);const float D=1.;in vec3 d;') + 'void main(){vec3 v=normalize(d);v.y*=mir;float h=max(v.y,0.);vec2 p=v.xz/(h+.10)*1.3+vec2(0.,-S*.0006);float n=sm(p)*.5+sm(p*2.1+4.)*.28+sm(p*4.3+9.)*.22;vec3 c=haze(v.x*1.2,v.y)+vec3(.060,.050,.052)*smoothstep(.42,.75,n)*smoothstep(.02,.3,h)*(1.-h*.5);o=vec4(c,0.);}' }), -9);

/* ---------- 撮影と仕上げ ---------- */
const cam = new THREE.PerspectiveCamera(), mk = (w, h, o) => new THREE.WebGLRenderTarget(w, h, { type: HF, depthBuffer: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, ...o }); const bufs = {};
const pu = { t: val(null), noiseT: val(noise), T: val(0), span: val(new THREE.Vector4()), foe: val(new THREE.Vector2()), cut: val(0) };
const post = mat(`uniform sampler2D t,noiseT;uniform float T,cut;uniform vec4 span;uniform vec2 foe;float n2(vec2 p){return texture(noiseT,p/256.).r;}
void main(){vec2 p=vec2(mix(span.x,span.y,q.x),mix(span.w,span.z,q.y));
 /* 1/48秒のシャッターで流れるぶれ。近いものほど長い */
 float a=max(texture(t,q).a,max(textureLod(t,q+vec2(.006,0.),2.).a,textureLod(t,q-vec2(.006,0.),2.).a)*.8);vec2 dir=(p-foe)*min(a*.80,.16);dir=vec2(dir.x/(span.y-span.x),-dir.y/(span.w-span.z));float j=fract(52.9829189*fract(dot(gl_FragCoord.xy+floor(T*24.)*5.588,vec2(.06711056,.00583715))))-.5;vec3 c=vec3(0);for(int i=0;i<20;i++)c+=min(texture(t,q+dir*((float(i)+.5+j)/20.-.5)).rgb,vec3(9.));c/=20.;
 /* レンズ: 光のにじみと、横に伸びる光 */
 vec3 b=vec3(0),st=vec3(0);for(int i=0;i<4;i++){vec2 k=vec2(float(i%2)-.5,float(i/2)-.5);b+=textureLod(t,q+k*.012,3.5).rgb*.35+textureLod(t,q+k*.035,5.).rgb*.35+textureLod(t,q+k*.09,6.4).rgb*.30;}c+=b*.25*.17;
 for(int i=-5;i<=5;i++){float k=float(i);st+=max(textureLod(t,q+vec2(k*.022,0.),3.2).rgb-.55,0.)*exp(-abs(k)*.42);}c+=st*vec3(.16,.42,.75)*.030;
 float l=dot(c,vec3(.25,.65,.10));c=max(mix(vec3(l),c,1.12),0.);c*=mix(vec3(.70,.96,1.20),vec3(1.10,1.0,.90),smoothstep(.02,.40,l));c*=mix(.52,1.26,smoothstep(0.,.20,l));
 if(p.x>=0.&&p.x<=1.)c*=1.-.40*smoothstep(.40,1.,length((p-vec2(.5,.5))*vec2(1.,1.05)));
 o=vec4(max(c,0.)*(1.-cut),1.);}`, pu);
const OVER = [96, 232, 298, 388, 520, 640], wrap = v => ((v % L) + L) % L, st = { bank: 0, a: Math.PI, up: 0, near: 0, left: 0, right: 0, over: 0, rev: 1, events: [] }; let past = null, eul = new THREE.Euler();
return {
  shoot(target, x0, x1, y0, y1) {
    const w = target.width, h = target.height; const key = x0 < 0 || x1 > 1 ? 'side' : 'front'; if (!bufs[key]) bufs[key] = [mk(w, h, { samples: 4 }), mk(w * .7 | 0, h * .7 | 0)]; const [buf, mir] = bufs[key]; if (buf.width !== w || buf.height !== h) { buf.setSize(w, h); mir.setSize(w * .7 | 0, h * .7 | 0); }
    const n = .1, W = 1.16, H = W / 1.43, HY = .56, f = y => (HY - y) * H * n;
    cam.projectionMatrix.makePerspective((x0 - .5) * W * n, (x1 - .5) * W * n, f(y0), f(y1), n, 900); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.updateMatrixWorld(); dome.material.uniforms.inv.value.copy(cam.projectionMatrixInverse); dome.material.uniforms.rot.value.setFromMatrix4(cam.matrixWorld);
    road.visible = false; u.mir.value = -1; R.setRenderTarget(mir); R.clear(); R.render(scene, cam);
    road.visible = true; u.mir.value = 1; refl.value = mir.texture; res.value.set(w, h); R.setRenderTarget(buf); R.clear(); R.render(scene, cam);
    pu.t.value = buf.texture; pu.span.value.set(x0, x1, y0, y1); target.texture.generateMipmaps = true; pass(post, target);
  },
  frame(T, side, since) {
    const bend = .62 * Math.sin(T * .27) + .38 * Math.sin(T * .61 + 1), x = -.35 + .55 * Math.sin(T * .19); u.T.value = pu.T.value = T; u.S.value = T * V; u.C.value.set(.00052 * bend, .00006 * Math.sin(T * .17)); u.cx.value = x;
    const j = .0011, bank = -bend * .085; st.bank = bank * 2.2;
    { const S = T * V; let near = 1e9, ang = 0, chase = 0; for (const c of cars) if (c[2]) { const z = wrap(c[1] + c[2] * T - S) - 14; const q = Math.abs(z) / (c[2] < 0 ? 2.6 : 1); if (q < 23 && q < near) { near = q; ang = Math.atan2(c[0], z); } if (c[2] > 0) chase = Math.max(chase, z > 0 ? Math.exp(-((z / 16) ** 2)) : Math.exp(-((z / 7) ** 2))); }
      const o = Math.min(...OVER.map(z => { const d = wrap(z - S) - 52, len = z === 298 ? 66 : 0; return d > -12 - len && d < 30 ? Math.max(0, d, -d - len) : 99; })); { const side = k => Math.max(0, ...cars.filter(c => c[2] && c[0] * k > 0).map(c => { const z = wrap(c[1] + c[2] * T - S) - 14; return (c[0] > 8 ? .45 : 1) * Math.exp(-((z / (c[2] < 0 ? 26 : 9)) ** 2)); })), f = .45; st.left += (side(-1) - st.left) * f; st.right += (side(1) - st.right) * f; st.over += (Math.exp(-((o / 16) ** 2)) - st.over) * f; }
      st.near += (Math.max(Math.exp(-((near / 17) ** 2)), Math.exp(-((o / 16) ** 2))) - st.near) * .3; st.up += ((o < 99 ? 1 : 0) - st.up) * .12; st.a += (Math.PI - ang - st.a) * .5; st.rev = 1 + .10 * Math.sin(T * .43) + .30 * chase;   // 追い抜くときに加速する
      /* 音の山が、真横(真上)に来る瞬間に合うよう少し前に鳴らし始める */
      const cue = [...cars.filter(c => c[2]).map((c, i) => c[2] < 0 ? [Math.floor((c[1] + c[2] * T - S - (V - c[2]) * .55 - 14) / L), { k: 'pass' + i % 3, side: 1, lead: .55, vol: c[0] > 8 ? .16 : .42 }] : [Math.floor((c[1] + c[2] * T - S - (V - c[2]) * 1.15 - 14) / L), { k: 'over' + i % 2, side: -1, lead: 1.15, vol: .85 }]), ...OVER.map(z => z === 298 ? [Math.floor((286 - 52 - S - V * .3) / L), { k: 'gates', side: 0, lead: 1.2, vol: .42 }] : [Math.floor((z - 52 - S - V * .6) / L), { k: 'bridge', side: 0, lead: .6, vol: .60 }])];
      if (past && Math.abs(T - past.T) < .5) cue.forEach(([n, e], i) => { if (n < past.n[i]) st.events.push(e); }); past = { T, n: cue.map(c => c[0]) }; }
    cam.position.set(x, 1.05 + .012 * Math.sin(T * 9.1) + .006 * Math.sin(T * 23), 0); eul.set(.006 + j * Math.sin(T * 31), -bend * .035 + j * .6 * Math.sin(T * 19), bank * .55 + j * Math.sin(T * 13), 'YXZ'); cam.quaternion.setFromEuler(eul);
    const d = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion.clone().invert()); pu.foe.value.set(.5 + d.x / -d.z / 1.16, .56 - d.y / -d.z / (1.16 / 1.43)); pu.cut.value = 0;
    return .33 + .6 * Math.sin(T * .55);
  },
  motion: () => st,
  near: T => cars.filter(c => c[2]).map(c => ({ x: c[0], z: wrap(c[1] + c[2] * T - T * V) - 14 }))
};
};
