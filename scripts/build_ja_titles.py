"""Find Japanese titles for films our data still lists in another script (Hangul, Devanagari, Cyrillic, Thai ...).

TMDB answers with the original title when a film has no Japanese translation, but often lists the Japanese
release title under "alternative titles (JP)". Films still missing are looked up in Wikidata by TMDB id: the
Japanese Wikipedia article name first, then the Japanese label. Approved APIs only, rate limited, no scraping.
Films without one are asked about again after RECHECK_DAYS. The file is written only after the run succeeds.
"""
import datetime
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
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
        return article_title(detail['title'])
    rows = [r for r in (detail.get('alternative_titles') or {}).get('titles', [])
            if r.get('iso_3166_1') == 'JP' and JAPANESE.search(str(r.get('title') or ''))]
    rows.sort(key=lambda r: bool(r.get('type')))
    return article_title(rows[0]['title']) if rows else ''


class JapaneseClient(Client):
    def query(self):
        return urllib.parse.urlencode({'api_key': self.key, 'language': 'ja-JP', 'append_to_response': 'alternative_titles'})


WIKIDATA = 'https://query.wikidata.org/sparql'
AGENT = 'CinelvaTitleBot/1.0 (https://cinelva.app/credits; https://github.com/vongolebianco7/cinema-calendar)'


def article_title(name):
    """「母なる証明 (映画)」 -> 「母なる証明」"""
    name = re.sub(r'[\ufeff\u200b]', '', name or '').replace('\u3000', ' ').strip()
    return re.sub(r'\s*[(（][^()（）]*(?:映画|フィルム|作品)[^()（）]*[)）]$', '', name)


def pick_wikidata(rows):
    """{tmdb id: title}. An id that points at two different works is left out."""
    found = {}
    for row in rows:
        film = row['tmdb']['value']
        name = article_title(row.get('article', {}).get('value')) or article_title(row.get('label', {}).get('value'))
        if JAPANESE.search(name):
            found.setdefault(film, {})[row['item']['value']] = name
    return {film: next(iter(names.values())) for film, names in found.items() if len(names) == 1}


def wikidata_titles(ids, size=200):
    titles = {}
    for start in range(0, len(ids), size):
        values = ' '.join(f'"{int(i)}"' for i in ids[start:start + size])
        query = f"""SELECT ?tmdb ?item ?article ?label WHERE {{
 VALUES ?tmdb {{ {values} }} ?item wdt:P4947 ?tmdb.
 OPTIONAL {{ ?page schema:about ?item; schema:isPartOf <https://ja.wikipedia.org/>; schema:name ?article. }}
 OPTIONAL {{ ?item rdfs:label ?label. FILTER(LANG(?label)="ja") }} }}"""
        request = urllib.request.Request(WIKIDATA, urllib.parse.urlencode({'query': query}).encode(),
                                         {'User-Agent': AGENT, 'Accept': 'application/sparql-results+json'})
        with urllib.request.urlopen(request, timeout=90) as response:
            titles.update(pick_wikidata(json.load(response)['results']['bindings']))
        time.sleep(3)
    return titles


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
    missing = [i for i in wanted if not titles[i]]
    try:
        extra = wikidata_titles(missing)
    except (OSError, ValueError, KeyError) as error:
        # Never blocks the daily run: these films are simply asked about again next time.
        print(f'Wikidata skipped: {error}')
        for i in missing:
            titles.pop(i)
        extra = {}
    films = {}
    for i in ids:
        if i in titles:
            films[i] = {'title': titles[i]} if titles[i] else {'title': extra[i], 'source': 'wikidata'} if i in extra else {'checked': today.isoformat()}
        elif i in known:
            films[i] = known[i]
    rows = ',\n'.join(f'{json.dumps(i)}:{json.dumps(row, ensure_ascii=False, separators=(",", ":"))}' for i, row in films.items())
    OUT.write_text('{"source":"TMDB, Wikidata","films":{\n' + rows + '\n}}\n', encoding='utf-8')
    print(f'{sum("title" in r for r in films.values())} of {len(films)} films have a Japanese title; asked TMDB about {len(wanted)}')


if __name__ == '__main__':
    main()
