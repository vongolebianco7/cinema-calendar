/* 上映方式ガイドの劇場に映す「飛行」の場面。氷河の谷の空撮写真(米国立公園局、パブリックドメイン)から起こした立体の中を、低空で飛び抜ける。
 * 選んだときだけ読み込む。 */
window.CinelvaTheaterRide = async ({ THREE, R, load, mat, val, noise, pass }) => {
const V3 = THREE.Vector3, FX = .643, FY = .482, NX = 384, NY = 288, HF = THREE.HalfFloatType;
const [land, sky, raw] = await Promise.all([load('ride-land.webp'), load('ride-sky.webp'), (async () => { const i = new Image(); i.src = '/assets/theater/ride-depth.png?v=20261224'; await i.decode(); return i; })()]);
/* 奥行き(手前ほど大きい)を読み取る */
const cv = document.createElement('canvas'); cv.width = NX; cv.height = NY; const big = document.createElement('canvas'); big.width = raw.width; big.height = raw.height;
const g2 = big.getContext('2d', { willReadFrequently: true }); g2.drawImage(raw, 0, 0); const px = g2.getImageData(0, 0, raw.width, raw.height).data, D = new Float32Array(NX * NY), low = new Float32Array(NX * NY);
for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) { const sx = Math.min(raw.width - 1, Math.round(x / (NX - 1) * (raw.width - 1))), sy = Math.min(raw.height - 1, Math.round(y / (NY - 1) * (raw.height - 1))), k = (sy * raw.width + sx) * 4; D[y * NX + x] = Math.max(.02, (px[k] * 256 + px[k + 1]) / 65535 * 1.6); }
/* 手前の山が動いて見える裏側は、奥の高さに下ろした同じ地形で埋める */
const RAD = 9; for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) { let m = 9; for (let j = -RAD; j <= RAD; j += 3) for (let i = -RAD; i <= RAD; i += 3) { const a = Math.min(NX - 1, Math.max(0, x + i)), b = Math.min(NY - 1, Math.max(0, y + j)); m = Math.min(m, D[b * NX + a]); } low[y * NX + x] = m * .97; }
function terrain(d, cut) {
  const p = new Float32Array(NX * NY * 3), uv = new Float32Array(NX * NY * 2), ix = [];
  for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) { const i = y * NX + x, u = x / (NX - 1), v = y / (NY - 1), z = 1 / d[i]; p.set([(u - .5) * 2 * FX * z, (.5 - v) * 2 * FY * z, -z], i * 3); uv.set([u, v], i * 2); }
  for (let y = 0; y < NY - 1; y++) for (let x = 0; x < NX - 1; x++) { const a = y * NX + x, b = a + 1, c = a + NX, e = c + 1, q = [d[a], d[b], d[c], d[e]]; if (cut && Math.max(...q) / Math.min(...q) > 1.28) continue; ix.push(a, c, b, b, c, e); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(ix), 1)); return g;
}
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(), u = { map: val(land), sky: val(sky), T: val(0), noiseT: val(noise) };
const landM = far => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...u, k: val(1) }, side: THREE.DoubleSide,
  vertexShader: 'uniform float k;out vec2 q;out vec3 P;out float z;void main(){q=uv;vec3 p=position;P=p;vec4 v=modelViewMatrix*vec4(p,1.);z=-v.z;gl_Position=projectionMatrix*v;}',
  fragmentShader: `precision highp float;in vec2 q;in vec3 P;in float z;out vec4 o;uniform sampler2D map,noiseT;uniform float T;
  float n2(vec2 p){return texture(noiseT,p/256.).r;}float sm(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return n2(i+f+.5);}
  void main(){vec4 t=texture(map,q,-.6);if(t.a<.5)discard;vec3 c=pow(t.rgb/t.a,vec3(2.2));
   /* 近づいて粗く見える分を、岩と氷の細かな凹凸で補う */
   vec2 g=q*vec2(1024.,768.);float near=smoothstep(2.4,.5,z);float d=(sm(g*1.7)-.5)*.5+(sm(g*4.1)-.5)*.32+(sm(g*9.3)-.5)*.22;c*=1.+d*near*.55;
   /* 流れる雲の影 */
   float sh=smoothstep(.42,.66,sm(P.xz*.9+vec2(T*.10,T*.05))*.65+sm(P.xz*2.3+3.)*.35);c*=mix(1.,.50,sh*smoothstep(9.,2.,z)*.9);
   /* 遠くの空気 */
   c=mix(c,vec3(.34,.45,.62),(1.-exp(-z*.035))*.45);o=vec4(c,1./max(z,.05));}` });
