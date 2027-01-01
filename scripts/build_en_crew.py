"""English names of each film's cast and main crew (producers, writers, cinematography, music, editing) and its first US cinema date, from the approved TMDB API only.
The film API answers with Japanese names; the English film pages (/en/) use data/en-crew.json to show the English ones.

Only films whose cast the English catalog already holds are asked for, and each only once unless --refresh is given.
"""
import argparse
import datetime
import json
import os
import sys
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_best10_en as base
from us_listings import us_dates  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'data/en-crew.json'
JOBS = (({'Producer', 'Executive Producer'}, 8), ({'Screenplay', 'Writer', 'Story', 'Novel', 'Characters', 'Author', 'Original Story', 'Comic Book'}, 8),
        ({'Director of Photography', 'Cinematography'}, 3), ({'Original Music Composer', 'Music'}, 4), ({'Editor'}, 4), ({'Cast'}, 16))
CAST = 16  # the film page lists 12; the English catalog holds only the first ones


class Client(base.Client):
    def query(self):
        return urllib.parse.urlencode({'api_key': self.key, 'language': 'en-US', 'append_to_response': 'credits,release_dates'})


def crew(detail):
    """Person ids and names, each once; a name that is not in Latin letters is left out."""
    people = {}
    credits = (detail or {}).get('credits') or {}
    rows = [{**p, 'job': 'Cast'} for p in (credits.get('cast') or [])[:CAST]] + (credits.get('crew') or [])
    for jobs, limit in JOBS:
        count = 0
        for p in rows:
            if p.get('job') in jobs and p.get('id') and count < limit:
                count += 1
                name = str(p.get('name') or '').strip()
                if name and all(ord(c) < 0x250 or 0x1E00 <= ord(c) < 0x1F00 or 0x2010 <= ord(c) <= 0x2030 for c in name):
                    people.setdefault(p['id'], name)
    return people


def opened(detail):
    """The first wide US day, or else the first limited one; '' when TMDB has none."""
    cinema = us_dates(detail or {})[0]
    wide = [day for day, row in cinema if row.get('type') == 3]
    return (wide or [day for day, _ in cinema] or [''])[0]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--refresh', action='store_true', help='ask for every film again')
    args = parser.parse_args()
    key = os.environ.get('TMDB_API_KEY', '').strip()
    if not key:
        sys.exit('TMDB_API_KEY is not configured')
    catalog = json.loads((ROOT / 'data/en-catalog.json').read_text(encoding='utf-8'))['films']
    old = json.loads(OUT.read_text(encoding='utf-8')) if OUT.exists() else {'people': {}, 'films': {}}
    wanted = [i for i, row in catalog.items() if ('cast' in row or 'directors' in row) and (args.refresh or i not in old['films'])]
    client = Client(key, 0.03)
    both = lambda detail: (crew(detail), opened(detail))
    with ThreadPoolExecutor(max_workers=16) as pool:
        found = dict(zip(wanted, pool.map(lambda i: both(client.movie(i)), wanted)))
    people, films = dict(old['people']), dict(old['films'])
    for movie_id, (names, day) in found.items():
        people.update({str(k): v for k, v in names.items()})
        films[movie_id] = [day, *names]
    films = {i: films[i] for i in sorted(films, key=int) if i in catalog}
    used = {str(p) for row in films.values() for p in row[1:]}
    people = {k: people[k] for k in sorted(used, key=int)}
    dump = lambda rows: '{\n' + ',\n'.join(f'"{k}":{json.dumps(v, ensure_ascii=False, separators=(",", ":"))}' for k, v in rows.items()) + '\n}'
    stamp = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')
    OUT.write_text(f'{{"generated_at":"{stamp}","source":"TMDB movie credits (en-US)","people":{dump(people)},"films":{dump(films)}}}\n', encoding='utf-8')
    print(f'{len(wanted)} films asked, {len(films)} with crew, {len(people)} people')


if __name__ == '__main__':
    main()
