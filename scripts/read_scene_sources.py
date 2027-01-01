"""Prints, for a few films, the sentences of the Wikipedia plot that name a place of the map: the material from which the
one-line scenes of data/movie-map-scenes.json are written by hand in words of our own. Nothing is stored.

Usage: python scripts/read_scene_sources.py 372058 916224 …
"""
import json
import re
import sys

from count_place_mentions import ROOT, articles, names_of, sections
from build_movie_settings import wiki


def main(ids):
    places = json.loads((ROOT / 'data/movie-map.json').read_text(encoding='utf-8'))['places']
    films = {str(f[0]): f for p in (ROOT / 'data/movie-map-films').glob('*.json') for f in json.loads(p.read_text(encoding='utf-8'))['films'] if str(f[0]) in ids}
    titles = articles(list(films))
    for i in ids:
        film = films.get(i)
        if not film:
            print('### not on the map', i)
            continue
        print('###', i, film[1], film[2], '|', ' / '.join(places[x][0] for x in film[5]))
        for language in ('ja', 'en'):
            title = titles.get(i, {}).get(language)
            if not title:
                continue
            text = ''.join(page.get('extract', '') for answer in wiki(language, prop='extracts', explaintext='1', exsectionformat='wiki', titles=title, redirects='1') for page in answer.get('pages', ()))
            plot = re.sub(r'\s+', ' ', sections(text, language)[1])
            parts = re.split(r'(?<=。)' if language == 'ja' else r'(?<=[.!?]) (?=[A-Z"])', plot)
            words = set().union(*(names_of(places[x][0], places[x][1], language) for x in film[5])) if film[5] else set()
            if language == 'en':
                words |= set()
            hit = [k for k, s in enumerate(parts) if any(w and w in s for w in words)]
            keep = sorted({j for k in hit for j in (k - 1, k, k + 1) if 0 <= j < len(parts)})[:12] or list(range(min(5, len(parts))))
            print(f'[{language}] {title} ({len(parts)})', ' '.join(f'{k}:{parts[k]}' for k in keep)[:1700])


if __name__ == '__main__':
    main(sys.argv[1:])
