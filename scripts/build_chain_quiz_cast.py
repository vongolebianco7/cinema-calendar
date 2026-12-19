"""Build the cast snapshot used by the movie chain quiz from the approved TMDB API only.

Reads the most-voted films, keeps the top-billed cast in billing order and resolves
Japanese person names. Rate limited, no scraping. On any failure the previous
snapshot is preserved (the file is written only after everything succeeded).
"""
import argparse
import datetime
import json
import os
import re
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'data/chain-quiz-cast.json'
API = 'https://api.themoviedb.org/3'
JAPANESE = re.compile(r'[ぁ-ゖァ-ヺ\u3400-\u9fff]')
KANA = re.compile(r'[ぁ-ゖァ-ヺ]')
LATIN = re.compile(r'[A-Za-z]')


class Client:
    def __init__(self, key, interval=0.3):
        self.key, self.interval = key, interval
        self.lock, self.last = threading.Lock(), 0.0

    def get(self, endpoint, **params):
        query = urllib.parse.urlencode({'api_key': self.key, 'language': 'ja-JP', **params})
        for attempt in range(5):
            with self.lock:
                wait = self.interval - (time.monotonic() - self.last)
                if wait > 0:
                    time.sleep(wait)
                self.last = time.monotonic()
            try:
                with urllib.request.urlopen(f'{API}{endpoint}?{query}', timeout=30) as response:
                    return json.load(response)
            except urllib.error.HTTPError as error:
                if error.code == 429:
                    time.sleep(int(error.headers.get('Retry-After', '5')) + 1)
                    continue
                if error.code in (500, 502, 503, 504):
                    time.sleep(2 ** attempt)
                    continue
                raise
        raise RuntimeError(f'TMDB request failed: {endpoint}')


def japanese_name(profile):
    """Japanese display name or None. Latin-only names are never shown."""
    name = (profile.get('name') or '').strip()
    if JAPANESE.search(name) and not LATIN.search(name):
        return name
    for candidate in profile.get('also_known_as', []):
        candidate = (candidate or '').strip()
        if KANA.search(candidate) and not LATIN.search(candidate):
            return candidate
    return None


def discover_films(client, count):
    films, page = [], 1
    while len(films) < count and page <= 500:
        data = client.get('/discover/movie', sort_by='vote_count.desc', include_adult='false', page=page)
        for item in data.get('results', []):
            if not item.get('poster_path') or not item.get('title'):
                continue
            year = int(item['release_date'][:4]) if item.get('release_date') else None
            films.append({'id': item['id'], 'title': item['title'], 'year': year,
                          'poster': item['poster_path'], 'votes': item.get('vote_count', 0)})
        if page >= data.get('total_pages', 1):
            break
        page += 1
    return films[:count]


def build(client, count, top):
    films = discover_films(client, count)
    print('films', len(films), flush=True)
    billing = {}
    for index, film in enumerate(films):
        credits = client.get(f"/movie/{film['id']}/credits")
        cast = [p for p in credits.get('cast', []) if p.get('known_for_department') == 'Acting']
        cast.sort(key=lambda p: p.get('order', 999))
        billing[film['id']] = [p['id'] for p in cast[:top]]
        if index % 100 == 0:
            print('credits', index, flush=True)
    appearances = {}
    for ids in billing.values():
        for person in ids:
            appearances[person] = appearances.get(person, 0) + 1
    # People who appear once can never connect two films, so they are skipped.
    candidates = sorted(p for p, n in appearances.items() if n >= 2)
    print('people to name', len(candidates), flush=True)
    people = {}
    for index, person in enumerate(candidates):
        name = japanese_name(client.get(f'/person/{person}'))
        if name:
            people[str(person)] = name
        if index % 200 == 0:
            print('people', index, flush=True)
    result = []
    for film in films:
        cast = [str(p) for p in billing[film['id']] if str(p) in people]
        if len(cast) >= 2:
            result.append({**film, 'cast': cast})
    return result, people


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--films', type=int, default=1500)
    parser.add_argument('--top', type=int, default=6, help='top-billed cast kept per film')
    args = parser.parse_args()
    key = os.environ.get('TMDB_API_KEY')
    if not key:
        raise SystemExit('TMDB_API_KEY is required; previous snapshot preserved')
    films, people = build(Client(key), args.films, args.top)
    if len(films) < 200 or len(people) < 500:
        raise SystemExit(f'Suspiciously small result ({len(films)} films, {len(people)} people); previous snapshot preserved')
    used = {p for film in films for p in film['cast']}
    snapshot = {
        'generated_at': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
        'source': 'tmdb',
        'top_billed': args.top,
        'films': films,
        'people': {p: n for p, n in people.items() if p in used},
    }
    OUT.write_text(json.dumps(snapshot, ensure_ascii=False, separators=(',', ':')) + '\n')
    print('wrote', OUT, len(films), 'films', len(snapshot['people']), 'people')


if __name__ == '__main__':
    sys.exit(main())
