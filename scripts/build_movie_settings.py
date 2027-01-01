"""Build the story-setting map (data/movie-map*.json) from Wikidata, Wikipedia and the local film data.

Two kinds of source say where a story takes place (not where it was filmed): Wikidata's "narrative location" (P840, CC0)
and Wikipedia's categories: "◯◯を舞台とした映画作品" in Japanese, "Films set in ◯◯" in English and the same
categories in the languages linked to them (CC BY-SA 4.0). Only the fact
"film X is listed under place Y" is taken from Wikipedia, never article text. See COMPLIANCE.md.
Nothing is guessed. Fictional places, other planets, continents and oceans are left out, and a film that
is only recorded as "Japan" stays a country-level entry instead of getting an exact-looking pin. A town without a
Japanese name is shown as the city or region that contains it.
On any failure the previous snapshot is kept: files are written only after everything succeeded.
"""
import argparse
import csv
import datetime
import io
import json
import math
import re
import shutil
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

from adult_films import adult_films

ROOT = Path(__file__).resolve().parents[1]
WIKIDATA = 'https://query.wikidata.org/sparql'
AGENT = 'CinelvaSettingBot/1.0 (https://cinelva.app/credits; https://github.com/vongolebianco7/cinema-calendar)'
JA = re.compile('[ぁ-ゖァ-ヺ\u3400-\u9fff]')
LATIN = re.compile(r'^[\x20-\x7e\u00a0-\u024f\u2010-\u2030\u2150-\u218f]+$')
KANA = re.compile('[ぁ-ゖァ-ヺ]')
POSTER = re.compile(r'(/[A-Za-z0-9_-]+\.(?:jpg|png|webp))$')
SKIP_FILES = {'en-catalog.json', 'en-crew.json', 'best10-en.json', 'tv.json', 'movie-map.json', 'movie-map-extra.json', 'movie-map-ids.json', 'movie-map-covers.json', 'movie-map-services.json', 'movie-map-ja.json', 'movie-map-en.json', 'movie-map-order.json', 'movie-map-mentions.json', 'movie-map-adult.json'}
# The films are stored by popularity in files of this many, so a visitor loads only what is on screen.
PART = 250  # films in one file
TITLES = 8000  # titles in one file of the search
SHOWN = 36  # films that come complete with their place
WELL_KNOWN = 2000  # votes from which a film is known by its original title too
BY_FILM = 512  # files that say where a film is set, for the film's own page
FIRST_SIGNS = 150  # places whose posters come with the map itself
HAND = 5  # posters a town holds when it is not chosen; all of them arrive together
# Films a place carries itself; the rest of its list is a file of its own.
TOP = 6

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
# Categories about an age or an organisation, not a spot.
LEFT_NAMES = {'江戸時代', '連邦捜査局', '北欧', '元', '殷', '西夏'}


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


# Japanese Wikipedia: prefectures, cities, wards, regions and countries have a category of films set there.
CATEGORY_ROOTS = ['日本を舞台とした映画作品 (都道府県別)', '日本の各都市を舞台とした映画作品', '日本を舞台とした映画作品 (地域別)',
                  '東京都各区を舞台とした映画作品', '東京を舞台とした映画作品 (地域別)',
                  '各都市を舞台とした映画作品', '各国を舞台とした映画作品', '特定の地域を舞台とした映画作品', '島を舞台とした映画作品']
