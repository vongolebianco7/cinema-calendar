"""Add films that TMDB tags with a place ("paris, france", "monument valley") to the collected settings.

Usage: python scripts/add_place_keywords.py settings.json   (between the collecting and the building step)
A tag counts only when it says plainly which place it is: "town, country", "town, state", the name of a country, or a
name of several words that no other place shares. "nice" or "turkey" alone is never read as a place. Documentaries are left
out: they are about a place rather than set in it. Approved TMDB API, rate limited.
"""
import collections
import concurrent.futures
import json
import os
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from build_movie_settings import qid, read_place

lock, last = threading.Lock(), [0.0]
# Country names that are also words, first names or other places.
WORDS = {'turkey', 'jordan', 'chad', 'georgia', 'guinea', 'mali', 'niger', 'cuba libre', 'china', 'ireland', 'micronesia', 'dominica', 'congo'}
SAFE_WORDS = {'china', 'ireland'}
OTHER_NAMES = {'United Kingdom': ('england', 'united kingdom', 'uk'), 'United States': ('usa', 'united states'), "People's Republic of China": ('china',), 'Russia': ('russia',), 'South Korea': ('south korea',)}


def tmdb(path, key, **params):
    query = urllib.parse.urlencode({'api_key': key, **params})
    for attempt in range(6):
        with lock:
            wait = .05 - (time.monotonic() - last[0])
            if wait > 0:
                time.sleep(wait)
            last[0] = time.monotonic()
        try:
            with urllib.request.urlopen(f'https://api.themoviedb.org/3/{path}?{query}', timeout=30) as response:
                return json.load(response)
        except urllib.error.HTTPError as error:
            if error.code not in (429, 500, 502, 503, 504):
                raise RuntimeError(f'TMDB answered {error.code} for {path}') from None
            time.sleep(int(error.headers.get('Retry-After') or 2 ** attempt))
        except (urllib.error.URLError, TimeoutError):
            time.sleep(2 ** attempt)
    raise RuntimeError(f'TMDB did not answer for {path}')


def plain(name):
    return ' '.join(name.lower().replace('’', "'").split())


def names_of(source):
    """{place: (search word, {tags that mean it})}."""
    info, places = source['info'], {i: p for i, p in ((i, read_place(i, r)) for i, r in source['info'].items()) if p}
    shared = collections.Counter(plain(p['en']) for p in places.values())
    result = {}
    for item, place in places.items():
        name = plain(place['en'])
        if not name.isascii() and not name.replace('-', '').replace(' ', '').isalpha():
            continue
        tags = set()
        if place['level'] == 0:
            tags |= set(OTHER_NAMES.get(place['en'], (name,))) - (WORDS - SAFE_WORDS)
            if place['en'] == 'United Kingdom':
                tags.discard('england')
        else:
            around = {info[a]['en'] for a in source['parents'].get(item, ()) if a in info and info[a]['en']}
            around |= {info[qid(c)]['en'] for c in info[item]['countries'].split() if qid(c) in info and info[qid(c)]['en']}
            for outer in around:
                tags |= {f'{name}, {o}' for o in (plain(outer), *OTHER_NAMES.get(outer, ()))}
            if ' ' in name and shared[name] == 1:
                tags.add(name)
        if tags:
            result[item] = (name, tags)
    return result


def main():
    key = os.environ.get('TMDB_API_KEY')
    if not key:
        raise SystemExit('TMDB_API_KEY is required')
    path = Path(sys.argv[1])
    source = json.loads(path.read_text(encoding='utf-8'))
    wanted = names_of(source)

    def keywords(entry):
        item, (name, tags) = entry
        rows = []
        for page in (1, 2, 3):
            answer = tmdb('search/keyword', key, query=name, page=page)
            rows += answer.get('results', ())
            if page >= answer.get('total_pages', 1):
                break
        return [(item, r['id'], r['name']) for r in rows if plain(r['name']) in tags]

    def films(entry):
        item, keyword, name = entry
        found, page = set(), 1
        while True:
            answer = tmdb('discover/movie', key, with_keywords=keyword, without_genres=99, include_adult='false', page=page, sort_by='vote_count.desc', **{'with_runtime.gte': 41})
            found |= {str(r['id']) for r in answer.get('results', ()) if r.get('poster_path')}
            if page >= min(500, answer.get('total_pages', 1)):
                return item, name, found
            page += 1

    with concurrent.futures.ThreadPoolExecutor(16) as pool:
        tags = [t for found in pool.map(keywords, wanted.items()) for t in found]
        print('places asked:', len(wanted), 'place tags:', len(tags), flush=True)
        before, pairs, sizes = {f for f, _ in source['pairs']}, {tuple(p) for p in source['pairs']}, []
        for item, name, found in pool.map(films, tags):
            pairs |= {(f, item) for f in found}
            sizes.append((len(found), name))
    source['pairs'] = sorted(pairs)
    path.write_text(json.dumps(source, ensure_ascii=False), encoding='utf-8')
    print('largest tags:', sorted(sizes, reverse=True)[:80])
    print('films with a setting:', len(before), '->', len({f for f, _ in pairs}))


if __name__ == '__main__':
    main()
