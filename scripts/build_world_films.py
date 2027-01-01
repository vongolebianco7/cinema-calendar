"""Films country by country for the third layer of the globe: in cinemas now, streaming now, and made there (approved TMDB API).

Usage: python scripts/build_world_films.py
Writes data/world-films/{cinema,stream,made}.json:
  films   [TMDB number, Japanese title, year, poster, votes, score, English title, English poster], most popular first
  places  [Japanese name, English name, lat, lng, film numbers for the globe, all film numbers], counted from 0
TMDB's popularity is one number for the whole world, so the same few films lead everywhere. The lists say so honestly: most popular
first. For the poster on the globe a film made in that country goes first, so that countries can be told apart.
Countries and their middles: data/world-lands.json (Natural Earth, public domain).
"""
import concurrent.futures
import datetime
import json
import os
import re
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from adult_films import ALONE, LITTLE_KNOWN, adult_films

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'data/world-films'
JA = re.compile('[ぁ-ゖァ-ヺ\u3400-\u9fff]')
LATIN = re.compile(r'^[\x20-\x7e\u00a0-\u024f\u1e00-\u1eff\u2010-\u2030\u2150-\u218f]+$')
DAYS, LEAST, MOST, LEADS = 60, 4, 40, 8
lock, last = threading.Lock(), [0.0]


def tmdb(path, key, **query):
    url = f'https://api.themoviedb.org/3/{path}?' + urllib.parse.urlencode({'api_key': key, **query})
    for attempt in range(6):
        with lock:
            wait = 0.03 - (time.monotonic() - last[0])
            if wait > 0:
                time.sleep(wait)
            last[0] = time.monotonic()
        try:
            with urllib.request.urlopen(url, timeout=30) as response:
                return json.load(response)
        except urllib.error.HTTPError as error:
            if error.code not in (429, 500, 502, 503, 504):
                raise RuntimeError(f'TMDB answered {error.code} for {path}') from None
            time.sleep(int(error.headers.get('Retry-After') or 2 ** attempt))
        except (urllib.error.URLError, TimeoutError):
            time.sleep(2 ** attempt)
    raise RuntimeError(f'TMDB did not answer for {path}')


def title_of(ja, en):
    """A title a Japanese reader can read: the Japanese one, otherwise the English one; None for other scripts."""
    title = (ja.get('title') or '').strip()
    if JA.search(title) and ja.get('original_language') not in ('zh', 'cn') or JA.search(title) and title != ja.get('original_title'):
        return title
    english = ((en or {}).get('title') or '').strip()
    return english if LATIN.match(english) else title if LATIN.match(title) else None


def questions(land, today):
    """For each view: the questions whose answers make up its list, and the one whose films go first on the globe."""
    since = (today - datetime.timedelta(days=DAYS)).isoformat()
    cinema = {'region': land, 'with_release_type': '2|3', 'release_date.gte': since, 'release_date.lte': today.isoformat()}
    stream = {'watch_region': land, 'with_watch_monetization_types': 'flatrate'}
    made = {'with_origin_country': land}
    popular, known = {'sort_by': 'popularity.desc'}, {'sort_by': 'vote_count.desc'}
    return {
        'cinema': ({**cinema, **made, **popular}, {**cinema, **popular}),
        'stream': ({**stream, **made, **popular}, {**stream, **popular}),
        'made': ({**made, **known}, {**made, **popular}),
    }


def main():
    key = os.environ['TMDB_API_KEY']
    today = datetime.datetime.now(datetime.timezone.utc).date()
    lands = json.loads((ROOT / 'data/world-lands.json').read_text(encoding='utf-8'))
    unwanted = []
    for name in sorted(ALONE | LITTLE_KNOWN):
        unwanted += [str(row['id']) for row in tmdb('search/keyword', key, query=name)['results'] if row['name'].strip().lower() == name]
    common = {'include_adult': 'false', 'include_video': 'false', 'with_runtime.gte': 41, 'without_genres': '99,10770', 'without_keywords': ','.join(unwanted)}
    seen = {}

    def answer(query):
        ja, en = (tmdb('discover/movie', key, language=language, **common, **query)['results'] for language in ('ja-JP', 'en-US'))
        english, found = {row['id']: row for row in en}, []
        for row in ja:
            title = title_of(row, english.get(row['id']))
            if row.get('adult') or not row.get('poster_path') or not title:
                continue
            other = english.get(row['id']) or {}
            seen[row['id']] = {'popularity': row['popularity'], 'votes': row['vote_count'], 'row': [row['id'], title, (row.get('release_date') or '')[:4], row['poster_path'], row['vote_count'],
                               round(row['vote_average'], 1), (other.get('title') or title).strip(), other.get('poster_path') or row['poster_path']]}
            found.append(row['id'])
        return found

    with concurrent.futures.ThreadPoolExecutor(8) as pool:
        jobs = {(view, land[0]): [pool.submit(answer, query) for query in pair] for land in lands for view, pair in questions(land[0], today).items()}
        answers = {k: [job.result() for job in pair] for k, pair in jobs.items()}
    out = adult_films(ROOT / 'data/movie-map-adult.json', lambda film: 0)
    OUT.mkdir(exist_ok=True)
    for view in ('cinema', 'stream', 'made'):
        places = []
        for code, ja, en, lat, lng in lands:
            first, rest = ([film for film in films if film not in out] for films in answers[view, code])
            # A country of which only the films shown everywhere are known says nothing by itself, but it still is an answer.
            films = list(dict.fromkeys(first + rest))[:MOST]
            if len(films) >= LEAST:
                places.append([ja, en, lat, lng, films[:LEADS] if view != 'cinema' else list(dict.fromkeys(first[:3] + rest + first))[:LEADS], films])
        order = sorted({film for place in places for film in place[5]}, key=lambda film: (-seen[film]['popularity'], film))
        number = {film: n for n, film in enumerate(order)}
        for place in places:
            place[4], place[5] = [number[film] for film in place[4]], sorted(number[film] for film in place[5])
        if len(places) < 40:
            raise SystemExit(f'{view}: only {len(places)} countries, the old file stays')
        data = {'generated_at': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), 'source': 'TMDB; watch providers by JustWatch' if view == 'stream' else 'TMDB',
                'films': [seen[film]['row'] for film in order], 'places': places}
        path = OUT / f'{view}.json'
        path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
        print(view, len(places), 'countries', len(order), 'films', path.stat().st_size, 'bytes')


if __name__ == '__main__':
    main()
