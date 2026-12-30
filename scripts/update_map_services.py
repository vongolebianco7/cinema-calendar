"""Where the films of the settings map can be streamed in Japan, and their TMDB score.

Usage: python scripts/update_map_services.py
Approved API only (TMDB, watch providers by JustWatch), one rate-limited request per film. Only subscriptions are kept. The page
stops showing the services after seven days, so this runs twice a week. If too many answers are missing the previous snapshot stays.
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


def look_up(film, key):
    """(subscriptions that include the film, score out of 10), or None when TMDB no longer has it."""
    try:
        answer = tmdb(f'movie/{film}', key, append_to_response='watch/providers')
    except RuntimeError as error:
        if '404' in str(error):
            return None
        raise
    japan = ((answer.get('watch/providers') or {}).get('results') or {}).get('JP') or {}
    return provider_names(japan.get('flatrate')), float(answer.get('vote_average') or 0) if answer.get('vote_count') else 0


def pack(scores):
    """One character per film in the order of movie-map-ids.json: "#" plus the score in the steps the page shows (0.0 to 5.0)."""
    return ''.join(chr(35 + max(0, min(50, round(score * 5)))) for score in scores)


def snapshot(ids, rows, stamp, order):
    names, films = [], {}
    for film, row in zip(ids, rows):
        for name in row[0] if row else ():
            if name not in names:
                names.append(name)
        if row and row[0]:
            films[str(film)] = [names.index(name) for name in row[0]]
    return {'generated_at': stamp, 'source': 'TMDB; watch providers by JustWatch', 'names': names, 'films': films,
            'order': order, 'scores': pack(row[1] if row else 0 for row in rows)}


def main():
    key = os.environ.get('TMDB_API_KEY')
    if not key:
        raise SystemExit('TMDB_API_KEY is required; previous snapshot preserved')
    # The moment before the first question: no answer is ever shown for longer than it should be.
    stamp = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    ids = json.loads((ROOT / 'data/movie-map-ids.json').read_text(encoding='utf-8'))
    order = json.loads((ROOT / 'data/movie-map.json').read_text(encoding='utf-8'))['generated_at']
    print('films to ask about', len(ids), flush=True)
    with concurrent.futures.ThreadPoolExecutor(16) as pool:
        rows = list(pool.map(lambda film: look_up(film, key), ids))
    gone = rows.count(None)
    if gone > len(ids) * .05:
        raise SystemExit(f'{gone} of {len(ids)} films were not found; previous snapshot preserved')
    data = snapshot(ids, rows, stamp, order)
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    print('on a subscription', len(data['films']), 'services', len(data['names']), 'gone', gone)


if __name__ == '__main__':
    main()
