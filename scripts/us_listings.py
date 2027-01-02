"""US listings for the English site, from the approved TMDB API only: what is in cinemas, release dates, digital premieres
(data/us/listings.json) and where films can be watched (data/us/availability.json). The Japanese data files are not touched.

Cinema dates are TMDB's US release dates of type 2/3. A digital date (type 4) names a service only when TMDB's note names it or
the film is on one subscription service and cannot be rented or bought; otherwise it is a digital release, nothing more.
"""
import argparse
import datetime as dt
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from not_cinema import IDS  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
LISTINGS, WATCH = ROOT / 'data/us/listings.json', ROOT / 'data/us/availability.json'
KINDS = ('flatrate', 'free', 'ads', 'rent', 'buy')
BACK, AHEAD = 100, 200          # days of cinema dates
CINEMA_PAGES, DIGITAL_PAGES = 25, 15
MIN_KEPT = 120                  # a shorter answer means the collection failed
# TMDB's many names for one service (with ads, through another shop's channel …) become one label; channels are left out.
SERVICES = (('Netflix', r'^Netflix'), ('Prime Video', r'^Amazon Prime Video'), ('Disney+', r'^Disney Plus'), ('HBO Max', r'^(HBO )?Max$|^HBO Max'), ('Hulu', r'^Hulu'),
            ('Apple TV+', r'^Apple TV( Plus|\+)?$'), ('Peacock', r'^Peacock'), ('Paramount+', r'^Paramount( Plus|\+)'), ('Starz', r'^Starz'), ('MUBI', r'^MUBI$'),
            ('Criterion Channel', r'^Criterion Channel'), ('Shudder', r'^Shudder$'), ('AMC+', r'^AMC( Plus|\+)'), ('MGM+', r'^MGM( Plus|\+)'), ('Crunchyroll', r'^Crunchyroll$'),
            ('Tubi', r'^Tubi'), ('Pluto TV', r'^Pluto'), ('The Roku Channel', r'^The Roku Channel'), ('Kanopy', r'^Kanopy'), ('Hoopla', r'^Hoopla'), ('YouTube', r'^YouTube( Free)?$'),
            ('Amazon Video', r'^Amazon Video$'), ('Apple TV Store', r'^(Apple iTunes|Apple TV Store)$'), ('Fandango at Home', r'^(Vudu|Fandango At Home)'), ('Google Play', r'^Google Play'))
# Wrestling and fight cards, television galas and parades, and fireplace loops: TMDB holds them as films, but they are broadcasts. Documentaries about them stay.
BROADCAST = re.compile(r'^(NJPW|PWJ|WWE|AEW|ROH|TNA|GCW|NXT|CMLL|UFC|PFL|CMA|CMT|ACM|NBC\s?\d+)\b|\bYule Log\b|^\d+(st|nd|rd|th) Annual\b|^Dancing With the Stars\b|\w Awards( \d{4})?$')
CHANNEL = re.compile(r'Channel$|Channel |on U-Next', re.I)
GENRES = {28: 'アクション', 12: 'アドベンチャー', 16: 'アニメーション', 35: 'コメディ', 80: '犯罪', 99: 'ドキュメンタリー', 18: 'ドラマ', 10751: 'ファミリー', 14: 'ファンタジー', 36: '履歴',
          27: 'ホラー', 10402: '音楽', 9648: '謎', 10749: 'ロマンス', 878: 'サイエンスフィクション', 10770: 'テレビ映画', 53: 'スリラー', 10752: '戦争', 37: '西洋'}


def service(name):
    name = str(name or '').strip()
    for label, pattern in SERVICES:
        if re.search(pattern, name, re.I) and (label in ('Criterion Channel', 'The Roku Channel') or not CHANNEL.search(name)):
            return label
    return None


def watch_groups(region):
    """Services by kind of offer, in TMDB's order, each once."""
    out = {}
    for kind in KINDS:
        rows = sorted((region or {}).get(kind) or [], key=lambda r: r.get('display_priority') or 0)
        out[kind] = list(dict.fromkeys(filter(None, (service(r.get('provider_name')) for r in rows))))
    return out


def us_dates(detail):
    rows = next((r.get('release_dates') or [] for r in (detail.get('release_dates') or {}).get('results', []) if r.get('iso_3166_1') == 'US'), [])
    cinema = sorted(((r['release_date'][:10], r) for r in rows if r.get('type') in (2, 3) and r.get('release_date')), key=lambda pair: (pair[0], -pair[1]['type']))  # two rows may share a day
    return cinema, sorted(((r['release_date'][:10], str(r.get('note') or '')) for r in rows if r.get('type') == 4 and r.get('release_date')))


