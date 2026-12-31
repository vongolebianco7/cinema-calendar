import concurrent.futures as f, math, urllib.request, pathlib, time
S={'tokyo':(139.75,35.68),'paris':(2.35,48.86),'ny':(-74,40.71),'sahara':(10,27),'venice':(12.33,45.43),'hawaii':(-157.85,21.3),'reykjavik':(-21.9,64.14)}
T=set()
for lng,lat in S.values():
  for z in range(6,14):
    n=1<<z;x=(lng+180)/360*n;y=(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n
    for a in range(-4,5):
      for b in range(-5,6):
        T.add((z,int(x)//2*2+a,int(y)//2*2+b))
B='https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/'
def g(t):
  z,x,y=t;s=time.time()
  try:
    q=urllib.request.Request(f'{B}{z}/{y}/{x}.jpg',headers={'Origin':'https://cinelva.app','User-Agent':'cinelva.app trial'})
    r=urllib.request.urlopen(q,timeout=60);d=r.read()
  except Exception as e: return (t,str(e),0,0,{})
  p=pathlib.Path(f'eox/{z}/{x}');p.mkdir(parents=True,exist_ok=True);(p/f'{y}.jpg').write_bytes(d)
  return (t,'',len(d),time.time()-s,dict(r.headers))
with f.ThreadPoolExecutor(6) as p: R=list(p.map(g,sorted(T)))
ok=[r for r in R if not r[1]];o=[f'{len(ok)}/{len(R)} mean bytes {sum(r[2] for r in ok)/len(ok)} median s {sorted(r[3] for r in ok)[len(ok)//2]} max {max(r[3] for r in ok)}',str(ok[0][4]),str([r[:2] for r in R if r[1]][:10])]
pathlib.Path('eox/info.txt').write_text('\n'.join(o))
