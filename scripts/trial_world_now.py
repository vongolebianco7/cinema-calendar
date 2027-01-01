"""One-off trial: do countries show different films? Reads TMDB, writes nothing."""
import datetime, json, os, time, urllib.error, urllib.parse, urllib.request
KEY = os.environ['TMDB_API_KEY']
LANDS = ['JP', 'KR', 'IN', 'TH', 'US', 'MX', 'BR', 'FR', 'DE', 'TR', 'EG', 'NG']
day = datetime.date.today()
ago = lambda n: (day - datetime.timedelta(days=n)).isoformat()
def ask(**p):
    url = 'https://api.themoviedb.org/3/discover/movie?' + urllib.parse.urlencode({'api_key': KEY, 'language': 'ja-JP', 'include_adult': 'false', 'sort_by': 'popularity.desc', **p})
    for n in range(4):
        try:
            d = json.load(urllib.request.urlopen(url, timeout=30)); break
        except urllib.error.HTTPError as e:
            if n == 3: return {'total': 'HTTP %s' % e.code, 'films': []}
            time.sleep(2 + n * 2)
    return {'total': d['total_results'], 'films': [[m['id'], m['title'], m['original_language'], m['release_date'], round(m['popularity'], 1), m['vote_count'], bool(m['poster_path'])] for m in d['results'][:10]]}
out = {}
for c in LANDS:
    out[c] = {
        'cinema': ask(**{'region': c, 'with_release_type': '2|3', 'release_date.gte': ago(45), 'release_date.lte': day.isoformat()}),
        'stream': ask(**{'watch_region': c, 'with_watch_monetization_types': 'flatrate'}),
        'own': ask(**{'with_origin_country': c, 'primary_release_date.gte': ago(365), 'primary_release_date.lte': day.isoformat()}),
    }
for c, d in out.items():
    print('RESULT ' + c + ' ' + json.dumps(d, ensure_ascii=False))