CATEGORY = re.compile(r'^Category:(.+?)を舞台とした(?:日本の|アニメ|実写)*映画(?:作品)?$')
GENERIC_WARDS = {'中央区', '港区', '北区', '南区', '西区', '東区', '中区'}
# Category wording -> the article's own name.
PAGE_NAMES = {'東京': '東京都', '中国': '中華人民共和国', '韓国': '大韓民国', '北朝鮮': '朝鮮民主主義人民共和国', 'ジョージア': 'ジョージア (国)', 'タイ': 'タイ王国',
              'モンゴル': 'モンゴル国', '重慶': '重慶市', '上海': '上海市', '広州': '広州市', '北京': '北京市', '南京': '南京市', '天津': '天津市', '成都': '成都市',
              '蘇州': '蘇州市', '西安': '西安市', '瀋陽': '瀋陽市', '仏山': '仏山市', 'ハルビン': 'ハルビン市', '京都': '京都市', '安曇野': '安曇野市', '箱根': '箱根町',
              'ハワイ': 'ハワイ州', 'ニューヨーク市': 'ニューヨーク', 'アルカトラズ': 'アルカトラズ島', 'オレゴン州ポートランド': 'ポートランド (オレゴン州)',
              'ミズーリ州カンザスシティ': 'カンザスシティ (ミズーリ州)', 'クリーブランド': 'クリーブランド (オハイオ州)', 'バンクーバー': 'バンクーバー (ブリティッシュコロンビア州)',
              'ハイデラバード': 'ハイデラバード (インド)', '四国地方': '四国', '九州地方': '九州', '大阪市中央区': '中央区 (大阪市)', '大阪市北区': '北区 (大阪市)', '広島市中区': '中区 (広島市)',
              '広島市南区': '南区 (広島市)', '東京都中央区': '中央区 (東京都)', '東京都北区': '北区 (東京都)', '東京都港区': '港区 (東京都)', '甲子園球場': '阪神甲子園球場'}
GROUPING = re.compile(r'別\)$|の各都市を|^Category:(?:各都市|各国|特定の地域|東京都各区|日本|日本各地|島)を')


# A colon also appears in film titles; only these prefixes are Wikipedia namespaces.
CATEGORY_FREE = re.compile(r'^(?!Category:|Template:|Portal:|プロジェクト:|Wikipedia:|ファイル:)')


def read_category(name):
    """Page and subcategory names in one category, through the Query Service's own MediaWiki API bridge."""
    rows = sparql(f'''SELECT ?title WHERE {{ SERVICE wikibase:mwapi {{ bd:serviceParam wikibase:api "Generator"; wikibase:endpoint "ja.wikipedia.org";
 mwapi:generator "categorymembers"; mwapi:gcmtitle "{name}"; mwapi:gcmtype "page|subcat"; mwapi:gcmlimit "max". ?title wikibase:apiOutput mwapi:title. }} }}''')
    return [r['title'] for r in rows]


def fetch_categories(limit=600):
    """One category at a time with a pause, as the API etiquette asks."""
    todo, seen = ['Category:' + r for r in CATEGORY_ROOTS], {}
    while todo and len(seen) < limit:
        name = todo.pop(0)
        if name in seen:
            continue
        seen[name] = read_category(name)
        todo += [t for t in seen[name] if t.startswith('Category:') and 'を舞台とした' in t and '映画' in t]
        time.sleep(1)
    return seen


def listed_settings(categories):
    """[(article name, place name)] for every article listed under a place."""
    found = set()
    for name, members in categories.items():
        place = CATEGORY.match(name)
        if place and not GROUPING.search(name):
            found |= {(title, place[1]) for title in members if CATEGORY_FREE.match(title)}
    return sorted(found)


def by_page(names, size, tail):
    """{Japanese Wikipedia page name: value}, asked in batches. `tail` binds ?v from the page's item ?i."""
    found, names = {}, sorted(names)
    for start in range(0, len(names), size):
        values = ' '.join(json.dumps(n, ensure_ascii=False) + '@ja' for n in names[start:start + size])
        for r in sparql(f'SELECT ?n ?v WHERE {{ VALUES ?n {{ {values} }} ?page schema:name ?n; schema:isPartOf <https://ja.wikipedia.org/>; schema:about ?i. {tail} }}'):
            found.setdefault(r['n'], qid(r['v']))
        time.sleep(1.5)
    return found


def resolve_listed(settings):
    """Turns article names into TMDB ids and place names into Wikidata items."""
    alias = PAGE_NAMES
    films = by_page({t for t, _ in settings}, 150, '?i wdt:P4947 ?v')
    places = by_page({alias.get(n, n) for _, n in settings}, 100, '?i wdt:P625 ?c. BIND(?i AS ?v)')
    names = {n for _, n in settings}
    print('listed:', len(settings), 'rows,', len(films), 'of', len({t for t, _ in settings}), 'articles with a TMDB id; unknown places:', sorted(n for n in names if alias.get(n, n) not in places)[:80])
    return sorted({(films[t], places[alias.get(n, n)]) for t, n in settings if films.get(t, '').isdigit() and alias.get(n, n) in places})


