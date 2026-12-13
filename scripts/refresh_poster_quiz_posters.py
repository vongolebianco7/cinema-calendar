#!/usr/bin/env python3
"""Pick each poster quiz film's best-known poster: the one with the most votes on TMDB.

The original theatrical art tends to collect the most votes. Japanese films use Japanese posters;
other films compare Japanese and English ones. data/poster-quiz-poster-overrides.json wins over both.
Needs TMDB_API_KEY. Rewrites only the `poster` field of data/poster-quiz-catalog.json.
"""
import json
import os
import pathlib
import time
import urllib.request

PATH = pathlib.Path(__file__).resolve().parents[1] / 'data' / 'poster-quiz-catalog.json'


def best(posters, languages):
    rows = [p for p in posters if p.get('iso_639_1') in languages and p.get('file_path')]
    if not rows:
        return None
    return max(rows, key=lambda p: (p.get('vote_count', 0), p.get('vote_average', 0)))['file_path']


def main():
    key = os.environ['TMDB_API_KEY']
    catalog = json.loads(PATH.read_text(encoding='utf-8'))
    changed, failed = [], []
    override_path = PATH.with_name('poster-quiz-poster-overrides.json')
    overrides = json.loads(override_path.read_text(encoding='utf-8')) if override_path.exists() else {}
    for movie in catalog['questions']:
        url = (f"https://api.themoviedb.org/3/movie/{int(movie['tmdbId'])}/images"
               f"?include_image_language=ja,en&api_key={key}")
        try:
            with urllib.request.urlopen(url, timeout=20) as response:
                posters = json.load(response).get('posters', [])
        except Exception as error:  # never print the URL: it carries the key
            failed.append((movie['title'], type(error).__name__))
            continue
        languages = ('ja',) if movie.get('market') == '邦画' else ('ja', 'en')
        path = overrides.get(str(movie['tmdbId'])) or best(posters, languages)
        if path:
            poster = 'https://image.tmdb.org/t/p/w342' + path
            if poster != movie['poster']:
                changed.append(movie['title'])
                movie['poster'] = poster
        time.sleep(0.1)
    if len(failed) > 15:
        raise SystemExit(f'too many failures: {len(failed)} {failed[:3]}')
    PATH.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'changed {len(changed)} posters; failed {failed}')
    print(changed)


if __name__ == '__main__':
    main()
