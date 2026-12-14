#!/usr/bin/env python3
"""Rebuild the poster quiz's 500 films: acclaimed, widely seen films since 1980.

Candidates come from Cinelva's local data. TMDB supplies genres, runtime, rating, votes and the main
Japanese poster (data/poster-quiz-poster-overrides.json, tmdbId -> file path, wins over it).
No Shonen Jump anime, no shorts or documentaries, at most two films per anime series.
Needs TMDB_API_KEY.
"""
import collections
import json
import math
import os
import pathlib
import re
import time
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
PATH = ROOT / 'data' / 'poster-quiz-catalog.json'
SIZE = 500
JUMP = re.compile(r'ONE ?PIECE|ワンピース|ドラゴンボール|DRAGON ?BALL|NARUTO|ナルト|BORUTO|BLEACH|銀魂|呪術廻戦|鬼滅|'
                  r'ハイキュー|ヒーローアカデミア|ヒロアカ|SLAM ?DUNK|スラムダンク|HUNTER ?[×x] ?HUNTER|チェンソーマン|暗殺教室|'
                  r'黒子のバスケ|テニスの王子様|幽.?遊.?白書|トリコ|アラレ|スランプ|キン肉マン|北斗の拳|聖闘士星矢|約束のネバーランド|'
                  r'SPY.?FAMILY|怪獣8号|ジョジョ|斉木楠雄|遊.?戯.?王|DEATH ?NOTE|るろうに剣心|ブラッククローバー|ブラック・クローバー|シティーハンター', re.I)
SERIES = re.compile(r'コナン|ドラえもん|ポケモン|ポケットモンスター|ピカチュウ|クレヨンしんちゃん|妖怪ウォッチ|エヴァンゲリオン|'
                    r'プリキュア|ルパン|ガンダム|ワンワン|それいけ')


def ungarble(gross):
    # 2012 rows in data/boxoffice.json repeat every digit four times (73 is stored as 77773333).
    digits = str(int(gross))
    if gross > 1000 and len(digits) % 4 == 0 and all(len(set(digits[i:i + 4])) == 1 for i in range(0, len(digits), 4)):
        return float(digits[::4])
    return float(gross)


def walk(node, extra=None):
    if isinstance(node, dict):
        if isinstance(node.get('title'), str):
            yield node
        else:
            for value in node.values():
                yield from walk(value)
    elif isinstance(node, list):
        for value in node:
            yield from walk(value)


def candidates():
    found = {}
    for name in ('poster-quiz-catalog', 'boxoffice', 'rankings', 'rankings_year', 'discover-catalog', 'movies',
                 'diagnosis-film-pool'):
        for movie in walk(json.loads((ROOT / 'data' / f'{name}.json').read_text(encoding='utf-8'))):
            try:
                tmdb_id = int(movie.get('tmdbId') or movie.get('tmdb_id') or movie.get('id'))
            except (TypeError, ValueError):
                continue
            row = found.setdefault(tmdb_id, {'tmdbId': tmdb_id, 'title': movie['title'].strip(), 'year': '',
                                             'gross': 0.0, 'votes': 0, 'market': None})
            row['year'] = row['year'] or str(movie.get('year') or movie.get('date') or '')[:4]
            gross = movie.get('japanGross') or (movie.get('gross') if name == 'boxoffice' else 0) or 0
            row['gross'] = max(row['gross'], ungarble(gross))
            row['votes'] = max(row['votes'], int(movie.get('votes') or movie.get('voteCount') or 0))
            row['market'] = row['market'] or movie.get('market') or movie.get('region')
    return [r for r in found.values() if r['year'].isdigit() and int(r['year']) >= 1980
            and (r['gross'] >= 10 or r['votes'] >= 100)]


