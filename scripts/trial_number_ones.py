"""Trial: which other Wikipedias keep lists of weekend number-one films?"""
import json, time, urllib.parse, urllib.request
UA={'User-Agent':'CinelvaMovieMap/1.0 (https://cinelva.app; non-commercial film site)'}
def api(lang,**q):
    url=f'https://{lang}.wikipedia.org/w/api.php?'+urllib.parse.urlencode({'format':'json','formatversion':2,**q})
    for n in range(4):
        try:
            d=json.load(urllib.request.urlopen(urllib.request.Request(url,headers=UA),timeout=60)); time.sleep(.3); return d
        except Exception as e: time.sleep(3*(n+1))
    return {}
seen={}
for c in ['France','Germany','Italy','South Korea','China','Hong Kong','Turkey','Japan','Spain','Brazil','Poland','Netherlands','Australia','India','Taipei','Russia','Thailand','the United States','the United Kingdom','Austria','Mexico']:
    for y in (2026,2025,2023,2019):
        d=api('en',action='query',prop='langlinks',lllimit=100,redirects=1,titles=f'List of {y} box office number-one films in {c}')
        for p in d.get('query',{}).get('pages',[]):
            for l in p.get('langlinks',[]): print('LL',c,y,l['lang'],l['title'])
S={'de':['Nummer-eins Filme Deutschland 2026 Kinocharts','Liste der Nummer-eins-Filme 2026','Kinocharts 2025 Besucherzahlen Wochenende Nummer eins'],'fr':['Box-office France 2026','premiers au box-office 2026 semaine','Liste des films numéro un au box-office 2026'],'it':['film al primo posto incassi 2026','campioni d\'incasso settimana Italia 2026 box office'],'zh':['2026年 周末票房冠军','2026年 中国大陆 票房冠军 电影列表','2026年 台灣 週末票房冠軍','2026年 香港 週末票房冠軍'],'ko':['2026년 대한민국 주말 박스오피스 1위','2026년 박스오피스 1위 영화 목록'],'tr':['2026 Türkiye gişe bir numara filmler listesi','2026 hafta sonu gişe'],'pl':['filmy numer jeden box office 2026 Polska','Lista filmów numer jeden'],'nl':['nummer 1 film box office 2026 Nederland','Lijst van bestbezochte films week 2026'],'ru':['Список фильмов лидеров проката 2026','Лидеры кинопроката России 2026'],'pt':['filmes número um bilheteira 2026','Lista de filmes número um nas bilheterias 2026'],'es':['películas número uno taquilla 2026','Anexo Películas número uno en taquilla 2026'],'ja':['2026年 週末興行 1位','全国映画動員ランキング 2026年 1位'],'sv':['biotoppen 2026 etta','filmer etta biotoppen'],'da':['biograf top nummer et film 2026'],'fi':['elokuvat katsotuimmat viikonloppu 2026 ykkönen'],'no':['kinotoppen 2026 film nummer en'],'cs':['filmy číslo jedna návštěvnost kin 2026'],'hu':['hétvégi mozi toplista 2026 első helyezett','Magyarország mozi nézettség első helyezett filmek 2026'],'vi':['phim đứng đầu phòng vé 2026 Việt Nam'],'th':['ภาพยนตร์อันดับหนึ่ง บ็อกซ์ออฟฟิศ 2569'],'id':['film nomor satu box office 2026 Indonesia'],'uk':['лідери українського прокату 2026'],'el':['ταινίες νούμερο ένα box office 2026'],'he':['סרטים מספר אחת בקופות 2026'],'ar':['قائمة أفلام المركز الأول شباك التذاكر 2026']}
for l,qs in S.items():
    for q in qs:
        d=api(l,action='query',list='search',srsearch=q,srlimit=8,srinfo='',srprop='timestamp')
        for r in d.get('query',{}).get('search',[]): print('SR',l,r['timestamp'][:10],r['title'])
d=api('en',action='query',list='search',srsearch='intitle:"2026 box office number-one films"',srlimit=50,srprop='timestamp')
for r in d.get('query',{}).get('search',[]): print('EN',r['timestamp'][:10],r['title'])
d=api('en',action='query',list='search',srsearch='intitle:"2025 box office number-one films"',srlimit=50,srprop='timestamp')
for r in d.get('query',{}).get('search',[]): print('EN',r['timestamp'][:10],r['title'])
