"""Films on the settings map that TMDB users tag as sex films, so the map can leave them out.

Usage: python scripts/find_adult_films.py   (after build_movie_settings.py)
TMDB's own "adult" mark covers hardcore only. Its tags ("pink film", "softcore" ...) say the rest. Only film numbers are kept.
Approved TMDB API, rate limited; the file is written only when the run succeeds.
"""
import datetime
import json
import os
from pathlib import Path

from add_place_keywords import plain, tmdb

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'data/movie-map-adult.json'
TAGS = ('pink film', 'pinku eiga', 'pinku-eiga', 'roman porno', 'nikkatsu roman porno', 'softcore', 'softcore porn', 'soft porn', 'sexploitation',
        'nazisploitation', 'nunsploitation', 'porn parody', 'pornographic film', 'hardcore', 'hardcore porn', 'erotic movie', 'erotica', 'erotic film', 'adult film', 'female nudity', 'ero guro')


def main():
    key = os.environ.get('TMDB_API_KEY')
    if not key:
        raise SystemExit('TMDB_API_KEY is required; previous list preserved')
    shown = set(json.loads((ROOT / 'data/movie-map-ids.json').read_text(encoding='utf-8')))
    if OUT.exists():
        # Films left out before are no longer on the map; they are asked about again all the same.
        shown |= {film for films in json.loads(OUT.read_text(encoding='utf-8'))['tags'].values() for film in films}
    result = {}
    for tag in TAGS:
        ids = {r['id'] for r in tmdb('search/keyword', key, query=tag).get('results', ()) if plain(r['name']) == tag}
        found = set()
        for keyword in ids:
            page = 1
            while True:
                answer = tmdb('discover/movie', key, with_keywords=keyword, include_adult='false', page=page, sort_by='vote_count.desc')
                found |= {r['id'] for r in answer.get('results', ())}
                if page >= min(500, answer.get('total_pages', 1)):
                    break
                page += 1
        if found & shown:
            result[tag] = sorted(found & shown)
        print(tag, 'keywords', len(ids), 'films', len(found), 'on the map', len(found & shown), flush=True)
    if not result:
        raise SystemExit('TMDB returned no tagged film; previous list preserved')
    stamp = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    OUT.write_text(json.dumps({'generated_at': stamp, 'source': 'TMDB keywords', 'tags': result}, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
