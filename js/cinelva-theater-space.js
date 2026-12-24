/* 上映方式ガイドの劇場に映す「宇宙」の場面。夜の日本の上空と水平線の朝焼けを計算で描き、宇宙ステーションと宇宙飛行士を重ねる。
 * 宇宙ステーションと宇宙服はNASAの公開データ、街の灯りはNASAの夜間光とNatural Earthの地図から作った。宇宙を選んだときだけ読み込む。 */
window.CinelvaTheaterSpace = async ({ THREE, load, mat, val, noise, pass }) => {
const [earth, iss, astro] = await Promise.all(['space-earth.webp', 'space-iss.webp', 'space-astro.webp'].map(load));
const u = { T: val(0), noiseT: val(noise), earth: val(earth), iss: val(iss), astro: val(astro), span: val(new THREE.Vector4()), ip: val(new THREE.Vector4()), ap: val(new THREE.Vector4()), rise: val(0) };
const M = mat(`uniform float T,rise;uniform sampler2D noiseT,earth,iss,astro;uniform vec4 span,ip,ap;const float AR=1.43;
float n2(vec2 p){return texture(noiseT,p/256.).r;}
float sm(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return n2(i+f+.5);}
float fbm(vec2 p){return sm(p)*.5+sm(p*2.1+7.)*.25+sm(p*4.3+3.)*.15+sm(p*8.7+1.)*.1;}
vec3 lin(vec3 c){return pow(max(c,0.),vec3(2.2));}
vec4 spr(sampler2D t,vec2 p,vec4 a,vec2 dim,float b){vec2 h=vec2(1.,AR*dim.y/dim.x)*a.z,q=(p-a.xy)*vec2(1.,1./AR);float c=cos(a.w),s=sin(a.w);q=mat2(c,-s,s,c)*q;q.y*=AR;vec2 k=q/h+.5;if(k.x<0.||k.x>1.||k.y<0.||k.y>1.)return vec4(0);return texture(t,k,b);}
/* 星: 向きごとに決まった場所で光る */
vec3 stars(vec3 d){vec3 c=vec3(0);for(int i=0;i<3;i++){float k=float(i),s=70.+k*75.;vec2 p=vec2(atan(d.y,d.x)*s,d.z*s*1.3+k*31.),g=floor(p),f=fract(p)-.5;float a=n2(g*1.7+k*13.+.5),b=n2(g*3.1+k*7.+90.5);
  if(a>.83){vec2 o=(vec2(n2(g+40.5),n2(g+80.5))-.5)*.7;float m=pow(b,7.)*2.4+.05;float r=dot(f-o,f-o);c+=mix(vec3(1.,.82,.66),vec3(.70,.82,1.),n2(g+20.5))*m*exp(-r*(900.-600.*pow(b,6.)));}}
 float band=exp(-pow(dot(d,normalize(vec3(.35,-.25,.9)))*3.4,2.));c+=vec3(.0075,.0075,.0105)*band*pow(fbm(vec2(atan(d.y,d.x)*9.,d.z*14.)),2.)*1.6;return c;}
void main(){
 vec2 p=vec2(mix(span.x,span.y,q.x),mix(span.w,span.z,q.y));
 vec2 s=vec2((p.x-.5)*1.44,(.5-p.y)*1.007);float rl=-.055+.008*sin(T*.05);s=mat2(cos(rl),-sin(rl),sin(rl),cos(rl))*s;
 /* カメラ: 東シナ海の上から東北東を見る */
 float H=.30,dip=acos(1./(1.+H)),la=.50,lo=2.185+.030*sin(T*.021);
 vec3 U=vec3(cos(la)*cos(lo),cos(la)*sin(lo),sin(la)),E=vec3(-sin(lo),cos(lo),0.),No=cross(U,E);float hd=.62;vec3 h=E*cos(hd)+No*sin(hd),R=cross(h,U);
 float pt=dip+.055+.006*sin(T*.07);vec3 F=h*cos(pt)-U*sin(pt),V=h*sin(pt)+U*cos(pt);vec3 d=normalize(F+s.x*R+s.y*V),C=U*(1.+H);
 float az=.375,se=dip-mix(-.012,.034,rise);vec3 S=normalize((h*cos(az)+R*sin(az))*cos(se)-U*sin(se));
 float A=acos(clamp(dot(d,S),-1.,1.)),sun=mix(.10,1.,rise);
 float b=dot(C,d),disc=b*b-(dot(C,C)-1.);vec3 col=vec3(0);
 float hgt=length(C-d*b)-1.;
 vec3 deep=vec3(.07,.26,.95),warm=vec3(1.,.36,.07);
 if(disc<0.||b>0.){
  float x=max(hgt,0.)/.0115;float near=exp(-A*2.4);
  col=stars(d)*smoothstep(.5,4.,x)*(1.-.75*exp(-A*3.)*sun);
  col+=deep*exp(-x*.85)*(.010+.95*near*sun)+warm*exp(-x*2.7)*(.012+2.1*exp(-A*3.6)*sun)+vec3(1.,.80,.55)*exp(-x*1.7)*exp(-A*10.)*4.5*sun;
  col+=vec3(.20,.46,.20)*.020*exp(-pow((hgt-.0150)/.0016,2.));
  float disk=smoothstep(.0150,.0125,A);col+=vec3(1.,.93,.80)*disk*26.*smoothstep(-.05,.6,x+.2);
 }else{
  float t=-b-sqrt(disc);vec3 P=C+d*t;float lat=degrees(asin(P.z)),lon=degrees(atan(P.y,P.x));vec2 uv=vec2((lon-108.)/64.,(60.-lat)/48.);
  vec2 cuv=uv+vec2(T*.00010,0.);vec3 tx=texture(earth,clamp(uv,0.,1.),-.4).rgb;float inr=step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.);
  float cl=texture(earth,1.-abs(1.-mod(cuv+vec2(.46,.30),2.)),-.2).b;float dt=fbm(uv*vec2(260.,200.));cl=smoothstep(.22,1.10,cl+(dt-.5)*.55)*.85;
  float land=tx.g*inr,lt=tx.r*inr;float mu=dot(P,S),day=smoothstep(-.07,.12,mu)*sun;
  vec3 g=mix(vec3(.0008,.0030,.0085),vec3(.0042,.0052,.0062)*(.6+.8*fbm(uv*90.)),land);g=mix(g,vec3(.0095,.0150,.0250)*(.35+1.1*dt),cl*.85);
  float lv=lt*lt;vec3 lc=mix(vec3(1.,.50,.17),vec3(1.,.83,.60),smoothstep(.25,.85,lt));g+=lc*(pow(lt,2.1)*.62+pow(lt,7.)*1.7)*(.35+1.3*n2(uv*vec2(6400.,4800.)))*(1.-cl*.90)*(1.-day);g+=lc*lv*lt*cl*.07;
  vec3 lit=mix(mix(vec3(.010,.035,.085),vec3(.05,.05,.035),land),vec3(.80,.74,.70)*(.5+.8*dt),cl)*mix(vec3(1.,.42,.18),vec3(1.,.90,.80),smoothstep(.0,.16,mu));g+=lit*day*1.5;
  vec3 rf=reflect(d,P);g+=vec3(1.,.44,.14)*pow(max(dot(rf,S),0.),90.)*1.7*sun*(1.-land)*(1.-cl*.7)*(.5+dt);
  float gz=pow(1.-max(dot(-d,P),0.),7.);g=g*(1.-gz*.75)+deep*gz*(.014+.80*exp(-A*1.9)*sun)+warm*gz*gz*(1.35*exp(-A*3.6)*sun)+vec3(1.,.78,.5)*gz*gz*exp(-A*9.)*2.2*sun;
  col=g;
 }
 float up=smoothstep(.0,.028,dip-se-.0+.012*0.)*rise;
 /* 太陽のまぶしさ。宇宙ステーションの陰に入ると弱まる */
 vec3 sv=vec3(dot(S,R),dot(S,V),dot(S,F));vec2 sp=sv.xy/sv.z;sp=mat2(cos(rl),sin(rl),-sin(rl),cos(rl))*sp;vec2 su=vec2(sp.x/1.44+.5,.5-sp.y/1.007);
 float open=up*(1.-.9*spr(iss,su,ip,vec2(2200.,1320.),2.).a)*(1.-.9*spr(astro,su,ap,vec2(900.,1030.),2.).a);
 vec4 I=spr(iss,p,ip,vec2(2200.,1320.),-.6);vec3 ic=lin(I.rgb/max(I.a,.004))*mix(.50,1.55,rise);col=mix(col,ic,I.a);
 vec4 Z=spr(astro,p,ap,vec2(900.,1030.),-.5);vec3 zc=lin(Z.rgb/max(Z.a,.004))*mix(vec3(.24,.30,.42),vec3(.92,.84,.76),rise);col=mix(col,zc,Z.a);
 vec2 k=(p-su)*vec2(AR,1.);float r=length(k);
 col+=open*(vec3(1.,.78,.52)*(.030/(r*r*55.+.045)+.030*exp(-r*3.0))+vec3(.45,.62,1.)*.55*exp(-abs(k.y)*150.)*exp(-abs(k.x)*1.9)+vec3(1.,.8,.6)*.30*exp(-abs(k.y)*620.)*exp(-abs(k.x)*3.));
 for(int i=0;i<4;i++){float w=float(i);vec2 gc=mix(su,vec2(1.)-su,.45+w*.30);float g=length((p-gc)*vec2(AR,1.)),z=.018+.017*w;col+=open*mix(vec3(.25,.55,1.),vec3(1.,.55,.25),fract(w*.37+.2))*.020*(smoothstep(z,z*.82,g)*.6+.6*smoothstep(z,z*.95,g)*smoothstep(z*.82,z*.95,g));}
 vec2 vg=(p-vec2(.55,.45))*vec2(.8,.9);if(p.x>=0.&&p.x<=1.)col*=1.-.35*smoothstep(.25,.85,length(vg));
 o=vec4(max(col,0.),1.);}`, u);
return {
  shoot(target, x0, x1, y0, y1) { u.span.value.set(x0, x1, y0, y1); target.texture.generateMipmaps = true; pass(M, target); },
  /* ScreenXでは宇宙ステーションが右の壁から正面を通り、左の壁へ抜ける */
  frame(T, side, since) {
    u.T.value = T; const k = .5 + .5 * Math.sin(T * .105 - 1.2); u.rise.value = k * k * (3 - 2 * k);
    const cross = 1.45 - 2.5 * ((since / 34) % 1), x = (.315 + .018 * Math.sin(T * .09)) * (1 - side) + cross * side;
    u.ip.value.set(x, .205 + .010 * Math.sin(T * .13) + side * .17, .62 + .012 * Math.sin(T * .07) - side * .04, .020 * Math.sin(T * .06));
    u.ap.value.set(.590 + .012 * Math.sin(T * .17), .600 + .010 * Math.sin(T * .23), .098, .14 * Math.sin(T * .10) + .42);
    return x;
  }
};
};