# The official MediaWiki API, one request at a time, with maxlag, as its etiquette asks.
SET_IN = re.compile(r'^Category:(?:[A-Z][\w-]+ )?[Ff]ilms set (?:in|on|at) (?:the )?(.+)$')
NOT_PLACES = re.compile(r'\b(?:by|\d{3,4}s?|century|centuries|BC|decades?|future|past)\b')
OTHER_WIKIS = ('fr', 'it', 'es', 'de', 'ko', 'pt', 'ru')
MORE_WIKIS = ('zh', 'nl', 'pl', 'sv', 'tr', 'cs', 'uk', 'fa', 'ar', 'hi', 'id', 'da', 'no', 'fi', 'hu', 'he', 'ca', 'ro', 'el', 'vi', 'th', 'sr', 'bn', 'ta')


def wiki(language, **params):
    """Every page of one API answer, continuation included."""
    params = {'action': 'query', 'format': 'json', 'formatversion': '2', 'maxlag': '5', **params}
    more = {}
    while True:
        for attempt in range(7):
            try:
                request = urllib.request.Request(f'https://{language}.wikipedia.org/w/api.php', urllib.parse.urlencode({**params, **more}).encode(), {'User-Agent': AGENT})
                with urllib.request.urlopen(request, timeout=60) as response:
                    answer = json.load(response)
                if 'error' in answer:
                    raise RuntimeError(answer['error'].get('code'))
                break
            except Exception as error:
                print('retry', language, repr(error)[:100], flush=True)
                time.sleep(5 * (attempt + 1))
        else:
            raise SystemExit(f'{language}.wikipedia.org did not answer; previous snapshot preserved')
        time.sleep(.1)
        yield answer.get('query', {})
        if 'continue' not in answer:
            return
        more = answer['continue']


def items_of(language, titles):
    """{title as asked: Wikidata item}, redirects followed."""
    found, titles = {}, sorted(titles)
    for start in range(0, len(titles), 50):
        asked = titles[start:start + 50]
        moved, items = {}, {}
        for part in wiki(language, titles='|'.join(asked), redirects='1', prop='pageprops', ppprop='wikibase_item'):
            moved.update({m['from']: m['to'] for kind in ('normalized', 'redirects') for m in part.get(kind, ())})
            items.update({p['title']: p['pageprops']['wikibase_item'] for p in part.get('pages', ()) if p.get('pageprops', {}).get('wikibase_item')})
        for title in asked:
            end = title
            for _ in range(4):
                end = moved.get(end, end)
            if end in items:
                found[title] = items[end]
    return found


def members_of(language, categories):
    """[(film item, place item)] for {category: place}."""
    found = set()
    for n, (category, place) in enumerate(sorted(categories.items())):
        for part in wiki(language, generator='categorymembers', gcmtitle=category, gcmtype='page', gcmnamespace='0', gcmlimit='500', prop='pageprops', ppprop='wikibase_item'):
            found |= {(p['pageprops']['wikibase_item'], place) for p in part.get('pages', ()) if p.get('pageprops', {}).get('wikibase_item')}
        if n % 1000 == 0:
            print(language, n, 'of', len(categories), 'categories,', len(found), 'rows', flush=True)
    return found


