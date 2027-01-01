"""World gross of films, country by country and year by year, for the third layer of the globe (approved TMDB API).

Usage: python scripts/build_world_boxoffice.py
Writes data/world-boxoffice.json:
  films   [TMDB number, Japanese title, year, poster, votes, score, English title or 0 if it is the same, world gross in million dollars], highest gross first
  places  [Japanese name, English name, lat, lng, film numbers], the films made in that country, counted from 0
The gross is the one TMDB gives for the whole world, in dollars of the time. TMDB has no gross per country, so a country stands for
where a film was made, not where it earned. Countries and their middles: data/world-lands.json (Natural Earth, public domain).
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
from collections import Counter
from pathlib import Path

from adult_films import adult_films

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'data/world-boxoffice.json'
JA = re.compile('[ぁ-ゖァ-ヺ\u3400-\u9fff]')
LATIN = re.compile(r'^[\x20-\x7e\u00a0-\u024f\u1e00-\u1eff\u2010-\u2030\u2150-\u218f]+$')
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


FIRST, PAGES, WORLD_PAGES = 1970, 5, 10
# Less than this is mostly a slip: a gross in millions typed as dollars, or a few screenings only.
LEAST = 100_000
# Films kept for each country and year, and for each country over all years.
OF_YEAR, OF_ALL = 25, 100


def plausible(film, today):
    """A gross far above what a film of that fame can have earned is a slip (a sum in won or rupees typed as dollars). Few people outside China
    and Japan vote for the hits of these countries, and a film of the last months has few votes yet."""
    fresh = film['release_date'] >= (today - datetime.timedelta(days=400)).isoformat()
    each = {'zh': 30_000_000, 'cn': 15_000_000, 'ja': 12_000_000, 'ko': 3_500_000, 'hi': 1_500_000, 'te': 1_500_000, 'ta': 1_500_000}.get(film['original_language'], 900_000)
    if fresh:
        each = max(each, 2_500_000)
    return film['revenue'] <= 20_000_000 or film['vote_count'] >= 4 and film['revenue'] <= each * film['vote_count']


# The country a language points to first, for films made by several countries together.
SPOKEN = {'ja': 'JP', 'ko': 'KR', 'zh': 'CN', 'cn': 'HK', 'fr': 'FR', 'de': 'DE', 'it': 'IT', 'es': 'ES', 'hi': 'IN', 'ta': 'IN', 'te': 'IN', 'ml': 'IN', 'kn': 'IN', 'bn': 'IN', 'mr': 'IN', 'pa': 'IN', 'ru': 'RU', 'da': 'DK', 'sv': 'SE',
          'no': 'NO', 'nb': 'NO', 'fi': 'FI', 'pl': 'PL', 'tr': 'TR', 'th': 'TH', 'nl': 'NL', 'cs': 'CZ', 'hu': 'HU', 'el': 'GR', 'he': 'IL', 'fa': 'IR', 'id': 'ID', 'vi': 'VN', 'tl': 'PH', 'pt': 'BR', 'ro': 'RO', 'uk': 'UA', 'is': 'IS', 'en': 'US'}


def home(film, known):
    """One country per film: its own if there is only one, otherwise the one whose language is spoken in it. A film in English that America
    shares with others counts for the country most of its makers come from, for America when that is a draw."""
    makers = [c['origin_country'] for c in film['production_companies'] if c['origin_country'] in known]
    made = [code for code in film['origin_country'] if code in known] or list(dict.fromkeys(makers))
    spoken = SPOKEN.get(film['original_language'])
    if len(made) < 2:
        return made[0] if made else spoken
    if film['original_language'] == 'en':
        count = Counter(code for code in makers if code in made)
        return max(made, key=lambda code: (count[code], code == 'US'))
    return spoken if spoken in made else made[0]


def main():
    key = os.environ['TMDB_API_KEY']
    today = datetime.datetime.now(datetime.timezone.utc).date()
    lands = json.loads((ROOT / 'data/world-lands.json').read_text(encoding='utf-8'))
    common = {'include_adult': 'false', 'include_video': 'false', 'sort_by': 'revenue.desc', 'without_genres': '99,10770', 'with_runtime.gte': 41, 'primary_release_date.gte': f'{FIRST}-01-01'}
    wanted = set()

    def numbers(pages, **query):
        found = []
        for page in range(1, pages + 1):
            answer = tmdb('discover/movie', key, page=page, **common, **query)
            found += [row['id'] for row in answer['results'] if row.get('poster_path') and not row.get('adult')]
            if page >= answer['total_pages']:
                break
        return found

    with concurrent.futures.ThreadPoolExecutor(8) as pool:
        for found in [job.result() for job in [pool.submit(numbers, PAGES, with_origin_country=land[0]) for land in lands] + [pool.submit(numbers, WORLD_PAGES, primary_release_year=year) for year in range(FIRST, today.year + 1)]]:
            wanted.update(found)
        print(len(wanted), 'films to look up')
        details = list(pool.map(lambda film: tmdb(f'movie/{film}', key, language='ja-JP', append_to_response='translations'), sorted(wanted)))
    out, kept, dropped = adult_films(ROOT / 'data/movie-map-adult.json', lambda film: 0), [], []
    for film in details:
        if film['id'] in out or film.get('adult') or (film.get('revenue') or 0) < LEAST or not film.get('poster_path') or not film.get('release_date'):
            continue
        english = next((t['data'] for t in film['translations']['translations'] if t['iso_639_1'] == 'en' and t['data'].get('title')), {})
        if not english.get('title') and film['original_language'] == 'en':
            english = {'title': film['original_title']}
        title = title_of(film, english)
        if not title:
            continue
        if not plausible(film, today):
            dropped.append((film['revenue'], film['vote_count'], title, film['release_date'][:4], film['origin_country']))
            continue
        film['name'], film['en'] = title, english.get('title') or title
        kept.append(film)
    print('implausible', len(dropped), sorted(dropped, reverse=True)[:40])
    kept.sort(key=lambda film: (-film['revenue'], film['id']))
    known = {land[0] for land in lands}
    homes = {f['id']: home(f, known) for f in kept}
    print('together', [(f['name'], homes[f['id']]) for f in kept if len(f['origin_country']) > 1][:60])
    of_year, of_all, chosen = Counter(), Counter(), []
    for f in kept:
        land, year = homes[f['id']], f['release_date'][:4]
        if land not in known:
            continue
        if of_all[land] < OF_ALL or of_year[land, year] < OF_YEAR:
            chosen.append(f)
        of_all[land] += 1
        of_year[land, year] += 1
    rows = [[f['id'], f['name'], int(f['release_date'][:4]), f['poster_path'], f['vote_count'], round(f['vote_average'], 1), f['en'] if f['en'] != f['name'] else 0, round(f['revenue'] / 1e6, 1)] for f in chosen]
    places = []
    for code, ja, en, lat, lng in lands:
        mine = [n for n, f in enumerate(chosen) if homes[f['id']] == code]
        if mine:
            places.append([ja, en, lat, lng, mine])
            print(ja, len(mine), [(chosen[n]['name'], chosen[n]['release_date'][:4], rows[n][7]) for n in mine[:4]])
    if len(places) < 40 or len(rows) < 2000:
        raise SystemExit(f'only {len(places)} countries and {len(rows)} films, the old file stays')
    OUT.write_text(json.dumps({'generated_at': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), 'source': 'TMDB', 'films': rows, 'places': places}, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    print(len(places), 'countries', len(rows), 'films', OUT.stat().st_size, 'bytes', Counter(r[2] for r in rows).most_common(5))


if __name__ == '__main__':
    main()
