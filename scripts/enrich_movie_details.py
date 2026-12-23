#!/usr/bin/env python3
"""Fill film details that list screens need but their sources do not provide.

Streaming observations only say where a film is listed, and some calendar rows
have no runtime or no Japanese synopsis. These are completed from TMDB movie
details, matched strictly by TMDB id. Work is bounded by a time budget; what is
left is picked up next run. A synopsis that TMDB still lacks in Japanese is
re-checked every OVERVIEW_RECHECK_DAYS, since translations arrive later.
"""
import datetime, json, os, re, sys, time, urllib.parse, urllib.request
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
HANGUL = re.compile(r"[\uac00-\ud7a3]")
OVERVIEW_RECHECK_DAYS = 14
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
        "overview": (movie.get("overview") or "").strip(),
    }
    return {key: value for key, value in found.items() if value}


def fetch(movie_id, key, language="ja-JP"):
    query = urllib.parse.urlencode({"api_key": key, "language": language, "append_to_response": "release_dates"})
    with urllib.request.urlopen(f"https://api.themoviedb.org/3/movie/{movie_id}?{query}", timeout=15) as response:
        return json.load(response)


def localize_titles(root, english_title):
    """TMDB falls back to the Korean title when it has no Japanese one; English is readable by more visitors."""
    renamed = {}
    for name, key in CALENDAR_FILES[:2]:
        data = read_json(root / name)
        changed = 0
        for row in (data or {}).get(key, []):
            movie_id = tmdb_id(row)
            if not movie_id or not HANGUL.search(row.get("title") or ""):
                continue
            if movie_id not in renamed:
                try:
                    renamed[movie_id] = (english_title(movie_id) or "").strip()
                except Exception:
                    renamed[movie_id] = ""
            if renamed[movie_id] and not HANGUL.search(renamed[movie_id]):
                row.setdefault("original_title", row["title"])
                row["title"] = renamed[movie_id]
                changed += 1
        if changed:
            write_json_atomic(root / name, data)
        print(f"{name}: Korean titles replaced {changed}")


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
    recheck = (now - datetime.timedelta(days=OVERVIEW_RECHECK_DAYS)).isoformat()
    calendar = [row for _, key, data in files if data for row in data.get(key, []) if tmdb_id(row)]
    synopses = {tmdb_id(r): r["overview"] for r in calendar if r.get("overview")}

    def wants_overview(row):
        return not row.get("overview") and (row.get("overview_checked_at") or "") < recheck

    # Calendar rows come first: there are few of them and they are seen most.
    wanted = [tmdb_id(r) for r in calendar
              if (not r.get("runtime") and tmdb_id(r) not in known)
              or (wants_overview(r) and tmdb_id(r) not in synopses)]
    found = lookup(list(dict.fromkeys(wanted)), fetcher, deadline)
    known.update({m: d["runtime"] for m, d in found.items() if d.get("runtime")})
    synopses.update({m: d["overview"] for m, d in found.items() if d.get("overview")})
    for name, key, data in files:
        runtimes = overviews = marked = 0
        for row in (data or {}).get(key, []):
            movie_id = tmdb_id(row)
            if not movie_id:
                continue
            if not row.get("runtime") and movie_id in known:
                row["runtime"] = known[movie_id]
                runtimes += 1
            if wants_overview(row):
                if movie_id in synopses:
                    row["overview"] = synopses[movie_id]
                    row.pop("overview_checked_at", None)
                    overviews += 1
                elif movie_id in found:
                    row["overview_checked_at"] = now.isoformat()
                    marked += 1
            elif row.get("overview") and "overview_checked_at" in row:
                row.pop("overview_checked_at")
                marked += 1
        if runtimes or overviews or marked:
            write_json_atomic(root / name, data)
        print(f"{name}: runtimes added {runtimes}; synopses added {overviews}")
    due = due_availability(cache, now)
    found = lookup(due, fetcher, deadline)
    for movie_id, values in found.items():
        values.pop("overview", None)  # synopses stay out of the large availability cache
        cache[movie_id].update(values, details_checked_at=now.isoformat())
    if found:
        write_json_atomic(root / "availability.json", availability)
    print(f"availability.json: details checked {len(found)}; still due {len(due) - len(found)}")


def main():
    key = os.environ.get("TMDB_API_KEY")
    if not key:
        print("TMDB_API_KEY is not set; keeping existing data", file=sys.stderr)
        return 0
    localize_titles(ROOT, lambda movie_id: fetch(movie_id, key, "en-US").get("title"))
    enrich(ROOT, lambda movie_id: fetch(movie_id, key), datetime.datetime.now(datetime.timezone.utc))
    return 0


if __name__ == "__main__":
    sys.exit(main())