def fetch_wikipedias(others_wanted=OTHER_WIKIS + MORE_WIKIS, english_too=True):
    """[(tmdb id, place item)] from "Films set in ◯◯" in English and the matching categories of other languages."""
    names = {c['category'] for start in ('in ', 'on ', 'at ') for part in wiki('en', list='allcategories', acprefix='Films set ' + start, acmin='1', aclimit='500') for c in part['allcategories']}
    places = {}
    for name in names:
        match = SET_IN.match('Category:' + name)
        if match and not NOT_PLACES.search(match[1]):
            places['Category:' + name] = match[1][0].upper() + match[1][1:]
    where = items_of('en', set(places.values()))
    on_earth = set()
    ids = sorted(set(where.values()))
    for start in range(0, len(ids), 300):
        on_earth |= {qid(r['p']) for r in sparql('SELECT DISTINCT ?p WHERE { VALUES ?p { ' + ' '.join('wd:' + i for i in ids[start:start + 300]) + ' } ?p wdt:P625 ?c }')}
        time.sleep(1.5)
    english = {c: where[n] for c, n in places.items() if where.get(n) in on_earth}
    print('English categories:', len(names), 'read as places:', len(places), 'on the map:', len(english), flush=True)
    linked, others = items_of('en', set(english)), {}
    by_item = {item: english[c] for c, item in linked.items()}
    ids = sorted(by_item)
    for start in range(0, len(ids), 200):
        values = ' '.join('wd:' + i for i in ids[start:start + 200])
        sites = ' '.join(f'<https://{x}.wikipedia.org/>' for x in others_wanted)
        for r in sparql(f'SELECT ?c ?n ?s WHERE {{ VALUES ?c {{ {values} }} VALUES ?s {{ {sites} }} ?page schema:about ?c; schema:isPartOf ?s; schema:name ?n }}'):
            others.setdefault(r['s'].split('//')[1].split('.')[0], {})[r['n']] = by_item[qid(r['c'])]
        time.sleep(1.5)
    print('other languages:', {k: len(v) for k, v in others.items()}, flush=True)
    # One wiki after the other: the API etiquette asks for requests in series.
    rows = set().union(*(members_of(*x) for x in [*([('en', english)] if english_too else ()), *sorted(others.items())]))
    films, ids = {}, sorted({f for f, _ in rows})
    for start in range(0, len(ids), 400):
        for r in sparql('SELECT ?i ?t WHERE { VALUES ?i { ' + ' '.join('wd:' + i for i in ids[start:start + 400]) + ' } ?i wdt:P4947 ?t }'):
            if r['t'].isdigit():
                films.setdefault(qid(r['i']), r['t'])
        time.sleep(1)
    print('Wikipedia rows:', len(rows), 'articles:', len(ids), 'with a TMDB id:', len(films), flush=True)
    return sorted({(films[f], p) for f, p in rows if f in films})


def fetch(categories=None):
    rows = sparql('SELECT ?tmdb ?place WHERE { ?item wdt:P4947 ?tmdb; wdt:P840 ?place }')
    pairs = sorted({(r['tmdb'], qid(r['place'])) for r in rows if '/entity/Q' in r['place'] and r['tmdb'].isdigit()})
    listed = resolve_listed(listed_settings(categories or fetch_categories()))
    known = len({f for f, _ in pairs + listed})
    pairs = sorted(set(pairs) | set(listed) | set(fetch_wikipedias()))
    print('films with a setting:', known, '->', len({f for f, _ in pairs}), flush=True)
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
    if re.fullmatch(r'\d+区', name) and (row['en'] or '').endswith('of Paris'):
        name = 'パリ' + name
    if name == '5区' and row['en'] == 'District 5' and 'Q881' in row['countries']:
        name = 'ホーチミン市5区'
    if item in LEFT_OUT or name in LEFT_NAMES or FORMER_STATE in types and item not in KEPT_FORMER | REGION_ITEMS or not point or types & (TOO_WIDE_TYPES | FICTION_TYPES) and item not in CITY_ITEMS or not JA.search(name):
        return None
    return {'name': name, 'en': row['en'] or name, 'lng': round(float(point[1]), 4), 'lat': round(float(point[2]), 4),
            'level': level_of(item, types), 'countries': {qid(c) for c in row['countries'].split()}}


