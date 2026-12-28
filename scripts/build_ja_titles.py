"""Find Japanese titles for films our data still lists in another script (Hangul, Devanagari, Cyrillic, Thai ...).

TMDB answers with the original title when a film has no Japanese translation, but often lists the Japanese
release title under "alternative titles (JP)". Approved TMDB API only, rate limited, no scraping.
Films without one are asked about again after RECHECK_DAYS. The file is written only after the run succeeds.
"""
import datetime
import json
import os
import re
import sys
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from build_best10_en import Client

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'data/ja-titles.json'
RECHECK_DAYS = 14
JAPANESE = re.compile(r'[\u3040-\u30ff\u4e00-\u9fff]')
# Any letter outside Latin; signs and digits do not count.
OTHER_SCRIPT = re.compile(r'[\u0370-\u1dff\ua000-\ud7ff]')
SKIP = {'en-catalog.json', 'best10-en.json', 'ja-titles.json'}


def needs_title(title):
    title = str(title or '')
    return bool(OTHER_SCRIPT.search(title)) and not JAPANESE.search(title)


def film_ids(root=ROOT):
    """Ids of every film shown somewhere under a title Japanese readers cannot read."""
    found = set()

    def walk(node):
        if isinstance(node, dict):
            film = node.get('tmdbId') or node.get('id')
            if str(film or '').isdigit() and needs_title(node.get('title')):
                found.add(str(film))
            for value in node.values():
                walk(value)
        elif isinstance(node, list):
            for value in node:
                walk(value)

    for path in sorted((root / 'data').rglob('*.json')):
        if path.name not in SKIP:
            walk(json.loads(path.read_text(encoding='utf-8')))
    return sorted(found, key=int)


def pick_title(detail):
    """TMDB's own Japanese title first, then the plain JP alternative title before working or variant ones."""
    detail = detail or {}
    if JAPANESE.search(str(detail.get('title') or '')):
        return detail['title'].strip()
    rows = [r for r in (detail.get('alternative_titles') or {}).get('titles', [])
            if r.get('iso_3166_1') == 'JP' and JAPANESE.search(str(r.get('title') or ''))]
    rows.sort(key=lambda r: bool(r.get('type')))
    return rows[0]['title'].strip() if rows else ''


class JapaneseClient(Client):
    def query(self):
        return urllib.parse.urlencode({'api_key': self.key, 'language': 'ja-JP', 'append_to_response': 'alternative_titles'})


def due(row, today):
    if not row:
        return True
    if row.get('title'):
        return False
    return (today - datetime.date.fromisoformat(row['checked'])).days >= RECHECK_DAYS


def main():
    key = os.environ.get('TMDB_API_KEY', '').strip()
    if not key:
        sys.exit('TMDB_API_KEY is not configured')
    today = datetime.date.today()
    known = json.loads(OUT.read_text(encoding='utf-8')).get('films', {}) if OUT.exists() else {}
    ids = film_ids()
    wanted = [i for i in ids if due(known.get(i), today)]
    client = JapaneseClient(key)
    with ThreadPoolExecutor(max_workers=8) as pool:
        titles = dict(zip(wanted, pool.map(lambda i: pick_title(client.movie(i)), wanted)))
    films = {}
    for i in ids:
        if i in titles:
            films[i] = {'title': titles[i]} if titles[i] else {'checked': today.isoformat()}
        else:
            films[i] = known[i]
    rows = ',\n'.join(f'{json.dumps(i)}:{json.dumps(row, ensure_ascii=False, separators=(",", ":"))}' for i, row in films.items())
    OUT.write_text('{"source":"TMDB","films":{\n' + rows + '\n}}\n', encoding='utf-8')
    print(f'{sum("title" in r for r in films.values())} of {len(films)} films have a Japanese title; asked TMDB about {len(wanted)}')


if __name__ == '__main__':
    main()
