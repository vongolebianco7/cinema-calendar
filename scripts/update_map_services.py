"""Where the films of the settings map can be streamed in Japan, for those the daily availability run does not cover.

Usage: python scripts/update_map_services.py
Approved API only (TMDB watch/providers, data by JustWatch), rate limited. Only subscriptions are kept. The page stops showing
an answer after seven days, so this runs twice a week. If too many answers are missing the previous snapshot stays.
"""
import concurrent.futures
import datetime
import json
import os
from pathlib import Path

from add_place_keywords import tmdb
from update_availability import provider_names

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'data/movie-map-services.json'


def subscriptions(film, key):
    """Names of the subscriptions that include the film; None when TMDB no longer has it."""
    try:
        answer = tmdb(f'movie/{film}/watch/providers', key)
    except RuntimeError as error:
        if '404' in str(error):
            return None
        raise
    return provider_names((answer.get('results') or {}).get('JP', {}).get('flatrate'))


def snapshot(rows, stamp):
    names, films = [], {}
    for film, services in rows:
        for name in services or ():
            if name not in names:
                names.append(name)
        if services:
            films[str(film)] = [names.index(name) for name in services]
    return {'generated_at': stamp, 'source': 'TMDB watch/providers (JustWatch)', 'names': names, 'films': films}


def main():
    key = os.environ.get('TMDB_API_KEY')
    if not key:
        raise SystemExit('TMDB_API_KEY is required; previous snapshot preserved')
    # The moment before the first question: no answer is ever shown for longer than it should be.
    stamp = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    daily = json.loads((ROOT / 'data/availability.json').read_text(encoding='utf-8'))['movies']
    todo = [film for film in json.loads((ROOT / 'data/movie-map-ids.json').read_text(encoding='utf-8')) if str(film) not in daily]
    print('films to ask about', len(todo), flush=True)
    with concurrent.futures.ThreadPoolExecutor(12) as pool:
        rows = list(zip(todo, pool.map(lambda film: subscriptions(film, key), todo)))
    gone = sum(services is None for _, services in rows)
    if gone > len(todo) * .05:
        raise SystemExit(f'{gone} of {len(todo)} films were not found; previous snapshot preserved')
    data = snapshot(rows, stamp)
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    print('on a subscription', len(data['films']), 'services', len(data['names']), 'gone', gone)


if __name__ == '__main__':
    main()
