"""Build the story-setting map (data/movie-map*.json) from Wikidata (CC0) and the film data already in this repository.

Only Wikidata's "narrative location" (P840) is used: where the story takes place, not where it was filmed.
Nothing is guessed. Fictional places, other planets, continents and oceans are left out, and a film that
is only recorded as "Japan" stays a country-level entry instead of getting an exact-looking pin.
On any failure the previous snapshot is kept: files are written only after everything succeeded.
"""
import argparse
import csv
import datetime
import io
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WIKIDATA = 'https://query.wikidata.org/sparql'
AGENT = 'CinelvaSettingBot/1.0 (https://cinelva.app/credits; https://github.com/vongolebianco7/cinema-calendar)'
JA = re.compile('[ぁ-ゖァ-ヺ\u3400-\u9fff]')
LATIN = re.compile(r'^[\x20-\x7e\u00a0-\u024f\u2010-\u2030\u2150-\u218f]+$')
KANA = re.compile('[ぁ-ゖァ-ヺ]')
POSTER = re.compile(r'(/[A-Za-z0-9_-]+\.(?:jpg|png|webp))$')
SKIP_FILES = {'en-catalog.json', 'best10-en.json', 'tv.json', 'movie-map.json', 'movie-map-films.json'}

COUNTRY, REGION, CITY = 0, 1, 2
# Wikidata classes (P31).
COUNTRY_TYPES = {'Q6256', 'Q3624078', 'Q3024240', 'Q1250464', 'Q859563', 'Q417175', 'Q48349', 'Q1520223', 'Q7270', 'Q512187', 'Q112099'}
TOO_WIDE_TYPES = {'Q5107', 'Q9430', 'Q82794', 'Q3355702', 'Q855697', 'Q1620908', 'Q165', 'Q986177', 'Q4835091', 'Q15324'}
FICTION_TYPES = {'Q3895768', 'Q1964689', 'Q14897293', 'Q1145276', 'Q17442446', 'Q15796005', 'Q20719696', 'Q24336466', 'Q28872924'}
REGION_TYPES = {'Q35657', 'Q17221353', 'Q5852411', 'Q50337', 'Q10864048', 'Q36784', 'Q16110', 'Q1221156', 'Q11828004',
                'Q12443800', 'Q467745', 'Q10742', 'Q180673', 'Q47168', 'Q3336843', 'Q5925', 'Q134390'}
# These read as cities although Wikidata files them as provinces or special regions.
CITY_ITEMS = {'Q1490', 'Q8646', 'Q8686', 'Q956', 'Q64', 'Q61', 'Q8684', 'Q1741', 'Q649', 'Q656', 'Q1055', 'Q240', 'Q1861', 'Q334', 'Q237', 'Q235', 'Q14773', 'Q1530', 'Q11725', 'Q11736'}
# Wikidata's formal Japanese names, in the wording used on the site.
NAMES = {'Q30': 'アメリカ', 'Q884': '韓国', 'Q869': 'タイ', 'Q20': 'ノルウェー', 'Q8684': 'ソウル', 'Q1490': '東京', 'Q18419': 'ブルックリン',
         'Q11299': 'マンハッタン', 'Q145': 'イギリス', 'Q148': '中国', 'Q29520': '中国', 'Q423': '北朝鮮', 'Q258': '南アフリカ', 'Q8686': '上海',
         'Q956': '北京', 'Q55': 'オランダ', 'Q35': 'デンマーク', 'Q865': '台湾', 'Q28179': '朝鮮（李朝）', 'Q1460': 'シチリア', 'Q711': 'モンゴル', 'Q129286': 'インド（英領時代）', 'Q16957': '東ドイツ'}

# The same town under a second record (metropolitan area, historical city proper).
SAME_AS = {'Q2915506': 'Q8652', 'Q2624848': 'Q23768', 'Q1142404': 'Q1490', 'Q7473516': 'Q1490', 'Q308891': 'Q1490', 'Q29520': 'Q148'}
# Former states sit oddly on a modern map; only the ones stories are really told about stay.
FORMER_STATE = 'Q3024240'
KEPT_FORMER = {'Q15180', 'Q8733', 'Q28179', 'Q1747689', 'Q2277', 'Q34266', 'Q12560', 'Q12548', 'Q36704', 'Q33946', 'Q16957', 'Q129286', 'Q11768', 'Q7318'}
REGION_ITEMS = {'Q23148', 'Q327', 'Q188736'}
# Too wide or too loaded to stand for one spot: the Caribbean, Greater Tokyo as a region, the Empire of Japan.
LEFT_OUT = {'Q664609', 'Q188712', 'Q328121'}


