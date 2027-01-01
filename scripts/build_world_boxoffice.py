"""World gross of films, country by country and year by year, for the third layer of the globe (approved TMDB API).

Usage: python scripts/build_world_boxoffice.py
Writes data/world-boxoffice.json:
  films   [TMDB number, Japanese title, year, poster, votes, score, English title, English poster, world gross in million dollars], highest gross first
  places  [Japanese name, English name, lat, lng, film numbers], the films made in that country, counted from 0
The gross is the one TMDB gives for the whole world, in dollars of the time. TMDB has no gross per country, so a country stands for
where a film was made, not where it earned. Countries and their middles: data/world-lands.json (Natural Earth, public domain).
"""
import concurrent.futures
import datetime
import json
import os
from collections import Counter
from pathlib import Path

from adult_films import adult_films
from build_world_films import title_of, tmdb

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'data/world-boxoffice.json'
FIRST, PAGES, WORLD_PAGES = 1970, 5, 10
# Less than this is mostly a slip: a gross in millions typed as dollars, or a few screenings only.
LEAST = 100_000
# A gross far above what a film of that fame can have earned is a slip as well (a sum in won or rupees typed as dollars).
def plausible(film):
    return film['revenue'] <= 30_000_000 or film['revenue'] <= 400_000 * max(1, film['vote_count']) 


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
        if not plausible(film):
            dropped.append((film['revenue'], film['vote_count'], title, film['release_date'][:4], film['origin_country']))
            continue
        film['name'], film['en'] = title, english.get('title') or title
        kept.append(film)
    print('implausible', len(dropped), sorted(dropped, reverse=True)[:40])
    kept.sort(key=lambda film: (-film['revenue'], film['id']))
    rows = [[f['id'], f['name'], f['release_date'][:4], f['poster_path'], f['vote_count'], round(f['vote_average'], 1), f['en'], f['poster_path'], round(f['revenue'] / 1e6, 1)] for f in kept]
    places = []
    for code, ja, en, lat, lng in lands:
        mine = [n for n, f in enumerate(kept) if code in f['origin_country']]
        if mine:
            places.append([ja, en, lat, lng, mine])
    if len(places) < 40 or len(rows) < 2000:
        raise SystemExit(f'only {len(places)} countries and {len(rows)} films, the old file stays')
    OUT.write_text(json.dumps({'generated_at': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), 'source': 'TMDB', 'films': rows, 'places': places}, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    print(len(places), 'countries', len(rows), 'films', OUT.stat().st_size, 'bytes', Counter(r[2] for r in rows).most_common(5))


if __name__ == '__main__':
    main()
