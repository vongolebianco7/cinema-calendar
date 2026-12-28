"""Find Japanese titles for films our data still lists in another script (Hangul, Devanagari, Cyrillic, Thai ...).

TMDB answers with the original title when a film has no Japanese translation, but often lists the Japanese
release title under "alternative titles (JP)". Films still missing are looked up in Wikidata by TMDB id: the
Japanese Wikipedia article name first, then the Japanese label. Approved APIs only, rate limited, no scraping.
Films without one show their English title and are asked about again after RECHECK_DAYS.
When the default poster is in another script and no Japanese one exists, an English or textless one is noted too. The file is written only after the run succeeds.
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
VERSION = 4  # Raise it to ask about every film again.
JAPANESE = re.compile(r'[\u3040-\u30ff\u4e00-\u9fff]')
# Characters written only in simplified Chinese: a title with one is not Japanese (不说话的爱).
CHINESE = re.compile('[们说话这对开关门见车马鸟鱼东乐师华从习书买仅众优伤传乡妈让谁谈赵钱铁长阳阴飞风龙齐决寻诀给济广庆运镖赛爱时间亲战场电贝剑军红绿蓝纪报约级维结绝续终练绍经织问题头颜颗额顾顿预领验骄骗银错锋锁镇镜闪闯闻阅队际陆陈险隐难]')
KANA = re.compile(r'[\u3040-\u30ff]')
# Any letter outside Latin; signs and digits do not count.
OTHER_SCRIPT = re.compile(r'[\u0370-\u1dff\ua000-\ud7ff]')
SKIP = {'en-catalog.json', 'best10-en.json', 'ja-titles.json'}


def is_japanese(title):
    title = str(title or '')
    return bool(KANA.search(title) or JAPANESE.search(title) and not CHINESE.search(title))


def needs_title(title):
    title = str(title or '')
    return bool(OTHER_SCRIPT.search(title) or CHINESE.search(title)) and not is_japanese(title)


def kanji_only(title):
    """国宝 or 無間道: the characters alone cannot tell Japanese from Chinese, so TMDB is asked for the language."""
    return is_japanese(title) and not KANA.search(str(title))


def film_ids(root=ROOT, wanted=needs_title):
    """Ids of every film shown somewhere under a title Japanese readers cannot read (or another kind of title)."""
    found = set()

    def walk(node, key=''):
        if isinstance(node, dict):
            # Some files list films as {id: row} without repeating the id in the row.
            film = node.get('tmdbId') or node.get('tmdb_id') or node.get('id') or key
            if str(film or '').isdigit() and wanted(node.get('title')):
                found.add(str(film))
            for name, value in node.items():
                walk(value, name)
        elif isinstance(node, list):
            for value in node:
                walk(value)

    for path in sorted((root / 'data').rglob('*.json')):
        if path.name not in SKIP:
            walk(json.loads(path.read_text(encoding='utf-8')))
    return sorted(found, key=int)


def untranslated_chinese(detail):
    """A Chinese-language film whose kanji title is only the original one, with no Japanese translation behind it."""
    detail = detail or {}
    if detail.get('original_language') not in ('zh', 'cn') or not kanji_only(detail.get('title')) or detail['title'] != detail.get('original_title'):
        return False
    rows = (detail.get('translations') or {}).get('translations', [])
    return not any(r.get('iso_639_1') == 'ja' and (r.get('data') or {}).get('title') for r in rows)


def pick_title(detail):
    """TMDB's own Japanese title first, then the plain JP alternative title before working or variant ones."""
    detail = detail or {}
    if is_japanese(detail.get('title')) and not untranslated_chinese(detail):
        return article_title(detail['title'])
    rows = [r for r in (detail.get('alternative_titles') or {}).get('titles', [])
            if r.get('iso_3166_1') == 'JP' and is_japanese(r.get('title'))]
    rows.sort(key=lambda r: bool(r.get('type')))
    return article_title(rows[0]['title']) if rows else ''


def pick_english(detail):
    rows = ((detail or {}).get('translations') or {}).get('translations', [])
    names = [str((r.get('data') or {}).get('title') or '').strip() for r in rows if r.get('iso_639_1') == 'en']
    return next((n for n in names if n and not needs_title(n)), '')


