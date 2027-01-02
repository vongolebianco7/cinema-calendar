"""The film that led the box office of each weekend, country by country, for the third layer of the globe.

Usage: python scripts/build_number_ones.py [--all]
Reads the tables "List of YYYY box office number-one films in ..." of the English Wikipedia and, for the countries it does not follow, the
same lists of the Chinese, French and Russian ones (CC BY-SA 4.0; only weekend, country and film are taken), finds the films on TMDB by way of Wikidata (CC0), and writes data/number-ones.json:
  first   the Sunday of the first week
  places  [Japanese name, English name, lat, lng]
  films   [TMDB number, Japanese title, year, poster, votes, score, English title or 0 if it is the same]
  weeks   for each week the film of each country in the order of the places, counted from 0, -1 where none is known
Without --all only the lists of the last two years are read again; older weeks stay as they are.
"""
import datetime
import json
import os
import re
import sys
import threading
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter, defaultdict
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'data/number-ones.json'
SINCE = 2008
# Lists of other Wikipedias, asked after the English ones and only for the weeks those leave open. A weekend list comes before that of a whole week.
OTHERS = [('zh', '{}年中国内地一周电影票房冠军列表', 'CN'), ('zh', '{}年中國內地一周電影票房冠軍列表', 'CN'), ('zh', '{}年香港週末電影票房冠軍列表', 'HK'), ('zh', '{}年香港一週電影票房冠軍列表', 'HK'),
          ('zh', '{}年台灣週末電影票房冠軍列表', 'TW'), ('zh', '{}年台北週末電影票房冠軍列表', 'TW'), ('zh', '{}年韓國週末電影票房冠軍列表', 'KR'), ('fr', 'Box-office France {}', 'FR'),
          ('ru', 'Список лидеров кинопроката России {} года', 'RU'), ('ru', 'Список лидеров кинопроката СНГ {} года', 'RU')]
SEARCH = {'en': 'en-US', 'zh': 'zh-TW', 'fr': 'fr-FR', 'ru': 'ru-RU'}
AGENT = {'User-Agent': 'CinelvaMovieMap/1.0 (https://cinelva.app; non-commercial film site)'}
CODES = {'Argentina': 'AR', 'Australia': 'AU', 'Austria': 'AT', 'Belgium': 'BE', 'Brazil': 'BR', 'Canada': 'CA', 'Chile': 'CL', 'China': 'CN', 'Colombia': 'CO', 'Ecuador': 'EC', 'France': 'FR', 'Germany': 'DE', 'Greece': 'GR',
         'Hong Kong': 'HK', 'India': 'IN', 'Indonesia': 'ID', 'Ireland': 'IE', 'Italy': 'IT', 'Japan': 'JP', 'Lithuania': 'LT', 'Mexico': 'MX', 'Netherlands': 'NL', 'New Zealand': 'NZ', 'Pakistan': 'PK', 'Paraguay': 'PY', 'Philippines': 'PH',
         'Poland': 'PL', 'Romania': 'RO', 'South Korea': 'KR', 'Spain': 'ES', 'Taipei': 'TW', 'Taiwan': 'TW', 'Thailand': 'TH', 'Turkey': 'TR', 'United Kingdom': 'GB', 'United States': 'US', 'Venezuela': 'VE'}
JA = re.compile('[ぁ-ゖァ-ヺ\u3400-\u9fff]')
LATIN = re.compile(r'^[\x20-\x7e\u00a0-\u024f\u1e00-\u1eff\u2010-\u2030\u2150-\u218f]+$')
lock, last = threading.Lock(), [0.0]


def tmdb(path, key, **query):
    url = f'https://api.themoviedb.org/3/{path}?' + urllib.parse.urlencode({'api_key': key, **query})
    for attempt in range(6):
        with lock:
            wait = 0.03 - (time.monotonic() - last[0])
            if wait > 0:
                time.sleep(wait)
            last[0] = time.monotonic()
        try:
            with urllib.request.urlopen(url, timeout=30) as response:
                return json.load(response)
        except urllib.error.HTTPError as error:
            if error.code not in (429, 500, 502, 503, 504):
                raise RuntimeError(f'TMDB answered {error.code} for {path}') from None
            time.sleep(int(error.headers.get('Retry-After') or 2 ** attempt))
        except (urllib.error.URLError, TimeoutError):
            time.sleep(2 ** attempt)
    raise RuntimeError(f'TMDB did not answer for {path}')