const world = new THREE.Group(); scene.add(world);
const near = terrain(D, true), back = terrain(low, false);
for (const m of [-1, 0, 1]) for (const [g, far] of [[back, 1], [near, 0]]) { const o = new THREE.Mesh(g, landM(far)); o.frustumCulled = false; o.renderOrder = far ? 1 : 2; if (m) { o.scale.x = -1; o.userData.side = m; } world.add(o); }
/* 左右の壁に続く景色: 端で折り返す */
world.children.forEach(o => { const m = o.userData.side; if (!m) return; o.matrixAutoUpdate = false; const s = m * 2 * FX; o.matrix.set(-1, 0, -s, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1); });
const dome = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...u, inv: val(new THREE.Matrix4()), rot: val(new THREE.Matrix3()), flip: val(1) }, depthTest: false, depthWrite: false,
  vertexShader: 'out vec3 d;uniform mat4 inv;uniform mat3 rot;void main(){vec4 v=inv*vec4(position.xy,1.,1.);d=rot*(v.xyz/v.w);gl_Position=vec4(position.xy,1.,1.);}',
  fragmentShader: `precision highp float;in vec3 d;out vec4 o;uniform sampler2D sky;uniform float T,flip;void main(){vec2 p=d.xy/max(-d.z,.02);p.x*=flip;vec2 q=vec2(p.x/${FX}*.5+.5,(.5-p.y/${FY}*.5)/.629);q.x=1.-abs(1.-mod(q.x+T*.0012,2.));vec3 c=texture(sky,vec2(q.x,clamp(q.y,.003,.98)),-.5).rgb;o=vec4(pow(c,vec3(2.2)),0.);}` }));