def pick_poster(detail):
    """[default poster, readable stand-in], or None when the default one is already fine."""
    detail = detail or {}
    default, rows = detail.get('poster_path'), (detail.get('images') or {}).get('posters', [])
    # The list only holds Japanese, English and textless posters: a default outside it is in another language.
    if not default or any(r.get('file_path') == default or r.get('iso_639_1') == 'ja' for r in rows):
        return None
    rows = sorted(rows, key=lambda r: (r.get('iso_639_1') != 'en', -(r.get('vote_count') or 0), -(r.get('vote_average') or 0)))
    return [default, rows[0]['file_path']] if rows else None


class JapaneseClient(Client):
    def query(self):
        return urllib.parse.urlencode({'api_key': self.key, 'language': 'ja-JP', 'append_to_response': 'alternative_titles,translations,images',
                                       'include_image_language': 'ja,en,null'})


WIKIDATA = 'https://query.wikidata.org/sparql'
AGENT = 'CinelvaTitleBot/1.0 (https://cinelva.app/credits; https://github.com/vongolebianco7/cinema-calendar)'


def article_title(name):
    """「母なる証明 (映画)」 -> 「母なる証明」"""
    name = re.sub(r'[\ufeff\u200b]', '', name or '').replace('\u3000', ' ').strip()
    name = re.sub(r'\s*\([A-Z][^()]*[ôûîâêōū][^()]*\)$', '', name)  # romanised copy: 「盗聴犯 (Tôchôhan)」
    return re.sub(r'\s*[(（][^()（）]*(?:映画|フィルム|作品)[^()（）]*[)）]$', '', name)


def pick_wikidata(rows):
    """{tmdb id: title}. An id that points at two different works is left out."""
    found = {}
    for row in rows:
        film = row['tmdb']['value']
        name = article_title(row.get('article', {}).get('value')) or article_title(row.get('label', {}).get('value'))
        if is_japanese(name):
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
    saved = json.loads(OUT.read_text(encoding='utf-8')) if OUT.exists() else {}
    known = saved.get('films', {}) if saved.get('version') == VERSION else {}
    client = JapaneseClient(key)
    # Kanji-only titles are asked about once: `japanese` keeps the ids that turned out fine.
    kanji = film_ids(wanted=kanji_only)
    japanese = set(saved.get('japanese', []) if saved.get('version') == VERSION else [])
    unsure = [i for i in kanji if int(i) not in japanese and i not in known]
    with ThreadPoolExecutor(max_workers=8) as pool:
        chinese = {i for i, d in zip(unsure, pool.map(client.movie, unsure)) if untranslated_chinese(d)}
    japanese = (japanese & {int(i) for i in kanji}) | {int(i) for i in unsure if i not in chinese}
    ids = sorted({*film_ids(), *chinese, *(i for i in kanji if i in known)}, key=int)
    wanted = [i for i in ids if due(known.get(i), today)]
    with ThreadPoolExecutor(max_workers=8) as pool:
        details = dict(zip(wanted, pool.map(client.movie, wanted)))
    titles = {i: pick_title(d) for i, d in details.items()}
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
            if 'title' not in films[i] and pick_english(details[i]):
                films[i]['en'] = pick_english(details[i])
            if details[i] and ('en' in films[i] or i in chinese):
                films[i]['from'] = details[i]['title']
            if pick_poster(details[i]):
                films[i]['poster'] = pick_poster(details[i])
        elif i in known:
            films[i] = known[i]
    rows = ',\n'.join(f'{json.dumps(i)}:{json.dumps(row, ensure_ascii=False, separators=(",", ":"))}' for i, row in films.items())
    OUT.write_text(f'{{"source":"TMDB, Wikidata","version":{VERSION},"japanese":{json.dumps(sorted(japanese), separators=(",", ":"))},"films":{{\n' + rows + '\n}}\n', encoding='utf-8')
    print(f'{sum("title" in r for r in films.values())} of {len(films)} films have a Japanese title; asked TMDB about {len(wanted)}')


if __name__ == '__main__':
    main()
