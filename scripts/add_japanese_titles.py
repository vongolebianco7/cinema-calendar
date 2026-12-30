"""Japanese titles for films on the settings map that TMDB's Japanese pages leave untranslated.

Usage: python scripts/add_japanese_titles.py settings.json   (after fetch_movie_map_films.py, before the building step)
First the Japanese name in Wikidata (CC0), found by the film's TMDB number, one request at a time; then the title TMDB lists
for Japan among a film's other titles (approved API, rate limited). Nothing is translated or guessed: a film without either
keeps the title it has. Films asked before are not asked again.
"""
import concurrent.futures
import datetime
import json
import os
import re
import sys
import time
from pathlib import Path

from add_place_keywords import tmdb
from build_movie_settings import JA, KANA, local_films, sparql

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'data/movie-map-ja.json'
# "ゴースト (1990年の映画)": the part in brackets only tells articles apart.
NOTE = re.compile(r'\s*[(（][^()（）]*(?:映画|作品|年|アニメ|監督)[^()（）]*[)）]\s*$')
# Not what a film was called in Japan: a word-for-word reading, or a name used while it was made.
# A note instead of a title, or only the number of a part.
BROKEN = re.compile(r'Wiki|^(?:前編|後編|完結編|第.{1,3}[部話章])$', re.I)
UNUSED = re.compile(r'literal|working|romaji|romani|直訳|仮題|原題', re.I)


def clean(title):
    title = NOTE.sub('', (title or '').replace('\ufeff', '').strip()).strip()
    if not JA.search(title) or len(title) > 80 or BROKEN.search(title):
        return ''
    try:  # characters no Japanese text uses (图, 见): a Chinese title
        ''.join(JA.findall(title)).encode('cp932')
    except UnicodeEncodeError:
        return ''
    return title


def from_tmdb(answer):
    """The title a film has in Japan, or ''. One written with kana is surely Japanese, so it goes first."""
    rows = [clean(r.get('title')) for r in (answer or {}).get('titles', ()) if r.get('iso_3166_1') == 'JP' and not UNUSED.search(r.get('type') or '')]
    rows = [r for r in rows if r]
    return next((r for r in rows if KANA.search(r)), rows[0] if rows else '')


def titles_in_japan(film, key):
    try:
        return tmdb(f'movie/{film}/alternative_titles', key, country='JP')
    except RuntimeError as error:
        if '404' in str(error):  # the film has been removed from TMDB
            return None
        raise


def main():
    key = os.environ.get('TMDB_API_KEY')
    if not key:
        raise SystemExit('TMDB_API_KEY is required; previous snapshot preserved')
    old = json.loads(OUT.read_text(encoding='utf-8')) if OUT.exists() else {'films': {}, 'none': []}
    found, none, latin = {f: t for f, t in old['films'].items() if clean(t) == t}, set(old['none']), set(old.get('latin', ()))
    set_somewhere = {str(film) for film, _ in json.loads(Path(sys.argv[1]).read_text(encoding='utf-8'))['pairs']}
    todo = sorted((f for f, row in local_films(ROOT).items() if f in set_somewhere and not JA.search(row['title']) and f not in found and int(f) not in none | latin), key=int)
    print('without a Japanese title', len(todo), flush=True)
    # Films that have a title are asked about too: an article named in Latin letters (RONIN, AKIRA) means the film is really called so in Japan.
    ask = sorted({*todo, *found, *map(str, none)}, key=int)
    for n in range(0, len(ask), 500):
        values = ' '.join(f'"{f}"' for f in ask[n:n + 500])
        for row in sparql(f'SELECT ?id ?name ?article WHERE {{ VALUES ?id {{ {values} }} ?film wdt:P4947 ?id; rdfs:label ?name. FILTER(LANG(?name) = "ja") OPTIONAL {{ ?article schema:about ?film; schema:isPartOf <https://ja.wikipedia.org/> }} }}'):
            title = clean(row['name'])
            if title:
                found[row['id']] = title
            elif row.get('article') and not JA.search(row['name']):
                latin.add(int(row['id']))
        time.sleep(1)
    print('from Wikidata', sum(f in found for f in todo), flush=True)
    for film in latin:
        found.pop(str(film), None)
    rest = [f for f in todo if f not in found and int(f) not in latin]
    with concurrent.futures.ThreadPoolExecutor(12) as pool:
        for film, answer in zip(rest, pool.map(lambda f: titles_in_japan(f, key), rest)):
            title = from_tmdb(answer)
            if title:
                found[film] = title
            else:
                none.add(int(film))
    stamp = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    OUT.write_text(json.dumps({'generated_at': stamp, 'source': 'Wikidata (CC0); TMDB', 'films': dict(sorted(found.items(), key=lambda x: int(x[0]))), 'none': sorted(none), 'latin': sorted(latin)},
                              ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    print('Japanese titles', len(found), 'still without', len(none), 'named in Latin letters', len(latin))


if __name__ == '__main__':
    main()