dome.frustumCulled = false; dome.renderOrder = 0; scene.add(dome);
let buf = null; const size = (w, h) => { if (!buf) buf = new THREE.WebGLRenderTarget(w, h, { type: HF, depthBuffer: true, samples: 2, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); else if (buf.width !== w || buf.height !== h) buf.setSize(w, h); };
const pu = { t: val(null), noiseT: val(noise), T: val(0), span: val(new THREE.Vector4()), foe: val(new THREE.Vector2()), speed: val(1), white: val(0), roll: val(0) };
const post = mat(`uniform sampler2D t,noiseT;uniform float T,speed,white,roll;uniform vec4 span;uniform vec2 foe;const float AR=1.43;
float n2(vec2 p){return texture(noiseT,p/256.).r;}float sm(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return n2(i+f+.5);}
float fbm(vec2 p){const mat2 m=mat2(1.62,1.18,-1.18,1.62);float s=0.,a=.5;for(int i=0;i<6;i++){s+=a*sm(p);p=m*p+vec2(7.3,3.1);a*=.52;}return s;}
float mist(vec2 p){vec2 w=vec2(fbm(p*.7+3.),fbm(p*.7+11.));return fbm(p+w*2.6);}
void main(){vec2 p=vec2(mix(span.x,span.y,q.x),mix(span.w,span.z,q.y));vec2 r=(p-foe)*vec2(AR,1.);float R=length(r);
 /* 速さによるぶれ: 手前ほど、画面の外側ほど大きい */
 vec4 c0=texture(t,q);vec2 dir=(p-foe)*speed*clamp(c0.a*.026,0.,.042);dir=vec2(dir.x/(span.y-span.x),-dir.y/(span.w-span.z));float j=n2(gl_FragCoord.xy+T*91.)-.5;vec3 c=vec3(0);for(int i=0;i<8;i++)c+=texture(t,q+dir*((float(i)+j)/8.-.4)).rgb;c/=8.;
 /* 映画の階調 */
 float l=dot(c,vec3(.2,.7,.1));c=mix(vec3(l),c,1.06);c*=mix(vec3(.80,.94,1.16),vec3(1.10,1.02,.90),smoothstep(.06,.55,l));c=c*mix(.42,1.10,smoothstep(.0,.42,l))*.50;c*=1.+.5*smoothstep(.70,1.,l);
 /* 通り過ぎる雲のちぎれ */
 float a=atan(r.y,r.x);for(int i=0;i<3;i++){float k=float(i),f=fract(T*.16*speed+k/3.),s=mix(5.,.55,f*f);float id=floor(T*.16*speed+k/3.);vec2 v=r*s+vec2(n2(vec2(id*7.+k*31.,3.)+.5),n2(vec2(id*11.+k*17.,9.)+.5))*40.;float w=smoothstep(.50,.98,mist(v*.8))*smoothstep(.0,.35,f)*smoothstep(1.,.72,f)*smoothstep(.22,.62,R);c=mix(c,vec3(.34,.38,.44),w*.30);}
 /* 流れる雪 */
 float sn=0.;for(int i=0;i<3;i++){float k=float(i),N=70.+k*55.;float ai=(a/6.2832+.5)*N,id=floor(ai);float h=n2(vec2(id*3.3+k*40.,5.)+.5),ph=fract(h*7.+T*(.55+.35*h)*speed*(1.+k*.35));float rr=ph*ph*1.5+.03;float len=.010+.075*ph*ph*speed;float w=abs(fract(ai)-.5)*6.2832/N*R;sn+=smoothstep(.0009+.0022*ph,.0,w)*smoothstep(rr-len,rr,R)*smoothstep(rr+.004,rr,R)*step(.35,h)*ph;}
 c+=vec3(.85,.92,1.)*sn*.30;
 /* 場面のつなぎは雲の中 */
 float cl=mist(r*mix(2.4,1.0,white)+T*.9);c=mix(c,vec3(.36,.40,.46)*(.70+.6*cl),smoothstep(0.,1.,white*1.9-cl*.9));
 if(p.x>=0.&&p.x<=1.)c*=1.-.42*smoothstep(.35,.95,length((p-vec2(.5,.48))*vec2(1.,1.05)));
 o=vec4(max(c,0.),1.);}`, pu);
const st = { side: 0, x: 0, bank: 0 }, LEG = 9.5, ease = t => t * t * (3 - 2 * t), eul = new THREE.Euler();
return {
  shoot(target, x0, x1, y0, y1) {
    size(target.width, target.height); const n = .02, W = .56 * 2, H = W / 1.43, side = x1 <= 0 ? -1 : x0 >= 1 ? 1 : 0;
    const l = (x0 - .5) * W * n, r = (x1 - .5) * W * n, t = (.5 - y0) * H * n, b = (.5 - y1) * H * n;
    cam.projectionMatrix.makePerspective(l, r, t, b, n, 80); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.updateMatrixWorld();
    dome.material.uniforms.inv.value.copy(cam.projectionMatrixInverse); dome.material.uniforms.rot.value.setFromMatrix4(cam.matrixWorld);
    world.children.forEach(o => { o.visible = !o.userData.side || (side ? true : true); });
    R.setRenderTarget(buf); R.clear(); R.render(scene, cam);
    pu.t.value = buf.texture; pu.span.value.set(x0, x1, y0, y1); target.texture.generateMipmaps = true; pass(post, target);
  },
  /* 谷の曲がりに沿って左へ傾き、岩壁の脇を抜けて雲へ入る */
  frame(T, side, since) {
    const n = Math.floor(since / LEG), s = (since / LEG) % 1, flip = n % 2, k = s * .70; world.scale.x = flip ? -1 : 1; dome.material.uniforms.flip.value = flip ? -1 : 1;
    const m = flip ? -1 : 1, z = -(.04 + (flip ? .92 : 1.02) * k + .30 * k * k), x = m * (.05 - (flip ? .50 : .42) * ease(Math.min(1, k * 1.25)) + .10 * Math.sin(k * 5.2)), y = .05 - (flip ? .22 : .17) * Math.sin(Math.min(1, k * 1.15) * Math.PI * .5) + .012 * Math.sin(T * 1.7);
    const bank = m * (.30 * Math.sin(k * Math.PI * 1.25) - .16 * ease(Math.max(0, k * 2.4 - 1.4))), sh = .0016;
    cam.position.set(x, y, z); eul.set(.045 - .05 * Math.sin(k * 3.2) + sh * Math.sin(T * 41), m * (.10 - .20 * ease(k)) + sh * Math.sin(T * 37), bank + sh * 1.5 * Math.sin(T * 29), 'YXZ'); cam.quaternion.setFromEuler(eul);
    st.bank = bank; st.dive = Math.cos(Math.min(1, k * 1.15) * Math.PI * .5) * .6; u.T.value = pu.T.value = T; pu.speed.value = 1; pu.white.value = Math.max(0, 1 - s / .07, (s - .90) / .10);
    const f = new V3(-.10 * m * (1 - k), -.02, -1).normalize().applyQuaternion(cam.quaternion.clone().invert()); pu.foe.value.set(.5 + f.x / -f.z / 1.12, .5 - f.y / -f.z / (1.12 / 1.43));
    return .33 + .6 * Math.sin(T * .55);
  },
  motion: () => st
};
};