# Wrestling and fight nights are filed as films; overviews that were read wrongly.
SHOWS = re.compile(r'\b(?:NJPW|WWE|WWF|WCW|UFC|TNA|ROH|AEW|ECW|WrestleMania|SummerSlam|Royal Rumble|Wrestle Kingdom)\b')
# Japanese promotions. Films called "Stardom" or "Marigold" exist: a show always carries a year or a day as well.
SHOWS_JAPAN = re.compile(r'(?i:\b(?:stardom|marigold)\b.*\d)|スターダム旗揚げ|ゴッデス・オブ・スターダム|スターライト・キッド デビュー|GRAND QUEENDOM'
                         r'|\bNEW BLOOD \d|\b(?:TJPW|GCW)\b|DDT Judgement|HYBRID PERFORMER 20\d\d|東京女子プロレス|センダイガールズプロレス')
MISREAD = {'1152243', '1310292', '1827626', '73463', '1507302', '477391', '723612'}


def is_show(title):
    return bool(SHOWS.search(title) or SHOWS_JAPAN.search(title))


def container(item, source, places):
    """The smallest shown city or region around a place that has no Japanese name of its own."""
    row = source['info'].get(item)
    if not row or item in LEFT_OUT or JA.search(row['ja'] or '') or {qid(t) for t in row['types'].split()} & (TOO_WIDE_TYPES | FICTION_TYPES | {FORMER_STATE}):
        return None
    around = [a for a in source['parents'].get(item, ()) if a in places] or [qid(c) for c in row['countries'].split() if qid(c) in places]
    # The one that lies inside the others.
    return min(around, key=lambda a: (-places[a]['level'], -len(source['parents'].get(a, ())), a), default=None)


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
        if path.name not in SKIP_FILES and path.parent.name not in ('movie-map-films', 'movie-map-places', 'movie-map-titles', 'movie-map-by-film', 'movie-map-eras'):
            walk(json.loads(path.read_text(encoding='utf-8')))
    # Films nobody lists elsewhere on the site yet; collected from TMDB by fetch_movie_map_films.py.
    extra = root / 'data/movie-map-extra.json'
    for film, (title, year, poster, votes, domestic) in (json.loads(extra.read_text(encoding='utf-8'))['films'] if extra.exists() else {}).items():
        found.setdefault(film, {'titles': [title], 'poster': poster, 'year': year, 'votes': votes, 'domestic': bool(domestic)})
    names = json.loads((root / 'data/ja-titles.json').read_text(encoding='utf-8'))
    known = {str(i) for i in names['japanese']}
    manual = {str(m['id']): m['title_hint'] for m in json.loads((root / 'data/manual-theatrical.json').read_text(encoding='utf-8')).get('movies', []) if m.get('title_hint')}
    manual.update({str(m['tmdbId']): m['title'] for m in json.loads((root / 'data/best10-manual-additions.json').read_text(encoding='utf-8')).get('films', [])})
    english = json.loads((root / 'data/en-catalog.json').read_text(encoding='utf-8'))['films']
    # Collected by add_japanese_titles.py for films whose title is in another language everywhere else.
    more = root / 'data/movie-map-ja.json'
    more = json.loads(more.read_text(encoding='utf-8')) if more.exists() else {}
    japanese, latin = more.get('films', {}), {str(film) for film in more.get('latin', ())}
    films = {}
    for film, row in found.items():
        collected = names['films'].get(film) or {}
        title = manual.get(film) or collected.get('title') or next((t for t in row['titles'] if KANA.search(t)), '') \
            or next((t for t in row['titles'] if JA.search(t) and film in known), '') \
            or next((t for t in row['titles'] if LATIN.match(t)), '')
        if not JA.search(title):
            title = japanese.get(film) or title
        year = str((english.get(film) or {}).get('year') or row['year'])
        if title and row['poster']:
            films[film] = {'title': title, 'poster': row['poster'], 'year': year, 'votes': row['votes'], 'domestic': row['domestic'], 'latin': film in latin}
    return films


def narrow(items, places, parents):
    """Keep the most exact places: "Paris" makes "France" redundant, "Los Angeles" makes "California" redundant."""
    kept = [i for i in items if i in places]
    return [i for i in kept if not (
        any(i in parents.get(other, ()) for other in kept if other != i)
        or places[i]['level'] == COUNTRY and any(places[o]['level'] != COUNTRY and i in places[o]['countries'] for o in kept))]


