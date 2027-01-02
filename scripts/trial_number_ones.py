import gzip,json,re,time,urllib.parse,urllib.request
from html.parser import HTMLParser
UA={'User-Agent':'CinelvaMovieMap/1.0 (https://cinelva.app; non-commercial film site)'}
def api(lang,**q):
    url=f'https://{lang}.wikipedia.org/w/api.php?'+urllib.parse.urlencode({'format':'json','formatversion':2,**q})
    for n in range(4):
        try:
            d=json.load(urllib.request.urlopen(urllib.request.Request(url,headers=UA),timeout=60)); time.sleep(.4); return d
        except Exception as e: time.sleep(3*(n+1))
    return {}
class Tables(HTMLParser):
    def __init__(s): super().__init__(); s.out=[]; s.t=None; s.cell=None; s.depth=0; s.skip=0; s.year=''; s.head=None
    def handle_starttag(s, tag, a):
        a=dict(a)
        if tag in('style','script') or tag=='sup' : s.skip+=1
        if tag=='table':
            s.depth+=1
            if s.depth==1 and 'wikitable' in (a.get('class') or ''): s.t=[]
        elif s.t is not None and s.depth==1:
            if tag=='tr': s.t.append([])
            elif tag in('td','th') and s.t: s.cell={'x':'','l':[],'r':int(re.sub(r'\D','',a.get('rowspan','1')) or 1),'c':int(re.sub(r'\D','',a.get('colspan','1')) or 1),'h':tag=='th'}; s.t[-1].append(s.cell)
            elif tag=='a' and s.cell is not None and (a.get('href') or '').startswith('/wiki/') and ':' not in a['href'].split('/wiki/')[1][:12]: s.cell['l'].append([urllib.parse.unquote(a['href'][6:]),len(s.cell['x'])])
            elif tag=='br' and s.cell is not None: s.cell['x']+=' '
    def handle_endtag(s, tag):
        if tag in('style','script','sup'): s.skip=max(0,s.skip-1)
        if tag=='table':
            if s.depth==1 and s.t is not None: s.out.append(s.t); s.t=None; s.cell=None
            s.depth-=1
        elif tag in('td','th') and s.depth==1: s.cell=None
    def handle_data(s, d):
        if s.cell is not None and not s.skip: s.cell['x']+=d
def grid(t):
    rows=[]; hang={}
    for r in t:
        line=[]; k=0; cells=iter(r)
        while True:
            if k in hang and hang[k][0]>0:
                hang[k][0]-=1; line.append(hang[k][1]); k+=1; continue
            c=next(cells,None)
            if c is None:
                if any(j>=k and v[0]>0 for j,v in hang.items()): line.append(['',[],False]); k+=1; continue
                break
            v=[' '.join(c['x'].split())[:160],[l for l,_ in c['l']][:4],c['h']]
            for _ in range(min(c['c'],12)): hang[k]=[c['r']-1,v]; line.append(v); k+=1
        rows.append(line)
    return rows



out={}
for lang,names in {'zh':['{}年中国内地一周电影票房冠军列表','{}年中國內地一周電影票房冠軍列表','{}年香港一週電影票房冠軍列表','{}年香港週末電影票房冠軍列表','{}年台北週末電影票房冠軍列表','{}年台灣週末電影票房冠軍列表','{}年韓國週末電影票房冠軍列表'],'fr':['Box-office France {}'],'ru':['Список лидеров кинопроката России {} года','Список лидеров кинопроката СНГ {} года'],'en':['List of {} box office number-one films in India','List of {} box office number-one films in Australia','List of {} box office number-one films in Germany']}.items():
    for name in names:
        for y in range(2008,2027):
            d=api(lang,action='parse',page=name.format(y),prop='text',redirects=1)
            if 'parse' not in d: continue
            h=Tables(); h.feed(d['parse']['text']); out[f"{lang}|{name.format(y)}"]={'title':d['parse']['title'],'t':[grid(x) for x in h.out]}
            print(lang,name.format(y),'->',d['parse']['title'],[len(x) for x in h.out][:8])
with gzip.open('data/trial-number-ones.json.gz','wt') as f: json.dump(out,f,ensure_ascii=False)
