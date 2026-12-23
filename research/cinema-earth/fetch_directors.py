"""Prototype-only: directors and their feature works for the Cinema Earth study.

Uses the approved TMDB API through the same rate-limited client as the chain quiz.
Stores names and filmographies only; no birthplace, birthday or other personal data.
The snapshot is written only after everything succeeded.
"""
import concurrent.futures as cf
import datetime
import json
import os
import sys
import urllib.error
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts'))
from build_chain_quiz_cast import Client, japanese_name  # noqa: E402

HERE = Path(__file__).resolve().parent
DOCUMENTARY = 99


def safe(fn):
    try:
        return fn()
    except urllib.error.HTTPError as error:
        if error.code == 404:
            return None
        raise


def each(pool, fn, items, label):
    out = {}
    for n, (key, value) in enumerate(zip(items, pool.map(fn, items))):
        out[key] = value
        if n % 500 == 0:
            print(label, n, '/', len(items), flush=True)
    return out


def main():
    client = Client(os.environ['TMDB_API_KEY'], interval=0.1)
    ids = json.loads((HERE / 'film-ids.json').read_text())
    with cf.ThreadPoolExecutor(max_workers=6) as pool:
        credits = each(pool, lambda i: safe(lambda: client.get(f'/movie/{i}/credits')), ids, 'credits')
        films = {}
        for i, c in credits.items():
            found = list(dict.fromkeys(p['id'] for p in (c or {}).get('crew', []) if p.get('job') == 'Director'))
            if found:
                films[i] = found
        people = sorted({p for l in films.values() for p in l})
        print('films with director', len(films), 'directors', len(people), flush=True)
        raw = each(pool, lambda p: safe(lambda: client.get(f'/person/{p}', append_to_response='movie_credits')), people, 'people')
    directors = {}
    for p, v in raw.items():
        if not v or v.get('adult'):
            continue
        works = {}
        for m in (v.get('movie_credits') or {}).get('crew', []):
            year = (m.get('release_date') or '')[:4]
            if m.get('job') != 'Director' or m.get('adult') or not year.isdigit():
                continue
            if DOCUMENTARY in (m.get('genre_ids') or []) or (m.get('vote_count') or 0) < 5:
                continue
            works[m['id']] = [m['id'], m.get('title') or '', int(year), m.get('vote_count') or 0, m.get('poster_path') or '']
        directors[p] = {'name': japanese_name(v) or v.get('name') or '', 'works': sorted(works.values(), key=lambda w: w[2])}
    if len(films) < len(ids) * 0.8 or len(directors) < 1000:
        raise SystemExit(f'Suspiciously small result: {len(films)} films, {len(directors)} directors')
    result = {'generated_at': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
              'source': 'tmdb', 'films': films, 'directors': directors}
    (HERE / 'directors.json').write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':')) + '\n')
    print('wrote', len(films), 'films', len(directors), 'directors')


if __name__ == '__main__':
    main()