def sparql(query, attempts=5):
    for attempt in range(attempts):
        try:
            request = urllib.request.Request(WIKIDATA, urllib.parse.urlencode({'query': query}).encode(),
                                             {'User-Agent': AGENT, 'Accept': 'text/csv'})
            with urllib.request.urlopen(request, timeout=90) as response:
                return list(csv.DictReader(io.StringIO(response.read().decode())))
        except Exception as error:  # truncated answers and 429/5xx are all worth one more slow try
            print('retry', repr(error)[:120], flush=True)
            time.sleep(15 * (attempt + 1))
    raise SystemExit('Wikidata did not answer; previous snapshot preserved')


def qid(uri):
    return (uri or '').rsplit('/', 1)[-1]


def fetch():
    rows = sparql('SELECT ?tmdb ?place WHERE { ?item wdt:P4947 ?tmdb; wdt:P840 ?place }')
    pairs = sorted({(r['tmdb'], qid(r['place'])) for r in rows if '/entity/Q' in r['place']})
    ids = sorted({p for _, p in pairs})
    info, parents = {}, {}
    for start in range(0, len(ids), 400):
        values = ' '.join('wd:' + i for i in ids[start:start + 400])
        for r in sparql(f'''SELECT ?p (SAMPLE(?c) AS ?coord) (SAMPLE(?j) AS ?ja) (SAMPLE(?e) AS ?en) (GROUP_CONCAT(DISTINCT ?co;separator=" ") AS ?countries)
 (GROUP_CONCAT(DISTINCT ?t;separator=" ") AS ?types) WHERE {{ VALUES ?p {{ {values} }}
 OPTIONAL {{ ?p wdt:P625 ?c }} OPTIONAL {{ ?p rdfs:label ?j FILTER(LANG(?j)="ja") }} OPTIONAL {{ ?p rdfs:label ?e FILTER(LANG(?e)="en") }}
 OPTIONAL {{ ?p wdt:P17 ?co }} OPTIONAL {{ ?p wdt:P31 ?t }} }} GROUP BY ?p'''):
            info[qid(r['p'])] = r
        time.sleep(2)
        for r in sparql(f'SELECT DISTINCT ?p ?a WHERE {{ VALUES ?p {{ {values} }} ?p wdt:P131/wdt:P131?/wdt:P131?/wdt:P131? ?a }}'):
            parents.setdefault(qid(r['p']), []).append(qid(r['a']))
        time.sleep(2)
    return {'pairs': pairs, 'info': info, 'parents': parents}


def level_of(item, types):
    if item in CITY_ITEMS:
        return CITY
    if item in REGION_ITEMS:
        return REGION
    if types & COUNTRY_TYPES:
        return COUNTRY
    return REGION if types & REGION_TYPES else CITY


def read_place(item, row):
    """One map entry, or None when it cannot be placed on Earth or has no Japanese name."""
    types = {qid(t) for t in row['types'].split()}
    point = re.fullmatch(r'Point\((-?[\d.eE-]+) (-?[\d.eE-]+)\)', row['coord'] or '')
    name = NAMES.get(item) or re.sub(r'\s*[(（][^()（）]*[)）]$', '', row['ja'] or '')
    if item in LEFT_OUT or FORMER_STATE in types and item not in KEPT_FORMER | REGION_ITEMS or not point or types & (TOO_WIDE_TYPES | FICTION_TYPES) and item not in CITY_ITEMS or not JA.search(name):
        return None
    return {'name': name, 'en': row['en'] or name, 'lng': round(float(point[1]), 4), 'lat': round(float(point[2]), 4),
            'level': level_of(item, types), 'countries': {qid(c) for c in row['countries'].split()}}


def local_films(root):
    """{tmdb id: best row}: the Japanese title, a poster and the highest vote count found in data/."""
    found = {}

    def walk(node, key=None):
        if isinstance(node, dict):
            film = node.get('tmdbId') or node.get('tmdb_id') or node.get('id') or key
            poster = POSTER.search(str(node.get('poster') or ''))
            if str(film or '').isdigit() and isinstance(node.get('title'), str) and node.get('media_type') != 'tv':
                row = found.setdefault(str(film), {'titles': [], 'poster': '', 'year': '', 'votes': 0, 'domestic': False})
                row['titles'].append(node['title'].strip())
                row['domestic'] = row['domestic'] or node.get('original_language') == 'ja' or bool(KANA.search(str(node.get('original_title') or '')))
                row['poster'] = row['poster'] or (poster[1] if poster else '')
                year = str(node.get('year') or node.get('release_date') or node.get('date') or '')[:4]
                row['year'] = min(filter(str.isdigit, (row['year'], year)), default='')
                row['votes'] = max(row['votes'], int(node.get('votes') or 0))
            for name, value in node.items():
                walk(value, name)
        elif isinstance(node, list):
            for value in node:
                walk(value)

    for path in sorted((root / 'data').rglob('*.json')):
        if path.name not in SKIP_FILES:
            walk(json.loads(path.read_text(encoding='utf-8')))
    names = json.loads((root / 'data/ja-titles.json').read_text(encoding='utf-8'))
    known = {str(i) for i in names['japanese']}
    manual = {str(m['id']): m['title_hint'] for m in json.loads((root / 'data/manual-theatrical.json').read_text(encoding='utf-8')).get('movies', []) if m.get('title_hint')}
    manual.update({str(m['tmdbId']): m['title'] for m in json.loads((root / 'data/best10-manual-additions.json').read_text(encoding='utf-8')).get('films', [])})
    english = json.loads((root / 'data/en-catalog.json').read_text(encoding='utf-8'))['films']
    films = {}
    for film, row in found.items():
        collected = names['films'].get(film) or {}
        title = manual.get(film) or collected.get('title') or next((t for t in row['titles'] if KANA.search(t)), '') \
            or next((t for t in row['titles'] if JA.search(t) and film in known), '') \
            or next((t for t in row['titles'] if LATIN.match(t)), '')
        year = str((english.get(film) or {}).get('year') or row['year'])
        if title and row['poster']:
            films[film] = {'title': title, 'poster': row['poster'], 'year': year, 'votes': row['votes'], 'domestic': row['domestic']}
    return films


