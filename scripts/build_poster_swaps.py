"""Find readable posters for films our data shows with one in another language (Korean, Chinese, French ...).

A Japanese poster registered on TMDB always wins. Without one, an English or textless poster stands in, but never a
nearly blank picture such as a black teaser with only the title on it: then the original poster stays.
Japanese, English and textless posters already in our data are left alone. Approved TMDB API and image host only,
rate limited. Films of this and last year are asked about every day, all others once a week. The file is written only
after the run succeeds.
"""
import datetime
import io
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from build_best10_en import Client

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'data/poster-swaps.json'
VERSION = 1  # Raise it to ask about every film again.
FULL_DAYS = 7
POSTER = re.compile(r'/[\w-]{20,}\.(?:jpg|jpeg|png|webp)$', re.I)
SKIP = {'en-catalog.json', 'best10-en.json', 'ja-titles.json', 'poster-ja.json', 'poster-swaps.json', 'title-literal.json'}
BLANK_SHARE = 0.75


def shown_posters(root=ROOT):
    """({film id: posters shown for it}, ids from this and last year's lists)"""
    found, recent = defaultdict(set), set()
    years = {f'{datetime.date.today().year - n}.json' for n in (0, 1)}

    def walk(node, key, new):
        if isinstance(node, dict):
            film = str(node.get('tmdbId') or node.get('tmdb_id') or node.get('id') or key)
            match = POSTER.search(str(node.get('poster') or node.get('poster_path') or ''))
            if match and film.isdigit() and node.get('title'):
                found[film].add(match.group())
                if new:
                    recent.add(film)
            for name, value in node.items():
                walk(value, name, new)
        elif isinstance(node, list):
            # Rows of a list are not named by its key: in the yearly charts that is the year ("2003" is a film's number on TMDB too).
            for value in node:
                walk(value, '', new)

    for path in sorted((root / 'data').rglob('*.json')):
        if path.name not in SKIP and 'quiz' not in path.name:
            new = path.name in ('movies.json', 'theatrical.json', 'now_playing.json') or path.parent.name == 'best10-candidates' and path.name in years
            walk(json.loads(path.read_text(encoding='utf-8')), '', new)
    return found, recent


def candidates(rows):
    """Japanese posters if there are any, else English and then textless ones; the most voted first."""
    order = lambda r: (r.get('iso_639_1') != 'en', -(r.get('vote_count') or 0), -(r.get('vote_average') or 0))
    japanese = [r for r in rows if r.get('iso_639_1') == 'ja']
    return [r['file_path'] for r in sorted(japanese or rows, key=order) if r.get('file_path')][:4]


def mostly_blank(data):
    """True when one flat colour covers most of the picture."""
    from PIL import Image
    image = Image.open(io.BytesIO(data)).convert('RGB').resize((48, 72))
    levels = defaultdict(int)
    for red, green, blue in image.getdata():
        levels[red // 24, green // 24, blue // 24] += 1
    # Compression noise can split one colour over two neighbouring levels.
    return sum(sorted(levels.values())[-2:]) / (48 * 72) >= BLANK_SHARE


def download(path):
    for attempt in range(4):
        try:
            with urllib.request.urlopen(f'https://image.tmdb.org/t/p/w154{path}', timeout=30) as response:
                return response.read()
        except urllib.error.HTTPError as error:
            if error.code == 404:
                return None
        except (urllib.error.URLError, TimeoutError):
            pass
        time.sleep(2 ** attempt)
    return None


def usable(path):
    data = download(path)
    return bool(data) and not mostly_blank(data)


def pick_swaps(shown, detail, check=usable):
    """{poster shown now: readable one} for the posters of one film that are in another language."""
    rows = ((detail or {}).get('images') or {}).get('posters', [])
    # TMDB was asked for Japanese, English and textless posters only.
    readable = {r.get('file_path') for r in rows}
    unreadable = sorted(p for p in shown if p not in readable)
    if not unreadable:
        return {}
    best = next((p for p in candidates(rows) if check(p)), None)
    return {p: best for p in unreadable} if best else {}


class PosterClient(Client):
    def query(self):
        return urllib.parse.urlencode({'api_key': self.key, 'language': 'ja-JP', 'append_to_response': 'images',
                                       'include_image_language': 'ja,en,null'})


def main():
    key = os.environ.get('TMDB_API_KEY', '').strip()
    if not key:
        sys.exit('TMDB_API_KEY is not configured')
    today = datetime.date.today()
    saved = json.loads(OUT.read_text(encoding='utf-8')) if OUT.exists() else {}
    if saved.get('version') != VERSION:
        saved = {}
    shown, recent = shown_posters()
    full = not saved or (today - datetime.date.fromisoformat(saved['full'])).days >= FULL_DAYS
    wanted = sorted(shown if full else recent, key=int)
    client = PosterClient(key, interval=0.03)

    def ask(film):
        return pick_swaps(shown[film], client.movie(film))

    with ThreadPoolExecutor(max_workers=8) as pool:
        fresh = dict(zip(wanted, pool.map(ask, wanted)))
    films = {}
    for film in sorted(shown, key=int):
        row = fresh[film] if film in fresh else saved.get('films', {}).get(film)
        row = {old: new for old, new in (row or {}).items() if old in shown[film]}
        if row:
            films[film] = row
    rows = ',\n'.join(f'{json.dumps(i)}:{json.dumps(row, separators=(",", ":"))}' for i, row in films.items())
    head = {'source': 'TMDB', 'version': VERSION, 'full': today.isoformat() if full else saved['full']}
    OUT.write_text(json.dumps(head)[:-1] + ',"films":{\n' + rows + '\n}}\n', encoding='utf-8')
    print(f'{len(films)} films get a readable poster; asked TMDB about {len(wanted)} of {len(shown)}')


if __name__ == '__main__':
    main()
