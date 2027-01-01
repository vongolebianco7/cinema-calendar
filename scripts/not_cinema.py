"""Video releases that TMDB lists as Japanese theatrical films although no cinema shows them (gravure and image videos)."""
import json
import re
from pathlib import Path

LIST = json.loads((Path(__file__).resolve().parents[1] / 'data/not-cinema.json').read_text(encoding='utf-8'))
IDS = frozenset(LIST['ids'])
SAID = re.compile(r'イメージ映像|イメージビデオ')


def number(row):
    value = str(row.get('tmdb_id') or row.get('tmdbId') or row.get('id') or '')
    return int(value) if value.isdigit() else None


def not_cinema(row, movie_id=None):
    """True for a listed video, another one by the same performer, or a row that has every mark of one."""
    title = str(row.get('title') or '')
    if (movie_id or number(row)) in IDS or any(name in title for name in LIST['performers']):
        return True
    if row.get('votes') or row.get('genres') or row.get('countries') != ['Japan']:
        return False
    if SAID.search(row.get('overview') or ''):
        return True
    # No story, no director, and the only person in it is named in the title. A concert or documentary that TMDB knows more about stays.
    cast = row.get('cast') or []
    return len(cast) == 1 and cast[0] in title and not row.get('director') and not row.get('overview') and (row.get('runtime') or 0) >= 80