def build(source, films, min_votes, left_out=frozenset()):
    places = {i: p for i, p in ((i, read_place(i, r)) for i, r in source['info'].items()) if p}
    # 中央区, 港区, 北区… exist in several cities: say which one.
    count = {}
    for p in places.values():
        count[p['name']] = count.get(p['name'], 0) + 1
    for item, p in places.items():
        if p['name'].endswith('区') and p['level'] == CITY and (count[p['name']] > 1 or p['name'] in GENERIC_WARDS):
            city = next((places[a]['name'] for a in source['parents'].get(item, ()) if a in places and places[a]['name'].endswith('市')), '') or \
                ('東京都' if 'Q1490' in source['parents'].get(item, ()) else '')
            p['name'] = city + p['name']
    inside = {i: container(i, source, places) for i in source['info'] if i not in places}
    settings = {}
    for film, place in source['pairs']:
        row = films.get(film)
        if row and is_show(row['title']) or film in MISREAD or int(film) in left_out:
            continue
        place = inside.get(place) or place
        if row and (row['votes'] >= min_votes or JA.search(row['title'])):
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
            home = 40 if film['domestic'] and 'Q17' in place['countries'] else 1
            # Little-known films without a Japanese title are hard to recognise in the list: they come last.
            foreign = not JA.search(film['title']) and not film['domestic'] and not film['latin'] and film['votes'] < WELL_KNOWN
            return foreign, -film['votes'] * home / spread[n] ** 2, n
        return key
    rows = [[p['name'], p['en'], p['lat'], p['lng'], p['level'], sorted(m, key=closeness(p))] for p, m in merged.values()]
    rows.sort(key=lambda r: (-len(r[5]), r[0]))
    return rows, [[int(f), films[f]['title'], films[f]['year'], films[f]['poster'], films[f]['votes']] for f in order]


# Stories told in several parts of Japan whose English article names the region ("Kyushu", "the countryside") and not the prefecture:
# they keep every place. すずめの戸締まり, 秒速5センチメートル, 思い出のマーニー, おもいでぽろぽろ, 浅田家！
ALL_MAIN = {916224, 38142, 242828, 15080, 586393}


def main_settings(numbers):
    """The places a story is mainly set in, out of {place: [mentions in the introduction, mentions in the plot]}.

    The plot decides; the introduction also names where a film was shot or shown, so it only adds weight. A film that lists many
    places visits most of them for a scene: there a place has to stand out more. Without any mention two or three places are
    left as they are, and a longer list is not trusted at all."""
    plots = any(plot for _, plot in numbers.values())
    score = {place: plot + (lead > 0) if plot or not plots else 0 for place, (lead, plot) in numbers.items()}
    top = max(score.values(), default=0)
    if not top:
        return set(numbers) if len(numbers) < 4 else set()
    return {place for place, n in score.items() if n and n > top * (.5 if len(numbers) > 3 else .3)}


def trim(places, films, mentions):
    """Takes films out of the places they only pass through, then the places and films nothing is left of."""
    where = {}
    for i, place in enumerate(places):
        for n in place[5]:
            where.setdefault(n, []).append(i)
    out = set()
    for n, spots in where.items():
        if films[n][0] in ALL_MAIN:
            continue
        numbers = mentions.get(str(films[n][0]))
        # Two places in Japan: a town that the article calls by a made-up name counts as well.
        if len(spots) < 2 or not numbers or len(spots) == 2 and all(24 < places[i][2] < 46 and 122 < places[i][3] < 146 and places[i][4] for i in spots):
            continue
        # Counted by English name; a place added since then has no number yet and stays.
        main = main_settings({places[i][1]: numbers[places[i][1]] for i in spots if places[i][1] in numbers})
        out |= {(i, n) for i in spots if places[i][1] in numbers and places[i][1] not in main}
    left = [[*p[:5], [n for n in p[5] if (i, n) not in out]] for i, p in enumerate(places)]
    kept = sorted({n for p in left for n in p[5]})
    number = {n: k for k, n in enumerate(kept)}
    rows = [[*p[:5], [number[n] for n in p[5]]] for p in left if p[5]]
    rows.sort(key=lambda r: (-len(r[5]), r[0]))
    return rows, [films[n] for n in kept]


