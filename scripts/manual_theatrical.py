"""Manual additions for films whose Japanese theatrical date is missing on TMDB.

The daily importer discovers films through TMDB's JP release dates, so a film
that TMDB has no JP date for is never picked up. data/manual-theatrical.json
lists such films (TMDB id + verified Japanese release date) and the importer
merges them in. Pure helpers live here so they can be unit-tested without the
TMDB API key that update_movies.py needs.
"""
# Manual list is read by scripts/update_movies.py (see data/manual-theatrical.json); keep it in sync with TMDB JP dates (add films whose JP date is missing on TMDB; titles need kana).
import json
import re

DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def load_manual(path="data/manual-theatrical.json"):
    try:
        with open(path, encoding="utf-8") as fh:
            data = json.load(fh)
    except (FileNotFoundError, json.JSONDecodeError):
        return []
    rows = data.get("movies") if isinstance(data, dict) else None
    return rows if isinstance(rows, list) else []


def valid_entries(rows, start, end):
    """Entries with an int TMDB id and an ISO date inside [start, end]; later duplicates of an id are dropped."""
    out, seen = [], set()
    for row in rows:
        if not isinstance(row, dict):
            continue
        mid, date = row.get("id"), str(row.get("date") or "")
        if isinstance(mid, bool) or not isinstance(mid, int) or mid in seen:
            continue
        if not DATE_RE.match(date) or not (str(start) <= date <= str(end)):
            continue
        seen.add(mid)
        out.append({"id": mid, "date": date, "source": row.get("source"), "title_hint": row.get("title_hint"), "refresh_until": row.get("refresh_until")})
    return out


def needs_fetch(existing, date, refresh_until=None, today=None):
    """Fetch when the film is not cached yet, the cached date differs, or a temporary refresh window is open
    (refresh_until: ISO date; used to pick up a poster/title TMDB added after the row went stale)."""
    if not existing or existing.get("date") != date:
        return True
    return bool(refresh_until and today and str(today) <= str(refresh_until))


JA_RE = re.compile(r"[\u3040-\u30ff]")  # kana only: kanji-only TMDB titles may be Chinese


def pick_title(tmdb_title, hint):
    """TMDB sometimes has no Japanese title yet; fall back to the verified Japanese title in the manual list."""
    if hint and not JA_RE.search(str(tmdb_title or "")):
        return hint
    return tmdb_title
