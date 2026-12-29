"""Add films whose TMDB overview says plainly where they are set.

Usage: python scripts/add_place_sentences.py settings.json   (after add_place_keywords.py)
Only wording that names the setting counts: "set in Paris", "takes place in rural Bavaria", "In 1940s Naples, a boy ...",
"the streets of Mumbai", "Tokyo, 1964." A place that is merely mentioned (a trip, a birthplace, a company) is not taken.
The overviews are read and thrown away; only the film number and the place are kept. Approved TMDB API, rate limited.
"""
import calendar
import collections
import concurrent.futures
import datetime
import json
import math
import os
import random
import re
import sys
import unicodedata
from pathlib import Path

from add_place_keywords import OTHER_NAMES, WORDS, plain, tmdb
from build_movie_settings import qid, read_place

# English words and common first names or surnames that are also places on the map.
NOT_ALONE = WORDS | set("""nice reading bath hope mobile orange bend buffalo eden phoenix providence sandwich ripley lincoln jackson houston
austin madison florence sydney victoria charlotte savannah sienna siena chelsea brooklyn paris-texas dallas cheyenne santiago san-juan
alexandria aurora hamilton wellington washington columbia columbus lancaster burlington chester carson marion salem troy corona medina
sparta victory liberty independence concord union normal surprise battle rugby eton ascot derby york essex kent warren franklin clinton
vienna-virginia ale split tours nancy como angers male lucknow bari bologna cork limerick tyre sidon paradise hell mercury gary cody casper
marshall montgomery tyler logan lawrence windsor stafford stanley preston ashford milton newton burton kingston lewis harris barra iona
holland montana dakota india-rose israel petra maya ithaca ajax delphi cleveland rochester trenton camden bristol dover brandon brest
macon beaufort corinth carthage memphis cairo-illinois""".split())
STILL_FINE = {'houston', 'sydney', 'florence', 'brooklyn', 'dallas', 'vienna', 'bologna', 'israel', 'memphis', 'montana', 'siena', 'columbus', 'bristol', 'phoenix', 'cleveland', 'austin', 'savannah', 'buffalo', 'lucknow'}
FILLER = r"(?:(?:the|a|an|late|early|mid|present[- ]day|modern[- ]day|modern|contemporary|old|ancient|medieval|colonial|victorian|edwardian|elizabethan|post[- ]war|pre[- ]war|wartime|war[- ]torn|occupied|nazi[- ]occupied|german[- ]occupied|fascist|communist|soviet|imperial|futuristic|dystopian|rural|urban|small|remote|sunny|snowy|northern|southern|eastern|western|central|upper|lower|inner|downtown|north|south|east|west|near[- ]future|city|town|village|slums?|streets?|suburbs?|outskirts|heart|hills|mountains|countryside|province|district|neighbou?rhood|port|coast|island|and|of|in|on|\d{4}s?|\d{2}s|\d{1,2}(?:st|nd|rd|th)[- ]century)[ -]+){0,7}"


def patterns(names):
    place = '(?P<p>' + '|'.join(re.escape(n) for n in sorted(names, key=len, reverse=True)) + r")(?:['’]s(?: [A-Z]\w+){1,3})?(?![\w'’-])(?P<after>, [A-Z][\w .]+?(?=[,.;:!?)]|$| in | during | where | when ))?"
    verbs = r'(?:[Ss]et|[Tt]akes place|[Tt]ook place|[Uu]nfolds|[Tt]aking place)'
    return [re.compile(verbs + r' (?:in|on|at|against|amid|entirely in|mostly in|primarily in) ' + FILLER + place),
            re.compile(r'(?:^|[.!?…"”] )(?:In|On) ' + FILLER + place + r'(?=,| (?:in|during|of|at) (?:the )?(?:\d|early|late|mid|year|summer|winter|spring|autumn|World))'),
            re.compile(r'\b(?:streets|suburbs|outskirts|slums|city|town|village|island|port|underworld|backstreets|underbelly|heart) of ' + place),
            re.compile(r'(?:^|[.!?…"”] )' + place + r'(?=,? (?:in )?(?:the )?(?:\d{4}|1\d{2}0s|early \d|late \d|summer|winter|spring|autumn))')]


def catalogue(source):
    """{written name: [places]} and {place: the names it may be followed by}."""
    info, places = source['info'], {i: p for i, p in ((i, read_place(i, r)) for i, r in source['info'].items()) if p}
    names, around = collections.defaultdict(list), {}
    for item, place in places.items():
        name = place['en']
        if not re.fullmatch(r"[A-Z][A-Za-z\u00c0-\u024f'. -]{2,}", name):
            continue
        outer = {info[a]['en'] for a in source['parents'].get(item, ()) if a in info and info[a]['en']} | {info[qid(c)]['en'] for c in info[item]['countries'].split() if qid(c) in info and info[qid(c)]['en']}
        around[item] = {plain(o) for o in outer} | {n for o in outer for n in OTHER_NAMES.get(o, ())}
        bare = ''.join(c for c in unicodedata.normalize('NFD', name) if not unicodedata.combining(c))
        for written in {name, bare, {'New York City': 'New York', 'United Kingdom': 'Britain', "People's Republic of China": 'China'}.get(name, name)}:
            names[written].append(item)
    return names, around, {i: (p['lat'], p['lng'], p['level'] / 10) for i, p in places.items()}


