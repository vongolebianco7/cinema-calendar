import json,os,urllib.request,urllib.parse
from concurrent.futures import ThreadPoolExecutor
K=os.environ['TMDB_API_KEY'];A=json.load(open('trial/ask.json'))
def get(p,**q):
  q['api_key']=K
  try: return json.load(urllib.request.urlopen('https://api.themoviedb.org/3'+p+'?'+urllib.parse.urlencode(q),timeout=30))
  except Exception as e: return {'error':str(e)[:60]}
def film(i):
  d=get(f'/movie/{i}',language='en-US',append_to_response='alternative_titles,translations,credits')
  return i,{'title':d.get('title'),'orig':d.get('original_title'),'lang':d.get('original_language'),'adult':d.get('adult'),'alt':[[t['iso_3166_1'],t['title'],t.get('type')] for t in (d.get('alternative_titles')or{}).get('titles',[])],'tr':[[t['iso_639_1']+'-'+t['iso_3166_1'],t['data'].get('title')] for t in (d.get('translations')or{}).get('translations',[]) if t['data'].get('title') and t['iso_639_1']!='ja'],'crew':[[p['id'],p['name'],p.get('original_name')] for p in (d.get('credits')or{}).get('crew',[]) if p.get('job')=='Director'],'cast':[[p['id'],p['name'],p.get('original_name')] for p in (d.get('credits')or{}).get('cast',[])[:10]],'err':d.get('error')}
def person(r):
  s=get('/search/person',query=r[0],language='en-US').get('results',[]);hit=[p for p in s if r[0] in (p.get('original_name'),p.get('name'))][:3];o=[]
  for p in hit:
    d=get(f"/person/{p['id']}",language='en-US');o.append([p['id'],d.get('name'),d.get('also_known_as'),[k.get('id') for k in p.get('known_for',[])]])
  return r[0],o
def title(t):
  r=get('/search/movie',query=t,language='ja-JP').get('results',[])[:3];o=[]
  for m in r: o.append([m['id'],m['title'],m.get('release_date'),film(m['id'])[1]])
  return t,o
with ThreadPoolExecutor(8) as x: out={'films':dict(x.map(film,A['ids'])),'titles':dict(x.map(title,A['titles'])),'people':dict(x.map(person,A['people']))}
json.dump(out,open('trial/answer.json','w'),ensure_ascii=False)
