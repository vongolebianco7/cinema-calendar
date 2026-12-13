#!/usr/bin/env python3
"""Pick each poster quiz film's best-known poster: the one TMDB shows as its main poster.

Japanese films use the ja-JP main poster; other films use the en-US one (the international key art).
Needs TMDB_API_KEY. Rewrites only the `poster` field of data/poster-quiz-catalog.json.
"""
import json
import os
import pathlib
import time
import urllib.request

PATH = pathlib.Path(__file__).resolve().parents[1] / 'data' / 'poster-quiz-catalog.json'


def main():
    key = os.environ['TMDB_API_KEY']
    catalog = json.loads(PATH.read_text(encoding='utf-8'))
    changed, failed = [], []
    for movie in catalog['questions']:
        language = 'ja-JP' if movie.get('market') == '邦画' else 'en-US'
        url = f"https://api.themoviedb.org/3/movie/{int(movie['tmdbId'])}?language={language}&api_key={key}"
        try:
            with urllib.request.urlopen(url, timeout=20) as response:
                path = json.load(response).get('poster_path')
        except Exception as error:  # never print the URL: it carries the key
            failed.append((movie['title'], type(error).__name__))
            continue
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