def reader(source):
    names, around, where = catalogue(source)
    rules = patterns(names)

    def read(text):
        found = {}
        for rule in rules:
            for m in rule.finditer(text):
                # "the Moscow International Film Festival" is not Moscow, and an invented Verona is not Verona.
                if re.match(r' [A-Z]', text[m.end():]) or 'fictional' in text[max(0, m.start() - 50):m.end()] or m[0].startswith(('took place at', 'takes place at', 'taking place at')):
                    continue
                owners, after = names[m['p']], plain((m['after'] or '')[2:])
                known = [i for i in owners if after and after in around[i]]
                if known:
                    owners = known
                elif len(owners) > 1 and all(math.dist(where[owners[0]], where[i]) < 3 for i in owners):
                    owners = sorted(owners, key=lambda i: -where[i][2])  # New York, the city, lies in New York, the state
                elif len(owners) > 1:
                    continue
                elif plain(m['p']) in NOT_ALONE - STILL_FINE:
                    continue
                elif after and any(after in names_after for names_after in OTHER_STATES):
                    continue  # "Paris, Texas" is not Paris
                found.setdefault(owners[0], text[max(0, m.start() - 30):m.end() + 30].replace('\n', ' '))
        return found
    return read


OTHER_STATES = [{s.strip() for s in """alabama, alaska, arizona, arkansas, california, colorado, connecticut, delaware, florida, georgia, idaho, illinois, indiana,
iowa, kansas, kentucky, louisiana, maine, maryland, massachusetts, michigan, minnesota, mississippi, missouri, montana, nebraska, nevada, new hampshire, new jersey,
new mexico, new york, north carolina, north dakota, ohio, oklahoma, oregon, pennsylvania, rhode island, south carolina, south dakota, tennessee, texas, utah, vermont,
virginia, washington, west virginia, wisconsin, wyoming, ontario, ohio""".replace('\n', ' ').split(',')}]


def spans():
    """Date windows, narrow enough for TMDB's limit of 500 pages each."""
    today = datetime.date.today()
    yield '1900-01-01', '1929-12-31'
    for year in range(1930, 1990):
        yield f'{year}-01-01', f'{year}-06-30'
        yield f'{year}-07-01', f'{year}-12-31'
    for year in range(1990, today.year + 1):
        for month in range(1, 13):
            yield f'{year}-{month:02}-01', f'{year}-{month:02}-{calendar.monthrange(year, month)[1]:02}'


def main():
    key = os.environ.get('TMDB_API_KEY')
    if not key:
        raise SystemExit('TMDB_API_KEY is required')
    path = Path(sys.argv[1])
    source = json.loads(path.read_text(encoding='utf-8'))
    read = reader(source)

    def ask(first, last, page):
        return tmdb('discover/movie', key, language='en-US', without_genres=99, include_adult='false', include_video='false', sort_by='popularity.desc', page=page,
                    **{'primary_release_date.gte': first, 'primary_release_date.lte': last, 'with_runtime.gte': 41})

    def rows(answer):
        return [(str(r['id']), place, words) for r in answer.get('results', ()) if r.get('poster_path') and r.get('overview') for place, words in read(r['overview']).items()]

    windows, pages, found = list(spans()), [], []
    with concurrent.futures.ThreadPoolExecutor(24) as pool:
        for (first, last), answer in zip(windows, pool.map(lambda w: ask(*w, 1), windows)):
            found += rows(answer)
            total = answer.get('total_pages', 1)
            if total > 500:
                print('window cut at 500 pages:', first, total, flush=True)
            pages += [(first, last, p) for p in range(2, min(500, total) + 1)]
        print('pages to read:', len(pages), flush=True)
        for n, part in enumerate(pool.map(lambda p: rows(ask(*p)), pages)):
            found += part
            if n % 5000 == 0:
                print(n, 'pages,', len(found), 'settings read', flush=True)
    before = {f for f, _ in source['pairs']}
    # What an encyclopaedia or a tag already says about a film is more exact than its overview.
    new = [r for r in found if r[0] not in before]
    source['pairs'] = sorted({tuple(p) for p in source['pairs']} | {(f, p) for f, p, _ in new})
    path.write_text(json.dumps(source, ensure_ascii=False), encoding='utf-8')
    counts = collections.Counter(source['info'][p]['en'] for _, p, _ in new)
    print('most read:', counts.most_common(150))
    random.seed(1)
    for film, place, words in random.sample(new, min(150, len(new))):
        print('CHECK', film, source['info'][place]['en'], '|', words)
    print('films with a setting:', len(before), '->', len({f for f, _ in source['pairs']}))


if __name__ == '__main__':
    main()