def premiere_service(note, groups, in_cinemas):
    named = next((s for s in (service(part) for part in re.split(r'[,/&]| and ', note)) if s), None)
    if named:
        return named
    if not in_cinemas and len(groups['flatrate']) == 1 and not groups['rent'] and not groups['buy']:
        return groups['flatrate'][0]
    return None


def listing(detail, first, last, today):
    """One film's row, or None when it has no US date in the window."""
    if detail.get('adult') or detail.get('video') or not detail.get('poster_path') or detail.get('id') in IDS or 0 < (detail.get('runtime') or 0) <= 40:
        return None
    if BROADCAST.search(detail.get('title') or '') and all(g.get('id') != 99 for g in detail.get('genres', [])):
        return None
    cinema, digital = us_dates(detail)
    groups = watch_groups(((detail.get('watch/providers') or {}).get('results') or {}).get('US'))
    shown = [d for d, _ in cinema if first <= d <= last]
    online = [(d, note) for d, note in digital if first <= d <= last]
    if not shown and not online:
        return None
    crew, cast = (detail.get('credits') or {}).get('crew', []), (detail.get('credits') or {}).get('cast', [])
    director = next((p for p in crew if p.get('job') == 'Director'), {})
    first_year = str(detail.get('release_date') or '')[:4]
    row = {'id': detail['id'], 'year': int(first_year) if first_year.isdigit() else None, 'title': detail.get('title'), 'original_title': detail.get('original_title'), 'poster': detail['poster_path'], 'score': round(detail.get('vote_average') or 0, 3),
           'votes': detail.get('vote_count') or 0, 'popularity': round(detail.get('popularity') or 0, 2), 'runtime': detail.get('runtime') or 0, 'genres': [GENRES[g['id']] for g in detail.get('genres', []) if g.get('id') in GENRES],
           'countries': [c['name'] for c in detail.get('production_countries', []) if c.get('name')], 'director': director.get('name'), 'director_id': director.get('id'), 'cast': [p['name'] for p in cast[:4] if p.get('name')]}
    if shown:
        # Once it has opened, the first wide day (or else its first day) is its date; before that, the day it goes wide.
        wide = [d for d, r in cinema if r.get('type') == 3 and first <= d <= last]
        out = [d for d in shown if d <= today]
        row['cinema'] = min([d for d in wide if d <= today] or out or wide or shown)
    opened = [d for d, r in cinema if r.get('type') == 3] or [d for d, _ in cinema]
    if opened:
        row['first'] = opened[0]
    if online:
        row['digital'], note = online[0]
        name = premiere_service(note, groups, bool(cinema))
        if name:
            row['service'] = name
    return row


class Client:
    def __init__(self, key):
        self.key = key

    def get(self, path, **query):
        url = f'https://api.themoviedb.org/3{path}?' + urllib.parse.urlencode({'api_key': self.key, **query})
        for wait in (1, 3, 8, 0):
            try:
                with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Cinelva/1.0', 'Accept': 'application/json'}), timeout=25) as r:
                    return json.load(r)
            except urllib.error.HTTPError as error:
                if error.code == 404:
                    return {}
                if not wait:
                    raise RuntimeError(f'TMDB answered {error.code}') from None
            except (urllib.error.URLError, TimeoutError):
                if not wait:
                    raise RuntimeError('TMDB did not answer') from None
            time.sleep(wait)


def pages(client, path, limit, **query):
    first = client.get(path, page=1, **query)
    rows = list(first.get('results') or [])
    for number in range(2, min(int(first.get('total_pages') or 1), limit) + 1):
        rows += client.get(path, page=number, **query).get('results') or []
    return rows


