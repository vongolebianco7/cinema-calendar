import json,os,urllib.request as u,urllib.parse as p
k=os.environ['TMDB_API_KEY'];o={}
for q in open('trial/q.txt').read().split('\n'):
  if not q:continue
  r=json.load(u.urlopen('https://api.themoviedb.org/3/search/movie?'+p.urlencode(dict(api_key=k,query=q,language='ja-JP',region='JP'))))['results'][:7]
  o[q]=[(m['id'],m['title'],m['original_title'],m.get('release_date','')[:10],m['original_language'],m.get('poster_path'),round(m['popularity'],1),m['overview'][:60]) for m in r]
json.dump(o,open('trial/out.json','w'),ensure_ascii=False,indent=0)
