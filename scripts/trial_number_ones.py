"""Trial: read Wikipedia's lists of weekend number-one films, tables only."""
import gzip, json, re, sys, time, urllib.parse, urllib.request
from html.parser import HTMLParser
UA = {'User-Agent': 'CinelvaMovieMap/1.0 (https://cinelva.app; non-commercial film site)'}
def api(**q):
    url = 'https://en.wikipedia.org/w/api.php?' + urllib.parse.urlencode({'format': 'json', 'formatversion': 2, 'maxlag': 5, **q})
    for n in range(6):
        try:
            d = json.load(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60))
            if 'error' in d and d['error']['code'] == 'maxlag': time.sleep(5); continue
            return d
        except Exception as e:
            print('retry', type(e).__name__, file=sys.stderr); time.sleep(3 * (n + 1))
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
index=api(action='parse',page='Lists of box office number-one films',prop='links')
pages=sorted({l['title'] for l in index['parse']['links'] if re.search(r'(?:19|20)\d\d.*number-one',l['title'])})
missing=[l['title'] for l in index['parse']['links'] if re.search(r'number-one',l['title']) and not l.get('exists',True)]
print(len(pages),'pages')
out={}
for p in pages:
    d=api(action='parse',page=p,prop='text|revid',redirects=1); time.sleep(0.4)
    if 'parse' not in d: print('none',p); continue
    h=Tables(); h.feed(d['parse']['text']); out[d['parse']['title']]={'rev':d['parse']['revid'],'t':[grid(t) for t in h.out]}
links=sorted({l for v in out.values() for t in v['t'] for r in t for c in r for l in c[1]})
print(len(out),'read',len(links),'links')
ids={}
for k in range(0,len(links),50):
    d=api(action='query',prop='pageprops',ppprop='wikibase_item',redirects=1,titles='|'.join(links[k:k+50])); q=d.get('query',{})
    move={}
    for kind in('normalized','redirects'):
        for m in q.get(kind,[]): move[m['from']]=m['to']
    got={x['title']:x.get('pageprops',{}).get('wikibase_item') for x in q.get('pages',[])}
    for l in links[k:k+50]:
        t=l.replace('_',' ')
        for _ in range(4): t=move.get(t,move.get(t[:1].upper()+t[1:],t)) if t not in got else t
        ids[l]=got.get(t)
    time.sleep(0.3)
qs=sorted({v for v in ids.values() if v}); tmdb={}
for k in range(0,len(qs),50):
    url='https://www.wikidata.org/w/api.php?'+urllib.parse.urlencode({'action':'wbgetentities','ids':'|'.join(qs[k:k+50]),'props':'claims','format':'json'})
    for n in range(5):
        try: d=json.load(urllib.request.urlopen(urllib.request.Request(url,headers=UA),timeout=60)); break
        except Exception: time.sleep(4*(n+1)); d={}
    for i,e in d.get('entities',{}).items():
        v=[c['mainsnak'].get('datavalue',{}).get('value') for c in e.get('claims',{}).get('P4947',[])]
        if v and v[0]: tmdb[i]=int(v[0])
    time.sleep(0.3)
print(len(qs),'items',len(tmdb),'with TMDB')
with gzip.open('data/trial-number-ones.json.gz','wt') as f: json.dump({'pages':out,'film':{l:tmdb[q] for l,q in ids.items() if q in tmdb},'missing':missing},f,ensure_ascii=False)