def title_of(ja, en):
    """A title a Japanese reader can read: the Japanese one, otherwise the English one; None for other scripts."""
    title = (ja.get('title') or '').strip()
    if JA.search(title) and ja.get('original_language') not in ('zh', 'cn') or JA.search(title) and title != ja.get('original_title'):
        return title
    english = ((en or {}).get('title') or '').strip()
    return english if LATIN.match(english) else title if LATIN.match(title) else None


def wiki(host='en.wikipedia.org', **query):
    # Wikidata counts the delay of its query service as lag, which says nothing about plain reads; the pause between requests stays.
    lag = {'maxlag': 5} if host.endswith('wikipedia.org') else {}
    url = f'https://{host}/w/api.php?' + urllib.parse.urlencode({'format': 'json', 'formatversion': 2, **lag, **query})
    for attempt in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=60) as response:
                answer = json.load(response)
            if answer.get('error', {}).get('code') != 'maxlag':
                time.sleep(0.4)
                return answer
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError):
            pass
        time.sleep(4 * (attempt + 1))
    raise RuntimeError('Wikipedia did not answer')


class Tables(HTMLParser):
    def __init__(s): super().__init__(); s.out=[]; s.t=None; s.cell=None; s.depth=0; s.skip=0; s.year=''; s.head=None
    def handle_starttag(s, tag, a):
        a=dict(a)
        if tag in('style','script') or tag=='sup' : s.skip+=1
        if tag=='table':
            s.depth+=1
            if s.depth==1 and 'wikitable' in (a.get('class') or ''): s.t=[]
        elif s.t is not None and s.depth==1:
            if tag=='tr': s.t.append([])
            elif tag in('td','th') and s.t: s.cell={'x':'','l':[],'r':int(re.sub(r'\D','',a.get('rowspan','1')) or 1),'c':int(re.sub(r'\D','',a.get('colspan','1')) or 1),'h':tag=='th'}; s.t[-1].append(s.cell)
            elif tag=='a' and s.cell is not None and (a.get('href') or '').startswith('/wiki/') and ':' not in a['href'].split('/wiki/')[1][:12]: s.cell['l'].append([urllib.parse.unquote(a['href'][6:]),len(s.cell['x'])])
            elif tag=='br' and s.cell is not None: s.cell['x']+=' '
    def handle_endtag(s, tag):
        if tag in('style','script','sup'): s.skip=max(0,s.skip-1)
        if tag=='table':
            if s.depth==1 and s.t is not None: s.out.append(s.t); s.t=None; s.cell=None
            s.depth-=1
        elif tag in('td','th') and s.depth==1: s.cell=None
    def handle_data(s, d):
        if s.cell is not None and not s.skip: s.cell['x']+=d
def grid(t):
    rows=[]; hang={}
    for r in t:
        line=[]; k=0; cells=iter(r)
        while True:
            if k in hang and hang[k][0]>0:
                hang[k][0]-=1; line.append(hang[k][1]); k+=1; continue
            c=next(cells,None)
            if c is None:
                if any(j>=k and v[0]>0 for j,v in hang.items()): line.append(['',[],False]); k+=1; continue
                break
            v=[' '.join(c['x'].split())[:160],[l for l,_ in c['l']][:4],c['h']]
            for _ in range(min(c['c'],12)): hang[k]=[c['r']-1,v]; line.append(v); k+=1
        rows.append(line)
    return rows