def narrow(items, places, parents):
    """Keep the most exact places: "Paris" makes "France" redundant, "Los Angeles" makes "California" redundant."""
    kept = [i for i in items if i in places]
    return [i for i in kept if not (
        any(i in parents.get(other, ()) for other in kept if other != i)
        or places[i]['level'] == COUNTRY and any(places[o]['level'] != COUNTRY and i in places[o]['countries'] for o in kept))]


def build(source, films, min_votes):
    places = {i: p for i, p in ((i, read_place(i, r)) for i, r in source['info'].items()) if p}
    settings = {}
    for film, place in source['pairs']:
        row = films.get(film)
        if row and (row['votes'] >= min_votes or KANA.search(row['title']) and row['votes'] >= 5):
            settings.setdefault(film, []).append(SAME_AS.get(place, place))
    chosen = {f: narrow(items, places, source['parents']) for f, items in settings.items()}
    order = sorted((f for f, items in chosen.items() if items), key=lambda f: (-films[f]['votes'], int(f)))
    index = {f: n for n, f in enumerate(order)}
    at = {}
    for film in order:
        for item in chosen[film]:
            at.setdefault(item, []).append(index[film])
    # Two records for one spot (a city and its metropolitan area) would sit on top of each other.
    merged = {}
    for item, members in at.items():
        p = places[item]
        key = (p['name'], round(p['lat']), round(p['lng']))
        if key in merged:
            merged[key][1].update(members)
        else:
            merged[key] = (p, set(members))
    spread = {}
    for _, members in merged.values():
        for n in members:
            spread[n] = spread.get(n, 0) + 1

    def closeness(place):
        # A film told in one city says more about it than a blockbuster passing through ten; TMDB votes
        # undercount Japanese films, so places in Japan show those first.
        def key(n):
            film = films[order[n]]
            home = 12 if film['domestic'] and 'Q17' in place['countries'] else 1
            return -film['votes'] * home / spread[n] ** 1.5, n
        return key
    rows = [[p['name'], p['en'], p['lat'], p['lng'], p['level'], sorted(m, key=closeness(p))] for p, m in merged.values()]
    rows.sort(key=lambda r: (-len(r[5]), r[0]))
    return rows, [[int(f), films[f]['title'], films[f]['year'], films[f]['poster'], films[f]['votes']] for f in order]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--min-votes', type=int, default=50)
    parser.add_argument('--cache', help='read or write the Wikidata answers here instead of asking again')
    args = parser.parse_args()
    cache = Path(args.cache) if args.cache else None
    if cache and cache.exists():
        source = json.loads(cache.read_text(encoding='utf-8'))
    else:
        source = fetch()
        if cache:
            cache.write_text(json.dumps(source, ensure_ascii=False), encoding='utf-8')
    places, films = build(source, local_films(ROOT), args.min_votes)
    if len(places) < 1000 or len(films) < 5000:
        raise SystemExit(f'Suspiciously small result ({len(places)} places, {len(films)} films); previous snapshot preserved')
    stamp = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    # The pins need only a few posters for each place; the full film list loads after the map is up.
    pins = {'generated_at': stamp, 'source': 'Wikidata P840 (CC0)', 'fields': ['name', 'en', 'lat', 'lng', 'level', 'films'],
            'covers': {str(n): films[n][3] for r in places for n in r[5][:3]}, 'places': places}
    detail = {'generated_at': stamp, 'source': 'TMDB', 'fields': ['id', 'title', 'year', 'poster', 'votes'], 'films': films}
    for name, data in (('movie-map.json', pins), ('movie-map-films.json', detail)):
        (ROOT / 'data' / name).write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    print('wrote', len(places), 'places', len(films), 'films')


if __name__ == '__main__':
    sys.exit(main())