def keep_scores(folder, stamp, films):
    """update_map_services.py stores one score per film in the order of the map: put them in the order of the new one."""
    path, ids = folder / 'movie-map-services.json', folder / 'movie-map-ids.json'
    if not path.exists() or not ids.exists():
        return
    data = json.loads(path.read_text(encoding='utf-8'))
    # Scores of any other map would land on the wrong films; the page ignores them until the next collection.
    if data['order'] != json.loads((folder / 'movie-map.json').read_text(encoding='utf-8'))['generated_at']:
        return
    old = dict(zip(json.loads(ids.read_text(encoding='utf-8')), data['scores']))
    data.update(order=stamp, scores=''.join(old.get(film[0], '#') for film in films))
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')


def pack(numbers, top):
    """One character per film: "#" plus a small whole number, skipping the backslash JSON would double."""
    return ''.join(chr(35 + n + (n >= 57)) for n in (max(0, min(top, int(n))) for n in numbers))


def eras(places, films):
    """One file per decade for the filter of the map: the places with films of that decade, how many, the first few of them,
    and the posters of the signs. Everything before 1930 is one file."""
    out = {}
    for index, place in enumerate(places):
        rows = {}
        for n in place[5]:
            year = int(films[n][2] or 0)
            if year:
                rows.setdefault(max(1920, year // 10 * 10), []).append(n)
        for era, numbers in rows.items():
            data = out.setdefault(era, {'places': [], 'covers': {}})
            first = numbers[:TOP] + sorted(set(sorted(numbers)[:TOP]) - set(numbers[:TOP]))
            data['places'].append([index, len(numbers), first])
            data['covers'].update({str(n): films[n][3] for n in first[:HAND] if films[n][3]})
    return {f'movie-map-eras/{era}.json': {'source': 'TMDB', 'fields': ['place', 'films', 'first films'], **data} for era, data in sorted(out.items())}


def write_out(folder, stamp, places, films):
    """Small files, so a visitor reads only what is on screen: the places with a few films each (needed to draw the map), the
    posters of the signs, one file for each place that is opened, the films by popularity, and the titles alone for the search."""
    keep_scores(folder, stamp, films)
    where = [[] for _ in films]
    for index, place in enumerate(places):
        for n in place[5]:
            where[n].append(index)
    record = lambda n: [*films[n][:5], where[n]]
    posters = lambda rows, most: {str(n): films[n][3] for r in rows for n in r[5][:most]}
    fullest = sorted(places, key=lambda r: -len(r[5]))[:FIRST_SIGNS]
    pins = {'generated_at': stamp, 'source': 'Wikidata P840 (CC0); Wikipedia film setting categories (CC BY-SA 4.0); TMDB', 'fields': ['name', 'en', 'lat', 'lng', 'level', 'films', 'most at home here', 'most popular of the others'],
            'count': len(films), 'part': PART, 'titles': TITLES, 'covers': posters(fullest, 2), 'places': [[*r[:5], len(r[5]), r[5][:TOP], sorted(set(sorted(r[5])[:TOP]) - set(r[5][:TOP]))] for r in places]}
    files = {'movie-map.json': pins, 'movie-map-covers.json': posters(places, HAND), 'movie-map-ids.json': [f[0] for f in films],
             # What the other orders of the list need, one character per film: the year (two of them, century and rest) and the votes in quarter powers of two.
             'movie-map-order.json': {'centuries': pack([int(f[2] or 0) // 100 for f in films], 40), 'years': pack([int(f[2] or 0) % 100 for f in films], 99),
                                      'votes': pack([4 * math.log2(f[4] + 1) for f in films], 80)}}
    for n in range(0, len(films), PART):
        files[f'movie-map-films/{n // PART}.json'] = {'source': 'TMDB', 'fields': ['id', 'title', 'year', 'poster', 'votes', 'places'], 'films': [record(k) for k in range(n, min(n + PART, len(films)))]}
    for n in range(0, len(films), TITLES):
        files[f'movie-map-titles/{n // TITLES}.json'] = {'source': 'TMDB', 'titles': [f[1] for f in films[n:n + TITLES]], 'years': [f[2] for f in films[n:n + TITLES]]}
    # The most popular films, which a visitor sees first, come complete, each led by its number. "order" lists all of them,
    # those most at home in the place first.
    files.update({f'movie-map-places/{index}.json': {'source': 'TMDB', 'films': [[n, *record(n)] for n in sorted(r[5])[:SHOWN]], 'order': r[5]} for index, r in enumerate(places)})
    by_film = [{} for _ in range(BY_FILM)]
    for n, film in enumerate(films):
        by_film[film[0] % BY_FILM][film[0]] = [places[i][:2] for i in where[n]]
    files.update({f'movie-map-by-film/{k}.json': {'source': pins['source'], 'films': rows} for k, rows in enumerate(by_film)})
    files.update(eras(places, films))
    for name in ('movie-map-films', 'movie-map-places', 'movie-map-titles', 'movie-map-by-film', 'movie-map-eras'):
        shutil.rmtree(folder / name, ignore_errors=True)
        (folder / name).mkdir()
    for name, data in files.items():
        (folder / name).write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--min-votes', type=int, default=0)
    parser.add_argument('--categories', help='a saved copy of the category listing')
    parser.add_argument('--wanted', help='write the TMDB ids that have a setting but no local title or poster')
    parser.add_argument('--more-wikis', action='store_true', help='add the smaller Wikipedias to a cache collected before they were read')
    parser.add_argument('--every', action='store_true', help='keep every listed place, also those a film only passes through')
    parser.add_argument('--cache', help='read or write the Wikidata answers here instead of asking again')
    args = parser.parse_args()
    cache = Path(args.cache) if args.cache else None
    if cache and cache.exists():
        source = json.loads(cache.read_text(encoding='utf-8'))
    else:
        source = fetch(json.loads(Path(args.categories).read_text(encoding='utf-8')) if args.categories else None)
        if cache:
            cache.write_text(json.dumps(source, ensure_ascii=False), encoding='utf-8')
    if args.more_wikis and not source.get('more_wikis'):
        source['pairs'] = sorted({tuple(p) for p in source['pairs']} | {(f, p) for f, p in fetch_wikipedias(MORE_WIKIS, False) if p in source['info']})
        source['more_wikis'] = True
        if cache:
            cache.write_text(json.dumps(source, ensure_ascii=False), encoding='utf-8')
    local = local_films(ROOT)
    if args.wanted:
        places = {i: p for i, p in ((i, read_place(i, r)) for i, r in source['info'].items()) if p}
        usable = set(places) | {i for i in source['info'] if i not in places and container(i, source, places)}
        wanted = sorted({f for f, p in source['pairs'] if SAME_AS.get(p, p) in usable} - set(local), key=int)
        Path(args.wanted).write_text(json.dumps([int(f) for f in wanted]) + '\n', encoding='utf-8')
        print('wanted from TMDB:', len(wanted))
    adult = adult_films(ROOT / 'data/movie-map-adult.json', lambda film: (local.get(str(film)) or {'votes': 0})['votes'])
    places, films = build(source, local, args.min_votes, adult)
    counted = ROOT / 'data/movie-map-mentions.json'
    if counted.exists() and not args.every:
        before = sum(len(p[5]) for p in places), len(films)
        places, films = trim(places, films, json.loads(counted.read_text(encoding='utf-8'))['films'])
        print('left out', before[0] - sum(len(p[5]) for p in places), 'places a film only passes through and', before[1] - len(films), 'films')
    if len(places) < 1000 or len(films) < 20000:
        raise SystemExit(f'Suspiciously small result ({len(places)} places, {len(films)} films); previous snapshot preserved')
    stamp = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    write_out(ROOT / 'data', stamp, places, films)
    print('wrote', len(places), 'places', len(films), 'films')


if __name__ == '__main__':
    sys.exit(main())
