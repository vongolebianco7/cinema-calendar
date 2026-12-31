#!/usr/bin/env python3
"""Refresh posters and years of the films the hard and oni quiz levels add to the 500.

TMDB supplies the main Japanese poster and the first Japanese cinema release. Films whose Japanese
poster is missing keep TMDB's default and are printed. Needs TMDB_API_KEY.
"""
import json
import os
import pathlib
import time
import urllib.request

PATH = pathlib.Path(__file__).resolve().parents[1] / 'data' / 'poster-quiz-levels.json'


def japan_year(detail):
    dates = [item['release_date'][:10] for row in detail.get('release_dates', {}).get('results', [])
             if row['iso_3166_1'] == 'JP' for item in row['release_dates'] if item['type'] in (1, 2, 3)]
    first = detail.get('release_date') or ''
    # The listed year stays unless TMDB has a Japanese release close to the original one: re-releases do not count.
    if dates and first and int(min(dates)[:4]) - int(first[:4]) <= 3:
        return min(dates)[:4]
    return ''


def main():
    key = os.environ['TMDB_API_KEY']
    data = json.loads(PATH.read_text(encoding='utf-8'))
    failed, foreign, years = [], [], []
    for movie in data['hard_extra'] + data['oni_extra']:
        url = (f"https://api.themoviedb.org/3/movie/{movie['tmdbId']}?language=ja-JP"
               f'&append_to_response=release_dates,images&include_image_language=ja&api_key={key}')
        try:
            with urllib.request.urlopen(url, timeout=20) as response:
                detail = json.load(response)
        except Exception:  # never print the URL: it carries the key
            failed.append(movie['title'])
            continue
        time.sleep(0.05)
        japanese = [p['file_path'] for p in detail.get('images', {}).get('posters', [])]
        path = detail.get('poster_path')
        if japanese and path not in japanese:
            path = japanese[0]
        if not japanese:
            foreign.append(f"{movie['tmdbId']}:{movie['title']}")
        if path:
            movie['poster'] = 'https://image.tmdb.org/t/p/w342' + path
        year = japan_year(detail)
        if year and year != str(movie['year']):
            years.append(f"{movie['title']} {movie['year']}->{year}")
            movie['year'] = year
        movie['adult'] = bool(detail.get('adult'))
        if not movie['adult']:
            del movie['adult']
    if len(failed) > 30:
        raise SystemExit(f'too many failures: {len(failed)}')
    PATH.write_text(json.dumps(data, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print('FAILED', failed)
    print('NO JAPANESE POSTER', foreign)
    print('YEARS', years)


if __name__ == '__main__':
    main()