def build_listings(client, now):
    today = (now - dt.timedelta(hours=5)).date()
    first, last = str(today - dt.timedelta(days=BACK)), str(today + dt.timedelta(days=AHEAD))
    common = {'region': 'US', 'language': 'en-US', 'include_adult': 'false', 'include_video': 'false', 'sort_by': 'popularity.desc'}
    playing = pages(client, '/movie/now_playing', 12, region='US', language='en-US')
    found = list(playing)
    half = str(today + dt.timedelta(days=21))
    for since, until in ((first, str(today)), (str(today), half), (half, last)):
        found += pages(client, '/discover/movie', CINEMA_PAGES // 2, with_release_type='2|3', **{'release_date.gte': since, 'release_date.lte': until}, **common)
        found += pages(client, '/discover/movie', DIGITAL_PAGES // 2, with_release_type='4', **{'release_date.gte': since, 'release_date.lte': until}, **common)
    ids = list(dict.fromkeys(m['id'] for m in found if m.get('id') and m.get('poster_path')))
    with ThreadPoolExecutor(max_workers=12) as pool:
        details = list(pool.map(lambda i: client.get(f'/movie/{i}', language='en-US', append_to_response='release_dates,credits,watch/providers'), ids))
    rows = [r for r in (listing(d, first, last, str(today)) for d in details if d.get('id')) if r]
    dated = {d['id']: us_dates(d)[0] for d in details if d.get('id')}
    # TMDB's list can hold films whose US date lies ahead (previews): "in cinemas" needs a US cinema date that has come.
    live = [m['id'] for m in playing if dated.get(m['id']) and dated[m['id']][0][0] <= str(today)]
    live = list(dict.fromkeys(live))
    return {'generated_at': now.isoformat(timespec='seconds'), 'region': 'US', 'source': 'TMDB release dates, now playing and watch providers (JustWatch)', 'window': [first, last], 'now_playing': live, 'movies': sorted(rows, key=lambda r: (r.get('cinema') or r.get('digital'), r['id']))}, {d['id']: d for d in details if d.get('id')}


class Watch:
    """data/us/availability.json: names and hours once, each film a short row that refers to them."""
    def __init__(self, path=WATCH):
        old = json.loads(path.read_text(encoding='utf-8')) if path.exists() else {}
        self.path, self.names, self.movies = path, [], {}
        for key, row in (old.get('movies') or {}).items():
            self.movies[key] = (row[0], [[old['names'][i] for i in kind] if kind else [] for kind in row[1:]])

    def put(self, movie_id, region, now):
        groups = watch_groups(region)
        self.movies[str(movie_id)] = (now.strftime('%Y-%m-%dT%H'), [groups[k] for k in KINDS])

    def save(self, now):
        names, at, out = [], {}, {}
        for key in sorted(self.movies, key=int):
            hour, groups = self.movies[key]
            row = [hour] + [[at.setdefault(n, len(at)) for n in group] if group else 0 for group in groups] + [0] * (len(KINDS) - len(groups))
            while len(row) > 1 and row[-1] == 0:
                row.pop()
            out[key] = row
        names = sorted(at, key=at.get)
        rows = ',\n'.join(f'"{k}":{json.dumps(v, separators=(",", ":"))}' for k, v in out.items())
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.path.write_text(f'{{"generated_at":"{now.isoformat(timespec="seconds")}","country":"US","source":"TMDB watch/providers (JustWatch)","kinds":{json.dumps(KINDS)},"names":{json.dumps(names)},"movies":{{\n{rows}\n}}}}\n', encoding='utf-8')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--all-watch', action='store_true', help='ask for every film the site lists (first run)')
    args = parser.parse_args()
    key = os.environ.get('TMDB_API_KEY', '').strip()
    if not key:
        sys.exit('TMDB_API_KEY is not configured')
    client, now = Client(key), dt.datetime.now(dt.timezone.utc)
    result, details = build_listings(client, now)
    if len(result['movies']) < MIN_KEPT or not result['now_playing']:
        sys.exit(f"Only {len(result['movies'])} films; keeping the previous files")
    LISTINGS.parent.mkdir(parents=True, exist_ok=True)
    rows = ',\n'.join(json.dumps(m, ensure_ascii=False, separators=(',', ':')) for m in result.pop('movies'))
    LISTINGS.write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':'))[:-1] + f',"movies":[\n{rows}\n]}}\n', encoding='utf-8')
    watch = Watch()
    for movie_id, detail in details.items():
        watch.put(movie_id, ((detail.get('watch/providers') or {}).get('results') or {}).get('US'), now)
    if args.all_watch:
        ids = [i for i in json.loads((ROOT / 'data/availability.json').read_text(encoding='utf-8'))['movies'] if i.isdigit() and i not in watch.movies]
        with ThreadPoolExecutor(max_workers=16) as pool:
            for movie_id, answer in zip(ids, pool.map(lambda i: client.get(f'/movie/{i}/watch/providers'), ids)):
                watch.put(movie_id, (answer.get('results') or {}).get('US'), now)
    watch.save(now)
    print(f"US listings: {rows.count(chr(10)) + 1} films, {len(result['now_playing'])} in cinemas; watch data for {len(watch.movies)} films")


if __name__ == '__main__':
    main()