MON={m:i+1 for i,m in enumerate('january february march april may june july august september october november december'.split())};MON.update({k[:3]:v for k,v in list(MON.items())});MON['sept']=9
MON.update({name: n for months in ('janvier février mars avril mai juin juillet août septembre octobre novembre décembre', 'января февраля марта апреля мая июня июля августа сентября октября ноября декабря') for n, name in enumerate(months.split(), 1)})
def date(s,y):
  s=s.replace('\xa0',' ').lower();f=[]
  for m in re.finditer(r'(\d{1,2})(?:st|nd|rd|th|er)?\.? ?(?:of )?([a-zа-яàâéèêëîïôûü]{3,9})\.?,? ?(\d{4})?|([a-z]{3,9})\.? (\d{1,2})(?:st|nd|rd|th)?(?:, ?| )?(\d{4})?',s):
    a=(m[1],m[2],m[3]) if m[1] else (m[5],m[4],m[6])
    if a[1] in MON:f.append((int(a[0]),MON[a[1]],a[2]))
  m=re.search(r'(\d{4})-(\d\d)-(\d\d)',s)
  # 12月22日－12月28日 counts by its last day.
  east=re.findall(r'(?:(\d{4})年)?(\d{1,2})月(\d{1,2})日',s)
  if east and not m:
    try:return datetime.date(int(east[-1][0] or y),int(east[-1][1]),int(east[-1][2]))
    except ValueError:return None
  if m:return datetime.date(*map(int,m.groups()))
  m=re.search(r'\b(\d{1,2})[./](\d{1,2})[./](\d{4})',s)
  if m:
    try:return datetime.date(int(m[3]),int(m[2]),int(m[1]))
    except:return None
  if not f:return None
  # "January 2–4" ends on the 4th
  dd,mm,yy=f[-1];r=re.search(r'([a-z]{3,9})\.? (\d{1,2}) ?[–—-] ?(\d{1,2})\b',s)
  if r and r[1] in MON and len(f)==1:dd=int(r[3])
  yy=int(yy) if yy else y
  try:return datetime.date(yy,mm,dd)
  except:return None


CLOSED = re.compile(r'^(tba|tbd|[-–— ]*n/?a|[-–—?]*|no data.*|.*(closed|suspended|covid|pandemic|lockdown|not available|no release|不適用|不适用|關閉|关闭|нет данных|закрыт|fermeture|fermés|confinement).*)$', re.I)


FILM = re.compile('film|movie|title|片名|电影|電影|фильм', re.I)
WHEN = re.compile('date|week|semaine|日期|дата', re.I)


def read_list(title, tables, year, today):
    """{Sunday: (film, article or None)} of one list."""
    found = {}
    for g in tables:
        head = next((i for i, r in enumerate(g[:3]) if any(FILM.search(x[0]) for x in r) and any(WHEN.search(x[0]) for x in r)), None)
        if head is None:
            continue
        names = [x[0].lower() for x in g[head]]
        if re.search('rank|class|排名|место', ' '.join(names[:2])):
            continue
        film = next(i for i, x in enumerate(names) if FILM.search(x))
        when = next((i for i, x in enumerate(names) if re.search('date|日期|дата', x)), None)
        if when is None:
            when = next(i for i, x in enumerate(names) if WHEN.search(x))
        # French weeks run from Wednesday; a list that gives their first day means the weekend after it.
        later = datetime.timedelta(days=4 if 'à partir' in names[when] else 0)
        before = None
        for r in g[head + 1:]:
            if len(r) <= max(film, when):
                continue
            day = date(r[when][0], year)
            if not day:
                continue
            day += later
            if before and (before - day).days > 300:
                day = day.replace(year=day.year + 1)
            if abs(day.year - year) > 1 or day > today:
                continue
            before = day
            name = re.sub(r'^\{\{\|?ill\|([^|]+)\|.*$', r'\1', re.sub(r'\s*\[\w+\]$', '', re.sub(r'^[《「](.+?)[》」].*$', r'\1', r[film][0].strip(' †‡*'))))
            link = next(iter(r[film][1]), None)
            # A red link of the Chinese Wikipedia carries the English title along: 精武風雲－陳真（英语：Legend of the Fist）
            foreign = re.search(r'（(?:英语|英語)：(.+?)(?: \((?:\d{4}|film)[^)]*\))?）$', name)
            name = foreign[1] if foreign else name
            if CLOSED.match(name):
                continue
            sunday = day + datetime.timedelta(days=(6 - day.weekday()) % 7) if day.weekday() >= 3 else day - datetime.timedelta(days=day.weekday() + 1)
            found.setdefault(sunday, (name, link))
    return found


