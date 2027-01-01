"""Fetch English facts for every film Cinelva lists, from the approved TMDB API only: title, year, poster,
synopsis, director and top cast. The English pages (/en/) use them; the Japanese data files are not touched.

Rate limited, no scraping. Films already fetched are skipped unless --refresh is given, and the file is
written only after the run succeeds, so a failure keeps the previous one.
"""
import argparse
import datetime
import json
import os
import re
import sys
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_best10_en as base

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'data/en-catalog.json'
MINOR = re.compile(r'uncredited|archive footage', re.I)
MIN_VOTES = 20  # films below this keep only title, year and poster unless Cinelva shows their synopsis or cast


class Client(base.Client):
    def query(self):
        return urllib.parse.urlencode({'api_key': self.key, 'language': 'en-US', 'append_to_response': 'credits'})


def catalog_ids(root=ROOT):
    """All listed film ids, and the ones whose synopsis or cast a page shows."""
    ids, rich = set(), set()

    def add(value):
        value = str(value or '')
        if value.isdigit() and 0 < int(value) < 100_000_000:
            ids.add(str(int(value)))
            return str(int(value))
        return None

    def walk(node):
        if isinstance(node, list):
            for item in node:
                walk(item)
        elif isinstance(node, dict):
            if 'title' in node or 'display_title' in node or 'original_title' in node:
                found = add(node.get('tmdb_id') or node.get('tmdbId') or node.get('id'))
                if found and (node.get('overview') or node.get('cast')):
                    rich.add(found)
            for value in node.values():
                if isinstance(value, (list, dict)):
                    walk(value)

    for path in sorted((root / 'data').rglob('*.json')):
        if path.name in {'best10-en.json', 'en-catalog.json', 'en-crew.json'}:
            continue
        data = json.loads(path.read_text(encoding='utf-8'))
        walk(data)
        if path.name == 'availability.json':
            for key in data.get('movies', {}):
                add(key)
        if path.name == 'poster-quiz-titles.json':
            for row in data.get('titles', []):
                add(row[0])
    return sorted(ids, key=int), rich


def current_ids(root=ROOT):
    ids = set()
    for name in ('movies', 'now_playing', 'tv', 'streaming-official-current', 'special_screenings', 'revival_screenings'):
        path = root / 'data' / f'{name}.json'
        if not path.exists():
            continue
        data = json.loads(path.read_text(encoding='utf-8'))
        for row in (data.get('movies') or data.get('screenings') or []) if isinstance(data, dict) else data:
            value = str(row.get('tmdb_id') or row.get('tmdbId') or row.get('id') or '') if isinstance(row, dict) else ''
            if value.isdigit():
                ids.add(str(int(value)))
    return ids


def entry(movie_id, detail, rich):
    row = base.entry(movie_id, detail)
    if not detail or str(detail.get('id')) != str(movie_id):
        return row
    if rich or (detail.get('vote_count') or 0) >= MIN_VOTES:
        overview = str(detail.get('overview') or '').strip()
        if overview and not re.search(r'[ぁ-んァ-ヶ一-龥]', overview):
            row['overview'] = overview
        credits = detail.get('credits') or {}
        directors = [[p['id'], p['name']] for p in credits.get('crew', []) if p.get('job') == 'Director' and p.get('name')]
        cast = [[p['id'], p['name']] for p in credits.get('cast', []) if p.get('name') and not MINOR.search(str(p.get('character') or ''))]
        if directors:
            row['directors'] = directors[:3]
        if cast:
            row['cast'] = cast[:10]
    return row


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--refresh', action='store_true', help='fetch every film again')
    args = parser.parse_args()
    key = os.environ.get('TMDB_API_KEY', '').strip()
    if not key:
        sys.exit('TMDB_API_KEY is not configured')
    known = {} if args.refresh or not OUT.exists() else json.loads(OUT.read_text(encoding='utf-8')).get('films', {})
    ids, rich = catalog_ids()
    # New films get their English title, synopsis and poster over time: ask again for the ones on the current lists.
    current = current_ids()
    wanted = [i for i in ids if i not in known or i in current]
    client = Client(key)
    with ThreadPoolExecutor(max_workers=12) as pool:
        fetched = dict(zip(wanted, pool.map(lambda i: entry(i, client.movie(i), i in rich), wanted)))
    films = {i: (fetched.get(i) if (fetched.get(i) or {}).get('title') else None) or known.get(i) or fetched.get(i) or {} for i in ids}
    titled = sum('title' in row for row in films.values())
    if wanted and titled < len(films) * 0.5:
        sys.exit(f'Only {titled} of {len(films)} films have an English title; keeping the previous file')
    stamp = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')
    rows = ',\n'.join(f'"{i}":{json.dumps(row, ensure_ascii=False, separators=(",", ":"))}' for i, row in films.items())
    OUT.write_text(f'{{"generated_at":"{stamp}","source":"TMDB movie details (en-US)","films":{{\n{rows}\n}}}}\n', encoding='utf-8')
    print(f'{len(films)} films, {len(wanted)} fetched, {titled} with an English title, {sum("overview" in r for r in films.values())} with a synopsis')


if __name__ == '__main__':
    main()
