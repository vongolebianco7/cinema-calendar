#!/usr/bin/env python3
"""Build the poster quiz's answer candidates from Cinelva's local film data (one row per TMDB ID)."""
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parents[1]
# Earlier files win when the same film appears twice.
SOURCES = ['poster-quiz-catalog', 'rankings', 'rankings_year', 'boxoffice', 'movies', 'discover-catalog',
           'diagnosis-film-pool', 'directors-mobile', 'directors']
EXTRAS = re.compile(r'メイキング・オブ|メイキング映像|making of|behind the scenes|舞台挨拶|予告編', re.I)


def walk(node):
    if isinstance(node, dict):
        if isinstance(node.get('title'), str):
            yield node
        else:
            for value in node.values():
                yield from walk(value)
    elif isinstance(node, list):
        for value in node:
            yield from walk(value)


def build():
    rows, seen_ids, seen_titles = [], set(), set()
    for name in SOURCES:
        path = ROOT / 'data' / f'{name}.json'
        for movie in walk(json.loads(path.read_text(encoding='utf-8'))):
            try:
                tmdb_id = int(movie.get('tmdbId') or movie.get('tmdb_id') or movie.get('id'))
            except (TypeError, ValueError):
                continue
            title = movie['title'].strip()
            year = str(movie.get('year') or movie.get('date') or '')[:4]
            votes = int(movie.get('votes') or movie.get('voteCount') or 0)
            if name.startswith('directors'):
                # Filmographies include shorts, documentaries and extras: keep only reasonably known features.
                if votes < 30 or 99 in (movie.get('genre_ids') or []):
                    continue
            key = (re.sub(r'[\W_]+', '', title).lower(), year)
            if not title or tmdb_id <= 0 or EXTRAS.search(title) or tmdb_id in seen_ids or key in seen_titles:
                continue
            seen_ids.add(tmdb_id)
            seen_titles.add(key)
            rows.append([tmdb_id, title, year, votes])
    return rows


if __name__ == '__main__':
    out = ROOT / 'data' / 'poster-quiz-titles.json'
    out.write_text(json.dumps({'schema_version': 1, 'columns': ['tmdbId', 'title', 'year', 'votes'], 'titles': build()},
                              ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    print(out.stat().st_size)