plain = lambda text: re.sub(r'[\W_]+', '', ''.join(c for c in unicodedata.normalize('NFKD', text or '').lower() if not unicodedata.combining(c)))


def main():
    key, today = os.environ['TMDB_API_KEY'], datetime.date.today()
    old = json.loads(OUT.read_text(encoding='utf-8')) if OUT.exists() and '--all' not in sys.argv else None
    years = range(today.year - 1 if old else SINCE, today.year + 1)
    lands = {row[0]: row for row in json.loads((ROOT / 'data/world-lands.json').read_text(encoding='utf-8'))}
    index = wiki(action='parse', page='Lists of box office number-one films', prop='links')['parse']['links']
    pages = {}
    for link in index:
        match = re.match(r'List of (\d{4}) box office number-one films in (?:the )?(.+)$', link['title'])
        if match and int(match[1]) in years and match[2] in CODES and link.get('exists', True):
            pages[link['title']] = (int(match[1]), CODES[match[2]])
    # A new year's list may exist before the overview names it.
    for name in {n for n in CODES if n not in ('Taiwan',)}:
        for year in (today.year - 1, today.year):
            pages.setdefault(f"List of {year} box office number-one films in {'the ' if name.startswith('United') or name in ('Netherlands', 'Philippines') else ''}{name}", (year, CODES[name]))
    raw = defaultdict(dict)
    for page, (year, land) in sorted(pages.items()):
        answer = wiki(action='parse', page=page, prop='text', redirects=1)
        if 'parse' not in answer:
            continue
        reader = Tables()
        reader.feed(answer['parse']['text'])
        for sunday, film in read_list(page, [grid(t) for t in reader.out], year, today).items():
            raw[sunday].setdefault(land, (*film, 'en'))
    for lang, name, land in OTHERS:
        for year in years:
            answer = wiki(f'{lang}.wikipedia.org', action='parse', page=name.format(year), prop='text', redirects=1)
            if 'parse' not in answer:
                continue
            reader = Tables()
            reader.feed(answer['parse']['text'])
            for sunday, film in read_list(name, [grid(t) for t in reader.out], year, today).items():
                raw[sunday].setdefault(land, (*film, lang))
    raw = {day: films for day, films in raw.items() if day.year >= SINCE and (not old or day.year >= today.year - 1)}
    # A title that is linked once is known everywhere.
    links = {}
    for films in raw.values():
        for name, link, lang in films.values():
            if link:
                links.setdefault((lang, plain(name)), link)
    wanted, items = defaultdict(set), {}
    for films in raw.values():
        for name, link, lang in films.values():
            if link or links.get((lang, plain(name))):
                wanted[lang].add(link or links[lang, plain(name)])
    for lang, titles in wanted.items():
        titles = sorted(titles)
        for k in range(0, len(titles), 50):
            # Chinese titles are linked in either script.
            query = wiki(f'{lang}.wikipedia.org', action='query', prop='pageprops', ppprop='wikibase_item', redirects=1, converttitles=1, titles='|'.join(titles[k:k + 50]))['query']
            move = {m['from']: m['to'] for kind in ('normalized', 'converted', 'redirects') for m in query.get(kind, [])}
            have = {page['title']: page.get('pageprops', {}).get('wikibase_item') for page in query.get('pages', [])}
            for link in titles[k:k + 50]:
                title = link.replace('_', ' ')
                for _ in range(5):
                    title = move.get(title, title)
                items[lang, link] = have.get(title)
    numbers, entities = {}, sorted({item for item in items.values() if item})
    for k in range(0, len(entities), 50):
        for item, entity in wiki('www.wikidata.org', action='wbgetentities', ids='|'.join(entities[k:k + 50]), props='claims')['entities'].items():
            value = [claim['mainsnak'].get('datavalue', {}).get('value') for claim in entity.get('claims', {}).get('P4947', [])]
            if value and value[0]:
                numbers[item] = int(value[0])
    searched, missed = {}, Counter()

    def number(name, link, lang, year):
        link = link or links.get((lang, plain(name)))
        if numbers.get(items.get((lang, link))):
            return numbers[items[lang, link]]
        if (name, year) not in searched:
            hit, head = None, re.split(r'\s*[:–—]\s+|\s+-\s+', name)[0]
            near = lambda row: abs(int((row.get('release_date') or '0')[:4] or 0) - year) <= 1
            for words, query in ((name, {'primary_release_year': year}), (name, {'primary_release_year': year - 1}), (name, {}), (head, {'primary_release_year': year}), (head, {'primary_release_year': year - 1})):
                rows = tmdb('search/movie', key, query=words, language=SEARCH[lang], include_adult='false', **query)['results']
                same = [row for row in rows if plain(words) and plain(words) in (plain(row['title']), plain(row['original_title'])) and abs(int((row.get('release_date') or '0')[:4] or 0) - year) <= 2]
                # TMDB also finds a film by its other titles: with the full name and the right year its first answer will do.
                if same or words == name and query and rows and near(rows[0]) and rows[0]['vote_count']:
                    hit = max(same, key=lambda row: row['popularity'])['id'] if same else rows[0]['id']
                    break
            searched[name, year] = hit
        if not searched[name, year]:
            missed[name] += 1
        return searched[name, year]

    weeks = {day: {land: film for land, (name, link, lang) in films.items() if (film := number(name, link, lang, day.year))} for day, films in raw.items()}
    rows = {}
    for film in sorted({film for films in weeks.values() for film in films.values()}):
        try:
            detail = tmdb(f'movie/{film}', key, language='ja-JP', append_to_response='translations')
        except RuntimeError as error:
            print(error)
            continue
        english = next((t['data'] for t in detail['translations']['translations'] if t['iso_639_1'] == 'en' and t['data'].get('title')), {})
        if not english.get('title') and detail['original_language'] == 'en':
            english = {'title': detail['original_title']}
        title = title_of(detail, english) or detail['original_title']
        if detail.get('adult') or not detail.get('poster_path'):
            continue
        name = english.get('title') or title
        rows[film] = [film, title, int((detail.get('release_date') or '0')[:4] or 0), detail['poster_path'], detail['vote_count'], round(detail['vote_average'], 1), name if name != title else 0]
    if old:
        first = datetime.date.fromisoformat(old['first'])
        codes = [next(code for code, land in lands.items() if land[1] == place[0]) for place in old['places']]
        for k, week in enumerate(old['weeks']):
            day = first + datetime.timedelta(days=7 * k)
            if day.year < today.year - 1:
                weeks[day] = {codes[n]: old['films'][film][0] for n, film in enumerate(week) if film >= 0}
        for row in old['films']:
            rows.setdefault(row[0], row)
    weeks = {day: {land: film for land, film in films.items() if film in rows} for day, films in weeks.items()}
    days = sorted(day for day, films in weeks.items() if films)
    order = [code for code in lands if any(code in films for films in weeks.values())]
    used = sorted({film for films in weeks.values() for film in films.values()}, key=lambda film: -rows[film][4])
    place = {film: n for n, film in enumerate(used)}
    first, last = days[0], days[-1]
    table = [[place[weeks[day][code]] if code in weeks.get(day, {}) else -1 for code in order] for day in (first + datetime.timedelta(days=7 * k) for k in range((last - first).days // 7 + 1))]
    if old and len(table) < len(old['weeks']) or len(order) < 20 or len(used) < 1000:
        raise SystemExit(f'only {len(table)} weeks, {len(order)} countries, {len(used)} films: the old file stays')
    OUT.write_text(json.dumps({'generated_at': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), 'source': 'Wikipedia (CC BY-SA 4.0); TMDB', 'first': first.isoformat(),
                               'places': [lands[code][1:] for code in order], 'films': [rows[film] for film in used], 'weeks': table}, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    print(len(table), 'weeks from', first, 'to', last, len(order), 'countries', len(used), 'films', OUT.stat().st_size, 'bytes; known', sum(f >= 0 for w in table for f in w), 'missed', sum(missed.values()), missed.most_common(25))


if __name__ == '__main__':
    main()
