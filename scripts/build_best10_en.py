"""Fetch English titles, release years and posters for My Best 10 films from the approved TMDB API only.

Covers every film the Japanese My Best 10 can offer. Films already fetched are skipped unless --refresh is given.
Rate limited, no scraping. The file is written only after the run succeeds, so a failure keeps the previous one.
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
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'data/best10-en.json'
API = 'https://api.themoviedb.org/3'
POSTER = re.compile(r'^/[\w-]+\.(?:jpg|jpeg|png|webp)$', re.I)
NOT_LATIN = re.compile(r'[^\x00-\u024f\u1e00-\u1eff\u2010-\u2030\u2150-\u218f]')


class Client:
    def __init__(self, key, interval=0.05):
        self.key, self.interval = key, interval
        self.lock, self.last = threading.Lock(), 0.0

    def query(self):
        return urllib.parse.urlencode({'api_key': self.key, 'language': 'en-US'})

    def movie(self, movie_id):
        query = self.query()
        for attempt in range(6):
            with self.lock:
                wait = self.interval - (time.monotonic() - self.last)
                if wait > 0:
                    time.sleep(wait)
                self.last = time.monotonic()
            try:
                with urllib.request.urlopen(f'{API}/movie/{movie_id}?{query}', timeout=30) as response:
                    return json.load(response)
            except urllib.error.HTTPError as error:
                if error.code == 404:
                    return None
                if error.code == 429:
                    time.sleep(int(error.headers.get('Retry-After', '5')) + 1)
                elif error.code in (500, 502, 503, 504):
                    time.sleep(2 ** attempt)
                else:
                    # The URL holds the key: report the status only.
                    raise RuntimeError(f'TMDB returned HTTP {error.code} for movie {movie_id}') from None
            except (urllib.error.URLError, TimeoutError):
                time.sleep(2 ** attempt)
        raise RuntimeError(f'TMDB request failed for movie {movie_id}')


def film_ids(root=ROOT):
    ids = set()
    files = [root / 'data/movies.json', root / 'data/best10-manual-additions.json', *sorted((root / 'data/best10-candidates').glob('*.json'))]
    for path in files:
        data = json.loads(path.read_text(encoding='utf-8'))
        for film in data.get('films') or data.get('movies') or []:
            value = str(film.get('tmdbId') or film.get('tmdb_id') or film.get('id') or '')
            if value.isdigit() and int(value) > 0:
                ids.add(str(int(value)))
    return sorted(ids, key=int)


def entry(movie_id, detail):
    """English facts for one film; a title that is not in Latin letters means TMDB has no English one."""
    if not detail or str(detail.get('id')) != str(movie_id):
        return {}
    row, title = {}, str(detail.get('title') or '').strip()
    if title and not NOT_LATIN.search(title):
        row['title'] = title
    year = str(detail.get('release_date') or '')[:4]
    if re.fullmatch(r'\d{4}', year):
        row['year'] = year
    if POSTER.match(str(detail.get('poster_path') or '')):
        row['poster'] = detail['poster_path']
    return row


def pinned_entries(root=ROOT):
    """Hand-added works whose approved poster differs from TMDB's default one (keep_poster)."""
    rows = json.loads((root / 'data/best10-manual-additions.json').read_text(encoding='utf-8')).get('films', [])
    return {str(r['tmdbId']): {'year': str(r['year']), 'poster': '/' + r['poster'].rsplit('/', 1)[-1]} for r in rows if r.get('keep_poster')}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--refresh', action='store_true', help='fetch every film again')
    args = parser.parse_args()
    key = os.environ.get('TMDB_API_KEY', '').strip()
    if not key:
        sys.exit('TMDB_API_KEY is not configured')
    known = {} if args.refresh or not OUT.exists() else json.loads(OUT.read_text(encoding='utf-8')).get('films', {})
    ids = film_ids()
    wanted = [i for i in ids if i not in known]
    client = Client(key)
    with ThreadPoolExecutor(max_workers=8) as pool:
        fetched = dict(zip(wanted, pool.map(lambda i: entry(i, client.movie(i)), wanted)))
    pinned = pinned_entries()
    films = {i: pinned.get(i) or known.get(i) or fetched.get(i) or {} for i in ids}
    titled = sum('title' in row for row in films.values())
    if wanted and titled < len(films) * 0.5:
        sys.exit(f'Only {titled} of {len(films)} films have an English title; keeping the previous file')
    payload = {'generated_at': datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'), 'source': 'TMDB movie details (en-US)', 'films': films}
    body = json.dumps(payload, ensure_ascii=False, separators=(',', ':')).replace('},"', '},\n"')
    OUT.write_text(body + '\n', encoding='utf-8')
    print(f'{len(films)} films, {len(wanted)} fetched, {titled} with an English title')


if __name__ == '__main__':
    main()