def acclaim(movie):
    """Rating (pulled towards average when few people voted) plus how widely the film was seen."""
    japanese = movie['market'] == '邦画'
    votes, prior = movie['voteCount'], 200 if japanese else 2000
    rating = (votes * movie['voteAverage'] + prior * 6.5) / (votes + prior)
    hit = min(1.0, math.log10(1 + movie.get('japanGross', 0)) / 2.3)
    known = min(1.0, math.log10(1 + votes) / math.log10(2000 if japanese else 20000))
    return rating + 0.8 * hit + 0.8 * known


def main():
    key = os.environ['TMDB_API_KEY']
    override_path = ROOT / 'data' / 'poster-quiz-poster-overrides.json'
    overrides = json.loads(override_path.read_text(encoding='utf-8')) if override_path.exists() else {}
    rows, failed = [], 0
    pool = candidates()
    print(f'candidates {len(pool)}')
    for row in pool:
        url = f"https://api.themoviedb.org/3/movie/{row['tmdbId']}?language=ja-JP&api_key={key}"
        try:
            with urllib.request.urlopen(url, timeout=20) as response:
                detail = json.load(response)
        except Exception:  # never print the URL: it carries the key
            failed += 1
            continue
        time.sleep(0.05)
        genres = {g['id'] for g in detail.get('genres', [])}
        poster = overrides.get(str(row['tmdbId'])) or detail.get('poster_path')
        market = row['market'] if row['market'] in ('邦画', '洋画') else (
            '邦画' if detail.get('original_language') == 'ja' else '洋画')
        votes, average = detail.get('vote_count', 0), detail.get('vote_average', 0)
        gross = row['gross']
        famous = gross >= 10 or votes >= (150 if market == '邦画' else 3000)
        if (not poster or not famous or detail.get('adult') or genres & {99, 10770}
                or 0 < (detail.get('runtime') or 0) < 60 or average < 6.3):
            continue
        anime = 16 in genres
        if anime and JUMP.search(row['title']):
            continue
        movie = {'tmdbId': row['tmdbId'], 'title': row['title'], 'year': row['year'],
                 'poster': 'https://image.tmdb.org/t/p/w342' + poster, 'voteCount': votes,
                 'voteAverage': round(average, 3), 'market': market, 'animation': anime}
        if gross:
            movie['japanGross'] = gross
        rows.append(movie)
    if failed > 30:
        raise SystemExit(f'too many failures: {failed}')
    rows.sort(key=acclaim, reverse=True)
    chosen, series, titles = [], collections.Counter(), set()
    for movie in rows:
        match = SERIES.search(movie['title']) if movie['animation'] else None
        name = match.group(0).replace('ポケットモンスター', 'ポケモン').replace('ピカチュウ', 'ポケモン') if match else None
        same = (re.sub(r'[\W_]+', '', movie['title']).lower(), movie['year'])
        if same in titles or (name and series[name] >= 2):
            continue
        titles.add(same)
        if name:
            series[name] += 1
        chosen.append(movie)
        if len(chosen) == SIZE:
            break
    if len(chosen) < SIZE:
        raise SystemExit(f'only {len(chosen)} films qualify')
    catalog = json.loads(PATH.read_text(encoding='utf-8'))
    catalog['questions'] = chosen
    catalog['selection'].update(
        total=SIZE, japanese_films=sum(m['market'] == '邦画' for m in chosen),
        decade_counts=dict(sorted(collections.Counter(f"{int(m['year']) // 10 * 10}s" for m in chosen).items())))
    catalog['source'] = (f'{SIZE} acclaimed, widely seen films since 1980, ranked by TMDB rating, vote count '
                         'and Japanese box office.')
    PATH.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f"qualified {len(rows)}, animation {sum(m['animation'] for m in chosen)}, failed {failed}")
    print('TOP', [m['title'] for m in chosen[:40]])
    print('ANIME', [m['title'] for m in chosen if m['animation']])
    print('BOTTOM', [m['title'] for m in chosen[-60:]])


if __name__ == '__main__':
    main()
