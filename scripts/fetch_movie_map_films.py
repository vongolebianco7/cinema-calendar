"""Titles and posters for films on the settings map that no other list on the site carries (approved TMDB API).

Usage: python scripts/fetch_movie_map_films.py wanted.json
Keeps films with a poster that have a Japanese title, or enough votes to be recognised by their Latin title.
Rate limited. Films checked before are not asked again; the file is written only when the run succeeds.
"""
import concurrent.futures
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
OUT = ROOT / 'data/movie-map-extra.json'
JA = re.compile('[ぁ-ゖァ-ヺ\u3400-\u9fff]')
LATIN = re.compile(r'^[\x20-\x7e\u00a0-\u024f\u2010-\u2030\u2150-\u218f]+$')
lock, last = threading.Lock(), [0.0]


def movie(film, key, interval=0.05):
    query = urllib.parse.urlencode({'api_key': key, 'language': 'ja-JP', 'append_to_response': 'translations'})
    for attempt in range(6):
        with lock:
            wait = interval - (time.monotonic() - last[0])
            if wait > 0:
                time.sleep(wait)
            last[0] = time.monotonic()
        try:
            with urllib.request.urlopen(f'https://api.themoviedb.org/3/movie/{film}?{query}', timeout=30) as response:
                return json.load(response)
        except urllib.error.HTTPError as error:
            if error.code == 404:
                return None
            if error.code not in (429, 500, 502, 503, 504):
                raise RuntimeError(f'TMDB answered {error.code}') from None
            time.sleep(int(error.headers.get('Retry-After') or 2 ** attempt))
        except (urllib.error.URLError, TimeoutError):
            time.sleep(2 ** attempt)
    raise RuntimeError(f'TMDB did not answer for {film}')


# Votes a film needs to be kept without a Japanese title.
LEAST = 5
# Raise when the rule below changes: films left out by an older rule are then asked for again.
RULE = 3


def keep(row):
    """[title, year, poster, votes, domestic] or None."""
    if not row or row.get('adult') or row.get('video') or not row.get('poster_path') or 0 < (row.get('runtime') or 0) <= 40:
        return None
    title, votes, language = (row.get('title') or '').strip(), int(row.get('vote_count') or 0), row.get('original_language')
    # A Chinese film's own kanji title is not a Japanese title.
    japanese = JA.search(title) and not (language in ('zh', 'cn') and title == row.get('original_title') and not re.search('[ぁ-ヺ]', title))
    if not japanese and not LATIN.match(title):
        # Neither Japanese nor readable letters (한국어, русский…): TMDB's English title, when it has one.
        english = [t['data'].get('title') for t in (row.get('translations') or {}).get('translations', ()) if t.get('iso_639_1') == 'en' and t.get('data')]
        title = next((t.strip() for t in english if t and LATIN.match(t.strip())), '')
    if not title or votes < (1 if japanese else LEAST):
        return None
    return [title, (row.get('release_date') or '')[:4], row['poster_path'], votes, int(language == 'ja')]


def main():
    key = os.environ.get('TMDB_API_KEY')
    if not key:
        raise SystemExit('TMDB_API_KEY is required; previous snapshot preserved')
    old = json.loads(OUT.read_text(encoding='utf-8')) if OUT.exists() else {'films': {}, 'left_out': []}
    if old.get('rule') != RULE:
        old['left_out'] = []
    asked = {int(i) for i in old['films']} | set(old['left_out'])
    todo = [i for i in json.loads(Path(sys.argv[1]).read_text(encoding='utf-8')) if i not in asked]
    films, left = dict(old['films']), set(old['left_out'])
    with concurrent.futures.ThreadPoolExecutor(8) as pool:
        for n, (film, row) in enumerate(zip(todo, pool.map(lambda i: movie(i, key), todo))):
            kept = keep(row)
            if kept:
                films[str(film)] = kept
            else:
                left.add(film)
            if n % 2000 == 0:
                print(n, 'of', len(todo), 'kept', len(films), flush=True)
    stamp = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    OUT.write_text(json.dumps({'generated_at': stamp, 'source': 'TMDB', 'rule': RULE, 'films': dict(sorted(films.items(), key=lambda x: int(x[0]))), 'left_out': sorted(left)},
                              ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    print('kept', len(films), 'left out', len(left))


if __name__ == '__main__':
    main()
