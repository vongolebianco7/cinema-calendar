"""Fetch the English title and poster of every film on the settings map that data/en-catalog.json does not hold,
from the approved TMDB API only. The English map (/en/movie-map) shows them; the Japanese data files are not touched.

Rate limited, no scraping. Films already asked for are skipped unless --refresh is given, and the file is written
only after the run succeeds, so a failure keeps the previous one. An empty row means TMDB has no English title.
"""
import argparse
import datetime
import json
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_best10_en as base

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'data/movie-map-en.json'


def read(path):
    return json.loads(path.read_text(encoding='utf-8')) if path.exists() else {}


def map_ids(root=ROOT):
    """The films of the map, without the ones whose English title the catalogue already has."""
    known = read(root / 'data/en-catalog.json').get('films', {})
    ids = {str(row[0]) for path in (root / 'data/movie-map-films').glob('*.json') for row in read(path)['films']}
    return sorted((i for i in ids if not known.get(i, {}).get('title')), key=int)


def row(movie_id, detail):
    found = base.entry(movie_id, detail)
    return [found['title'], found.get('poster', '')] if found.get('title') else []


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--refresh', action='store_true', help='fetch every film again')
    args = parser.parse_args()
    key = os.environ.get('TMDB_API_KEY', '').strip()
    if not key:
        sys.exit('TMDB_API_KEY is not configured')
    known = {} if args.refresh else read(OUT).get('films', {})
    ids = map_ids()
    wanted = [i for i in ids if i not in known]
    if not wanted and len(ids) == len(known):
        print('No new films')
        return
    client = base.Client(key, interval=0.04)
    with ThreadPoolExecutor(max_workers=16) as pool:
        fetched = dict(zip(wanted, pool.map(lambda i: row(i, client.movie(i)), wanted)))
    films = {i: fetched[i] if i in fetched else known[i] for i in ids}
    titled = sum(bool(r) for r in films.values())
    if len(wanted) > 1000 and titled < len(films) * 0.5:
        sys.exit(f'Only {titled} of {len(films)} films have an English title; keeping the previous file')
    stamp = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')
    rows = ',\n'.join(f'"{i}":{json.dumps(r, ensure_ascii=False, separators=(",", ":"))}' for i, r in films.items())
    OUT.write_text(f'{{"generated_at":"{stamp}","source":"TMDB movie details (en-US)","fields":["title","poster"],"films":{{\n{rows}\n}}}}\n', encoding='utf-8')
    print(f'{len(films)} films, {len(wanted)} fetched, {titled} with an English title')


if __name__ == '__main__':
    main()
