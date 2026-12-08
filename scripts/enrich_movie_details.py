#!/usr/bin/env python3
"""Fill film details that list screens need but their sources do not provide.

Streaming observations only say where a film is listed, and some calendar rows
have no runtime. Both are completed from TMDB movie details, matched strictly by
TMDB id. Work is bounded by a time budget; what is left is picked up next run.
"""
import datetime, json, os, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from atomic_json import write_json_atomic

ROOT = Path(__file__).resolve().parents[1] / "data"
# (file, list key). All are generated or routinely refreshed data files.
CALENDAR_FILES = (("movies.json", "movies"), ("theatrical.json", "movies"), ("streaming.json", "movies"),
                  ("special_screenings.json", "screenings"), ("revival_screenings.json", "screenings"))
MAIN_SERVICES = ("netflix", "prime video", "u-next", "disney+", "hulu", "abema", "wowow", "fod", "apple tv+",
                 "lemino", "dmm tv", "telasa")
REFRESH_DAYS = 30
BUDGET_SECONDS = 420
WORKERS = 8


def read_json(path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def tmdb_id(row):
    """The row's TMDB id, or None. A bare `id` counts only with its TMDB link."""
    value = row.get("tmdbId") or row.get("tmdb_id")
    if not value and str(row.get("tmdb") or "").rstrip("/").endswith(f"/movie/{row.get('id')}"):
        value = row.get("id")
    return str(value) if str(value or "").isdigit() else None


def details(movie):
    japan = [r for r in (movie.get("release_dates") or {}).get("results", []) if r.get("iso_3166_1") == "JP"]
    # Types 2 and 3 are cinema releases.
    dates = sorted(d["release_date"][:10] for r in japan for d in r.get("release_dates", [])
                   if d.get("type") in (2, 3) and d.get("release_date"))
    found = {
        "runtime": movie.get("runtime"), "jp_release_date": dates[0] if dates else None,
        "year": (movie.get("release_date") or "")[:4], "votes": movie.get("vote_count"),
        "score": movie.get("vote_average") if movie.get("vote_count") else None,
    }
    return {key: value for key, value in found.items() if value}


def fetch(movie_id, key):
    query = urllib.parse.urlencode({"api_key": key, "language": "ja-JP", "append_to_response": "release_dates"})
    with urllib.request.urlopen(f"https://api.themoviedb.org/3/movie/{movie_id}?{query}", timeout=15) as response:
        return json.load(response)


def due_availability(cache, now):
    """Never-checked titles first, those on the main subscription services before the rest."""
    limit = (now - datetime.timedelta(days=REFRESH_DAYS)).isoformat()
    due = []
    for movie_id, item in cache.items():
        checked = item.get("details_checked_at") or ""
        if movie_id.isdigit() and checked < limit:
            names = [n.casefold() for n in item.get("flatrate") or []]
            main = any(n.startswith(MAIN_SERVICES) for n in names)
            due.append((checked, not main, int(movie_id), movie_id))
    return [row[-1] for row in sorted(due)]


def lookup(ids, fetcher, deadline):
    def one(movie_id):
        if time.monotonic() >= deadline:
            return movie_id, None
        try:
            return movie_id, details(fetcher(movie_id))
        except Exception:
            return movie_id, None

    with ThreadPoolExecutor(WORKERS) as pool:
        return {movie_id: found for movie_id, found in pool.map(one, ids) if found is not None}


def enrich(root, fetcher, now, budget=BUDGET_SECONDS):
    deadline = time.monotonic() + budget
    availability = read_json(root / "availability.json") or {}
    cache = availability.get("movies", {})
    files = [(name, key, read_json(root / name)) for name, key in CALENDAR_FILES]
    known = {m: item["runtime"] for m, item in cache.items() if item.get("runtime")}
    catalog = read_json(root / "discover-catalog.json") or {}
    known.update({str(m["id"]): m["runtime"] for m in catalog.get("movies", []) if m.get("runtime")})
    rows = [row for _, key, data in files if data for row in data.get(key, [])
            if not row.get("runtime") and tmdb_id(row)]
    # Calendar rows come first: there are few of them and they are seen most.
    wanted = list(dict.fromkeys(tmdb_id(r) for r in rows if tmdb_id(r) not in known))
    found = lookup(wanted, fetcher, deadline)
    known.update({m: d["runtime"] for m, d in found.items() if d.get("runtime")})
    for name, key, data in files:
        changed = 0
        for row in (data or {}).get(key, []):
            if not row.get("runtime") and tmdb_id(row) in known:
                row["runtime"] = known[tmdb_id(row)]
                changed += 1
        if changed:
            write_json_atomic(root / name, data)
        print(f"{name}: runtimes added {changed}")
    due = due_availability(cache, now)
    found = lookup(due, fetcher, deadline)
    for movie_id, values in found.items():
        cache[movie_id].update(values, details_checked_at=now.isoformat())
    if found:
        write_json_atomic(root / "availability.json", availability)
    print(f"availability.json: details checked {len(found)}; still due {len(due) - len(found)}")


def main():
    key = os.environ.get("TMDB_API_KEY")
    if not key:
        print("TMDB_API_KEY is not set; keeping existing data", file=sys.stderr)
        return 0
    enrich(ROOT, lambda movie_id: fetch(movie_id, key), datetime.datetime.now(datetime.timezone.utc))
    return 0


if __name__ == "__main__":
    sys.exit(main())
