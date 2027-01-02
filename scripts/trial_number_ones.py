"""Trial: the film article read most in each country (Wikimedia pageviews, CC0)."""
import collections,gzip,json,sys,time,urllib.error,urllib.parse,urllib.request
UA={'User-Agent':'CinelvaMovieMap/1.0 (https://cinelva.app; non-commercial film site)'}
def get(url):
    for n in range(4):
        try:
            d=json.load(urllib.request.urlopen(urllib.request.Request(url,headers=UA),timeout=60)); time.sleep(.12); return d
        except urllib.error.HTTPError as e:
            if e.code==404: return None
            time.sleep(3*(n+1))
        except Exception: time.sleep(3*(n+1))
    return None
lands=json.load(open('data/trial-lands.json'))
DAYS=['2026/12/26','2026/12/27','2026/07/05']
views={}
for d in DAYS:
    for c in lands:
        r=get(f'https://wikimedia.org/api/rest_v1/metrics/pageviews/top-per-country/{c}/all-access/{d}')
        if r: views[d,c]=[(a['project'],a['article'],a['views_ceil']) for a in r['items'][0]['articles']]
    print(d,sum(k[0]==d for k in views),'countries',sorted(c for c in lands if (d,c) not in views)[:80])
need=collections.defaultdict(set)
for v in views.values():
    for p,a,_ in v:
        if p.endswith('.wikipedia') and ':' not in a[:12]: need[p].add(a)
print({p:len(s) for p,s in sorted(need.items(),key=lambda x:-len(x[1]))[:25]},sum(map(len,need.values())))
item={}
for p,s in need.items():
    s=sorted(s)
    for k in range(0,len(s),50):
        q=(get(f'https://{p}.org/w/api.php?'+urllib.parse.urlencode({'action':'query','prop':'pageprops','ppprop':'wikibase_item','redirects':1,'format':'json','formatversion':2,'titles':'|'.join(s[k:k+50])})) or {}).get('query',{})
        mv={m['from']:m['to'] for w in('normalized','redirects') for m in q.get(w,[])}; h={x['title']:x.get('pageprops',{}).get('wikibase_item') for x in q.get('pages',[])}
        for a in s[k:k+50]:
            t=a.replace('_',' ')
            for _ in range(4): t=mv.get(t,t)
            if h.get(t): item[p,a]=h[t]
ids=sorted(set(item.values())); print(len(ids),'items')
film={}
for k in range(0,len(ids),50):
    for i,e in ((get('https://www.wikidata.org/w/api.php?'+urllib.parse.urlencode({'action':'wbgetentities','ids':'|'.join(ids[k:k+50]),'props':'claims|labels','languages':'ja|en','format':'json'})) or {}).get('entities',{})).items():
        c=e.get('claims',{}); v=[x['mainsnak'].get('datavalue',{}).get('value') for x in c.get('P4947',[])]
        if v and v[0]:
            y=sorted(x['mainsnak'].get('datavalue',{}).get('value',{}).get('time','')[1:5] for x in c.get('P577',[]))
            l=e.get('labels',{}); film[i]=[int(v[0]),(l.get('ja') or l.get('en') or {}).get('value'),y[0] if y else '']
print(len(film),'films')
out={}
for (d,c),v in views.items():
    n=collections.Counter()
    for p,a,x in v:
        i=item.get((p,a))
        if i in film: n[i]+=x
    out[f'{d}|{c}']=[[*film[i],x] for i,x in n.most_common(8)]
json.dump(out,gzip.open('data/trial-number-ones.json.gz','wt'),ensure_ascii=False)
