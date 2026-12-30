"""How much a film's story has to do with each place it is listed under, for films listed under several.

Usage: python scripts/count_place_mentions.py   (after build_movie_settings.py --every)
Reads the film's article through the Wikipedia API, one request at a time, and keeps only two numbers per place: how often its
name occurs in the introduction and in the plot. No text is stored. Films looked at before are not read again.
build_movie_settings.py uses the numbers to leave out places that only appear in passing.
"""
import datetime
import json
import re
import time
from pathlib import Path

from build_movie_settings import sparql, wiki

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'data/movie-map-mentions.json'
PLOT = {'en': re.compile(r'plot|synopsis|story|summary|premise', re.I), 'ja': re.compile(r'あらすじ|ストーリー|物語|内容')}
TAIL = re.compile(r'\s+(?:City|Prefecture|County|Province|Region|Oblast|Governorate|Metropolis|District|Island|Islands|Desert)$')


def sections(text, language):
    """(introduction, plot) of an article in plain text."""
    parts = re.split(r'^==([^=].*?)==\s*$', text, flags=re.M)
    plot, depth = '', PLOT[language]
    for title, body in zip(parts[1::2], parts[2::2]):
        if depth.search(title) and len(title.strip()) < 24:
            plot += body
    return parts[0], plot


def names_of(name, en, language):
    if language == 'ja':
        return {name, re.sub(r'(?<=..)[都府県市区]$', '', name)}
    plain = re.sub(r',.*| \(.*', '', en)
    return {plain, TAIL.sub('', plain)}


def count(text, names, language):
    # The longest name first, so "New York City" is one mention and not two.
    words = '|'.join(re.escape(n) for n in sorted(names, key=len, reverse=True) if len(n) > 1)
    if not words:
        return 0
    return len(re.findall(words if language == 'ja' else rf'\b(?:{words})\b', text))


def articles(films):
    """{film: {'en': title, 'ja': title}} by TMDB number."""
    found = {}
    for n in range(0, len(films), 300):
        values = ' '.join(f'"{f}"' for f in films[n:n + 300])
        for row in sparql(f'SELECT ?id ?en ?ja WHERE {{ VALUES ?id {{ {values} }} ?film wdt:P4947 ?id. '
                          'OPTIONAL { ?a schema:about ?film; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?en } '
                          'OPTIONAL { ?b schema:about ?film; schema:isPartOf <https://ja.wikipedia.org/>; schema:name ?ja } }'):
            found.setdefault(row['id'], {}).update({k: row[k] for k in ('en', 'ja') if row.get(k)})
        time.sleep(1)
    return found


def main():
    data = json.loads((ROOT / 'data/movie-map.json').read_text(encoding='utf-8'))
    places = data['places']
    rows = [f for k in range((data['count'] + data['part'] - 1) // data['part']) for f in json.loads((ROOT / f'data/movie-map-films/{k}.json').read_text(encoding='utf-8'))['films']]
    seen = json.loads(OUT.read_text(encoding='utf-8'))['films'] if OUT.exists() else {}
    # Two places are usually both the setting; only for films many people know is it worth a look.
    todo = [f for f in rows if len(f[5]) > 2 or len(f[5]) == 2 and f[4] >= 500]
    todo = [f for f in todo if not {places[i][1] for i in f[5]} <= set(seen.get(str(f[0]), {}))]
    print('films to read about', len(todo), flush=True)
    titles = articles([str(f[0]) for f in todo])
    for number, film in enumerate(todo):
        best = None
        for language in ('en', 'ja'):
            title = titles.get(str(film[0]), {}).get(language)
            if not title:
                continue
            text = ''
            for answer in wiki(language, prop='extracts', explaintext='1', exsectionformat='wiki', titles=title, redirects='1'):
                text += ''.join(page.get('extract', '') for page in answer.get('pages', ()))
            lead, plot = sections(text, language)
            numbers = {places[i][1]: [count(part, names_of(places[i][0], places[i][1], language), language) for part in (lead, plot)] for i in film[5]}
            if best is None or sum(map(sum, numbers.values())) > sum(map(sum, best.values())):
                best = numbers
            if any(p for _, p in numbers.values()):
                break
        # A film without an article is remembered too, with nothing counted.
        seen[str(film[0])] = best or {places[i][1]: [0, 0] for i in film[5]}
        if number % 500 == 0:
            print(number, film[1], seen[str(film[0])], flush=True)
    stamp = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    OUT.write_text(json.dumps({'generated_at': stamp, 'source': 'counted in Wikipedia articles (CC BY-SA 4.0)', 'films': dict(sorted(seen.items(), key=lambda x: int(x[0])))},
                              ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    print('films counted', len(seen), 'with a place in the plot', sum(any(p for _, p in v.values()) for v in seen.values()))


if __name__ == '__main__':
    main()
