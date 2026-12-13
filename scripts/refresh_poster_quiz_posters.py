#!/usr/bin/env python3
"""Give each poster quiz film the poster TMDB shows as its main one in Japanese.

That is the Japanese release art where TMDB has it, which is what the players here saw.
data/poster-quiz-poster-overrides.json (tmdbId -> file path) wins over it.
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
    override_path = PATH.with_name('poster-quiz-poster-overrides.json')
    overrides = json.loads(override_path.read_text(encoding='utf-8')) if override_path.exists() else {}
    for movie in catalog['questions']:
        url = f"https://api.themoviedb.org/3/movie/{int(movie['tmdbId'])}?language=ja-JP&api_key={key}"
        try:
            with urllib.request.urlopen(url, timeout=20) as response:
                primary = json.load(response).get('poster_path')
        except Exception as error:  # never print the URL: it carries the key
            failed.append((movie['title'], type(error).__name__))
            continue
        path = overrides.get(str(movie['tmdbId'])) or primary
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
