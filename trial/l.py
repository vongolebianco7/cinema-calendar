import json,os,urllib.request as u,urllib.parse as p
k=os.environ['TMDB_API_KEY'];o={}
g=lambda path,**a:json.load(u.urlopen('https://api.themoviedb.org/3/'+path+'?'+p.urlencode(dict(api_key=k,language='ja-JP',**a))))
R=lambda r:[(m['id'],m['title'],m['original_title'],m.get('release_date','')[:10],m['original_language'],m.get('poster_path'),round(m['popularity'],1),m['overview'][:60]) for m in r]
for a,b in (('2027-01-05','2027-01-07'),('2027-01-28','2027-01-30')):
  x=[]
  for n in (1,2,3):x+=R(g('discover/movie',**{'primary_release_date.gte':a,'primary_release_date.lte':b,'sort_by':'popularity.desc','page':n})['results'])
  o[a]=x
for q in ('Faceless','35 Days','35 días','Sem Rosto','Senza volto','夢野','奇跡の子　夢野に舞う','Yön lapsi'):
  for y in ('2026','2027',''):
    o[q+y]=R(g('search/movie',query=q,**({'year':y} if y else {}))['results'][:5])
ids=[l.split()[0] for l in open('trial/ids.txt') if l.strip()]
o['ids']=[]
for i in ids:
  m=g('movie/'+i);d=g('movie/'+i+'/release_dates')['results'];jp=[x['release_date'][:10] for c in d if c['iso_3166_1']=='JP' for x in c['release_dates']]
  o['ids'].append(dict(id=m['id'],title=m['title'],original_title=m['original_title'],poster=m['poster_path'],runtime=m['runtime'],release=m['release_date'],jp=min(jp) if jp else '',overview=m['overview'],va=m['vote_average'],vc=m['vote_count']))
json.dump(o,open('trial/out.json','w'),ensure_ascii=False,indent=0)
