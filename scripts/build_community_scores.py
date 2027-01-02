"""Keep TMDB community scores of the listed films fresh in data/community-scores.json.

The browser used to look up every card whose static row had no positive score
(unreleased films, rows without a TMDB id) on each visit.  Resolving them here,
once a day, means visitors read one static file instead of hitting the API.
Entries: key -> [score, checked_at]; score 0 means "checked, no votes yet";
score null means "could not resolve" (the browser falls back to the API).
Every listed film is rechecked weekly, and daily from two weeks before until four months
after its release, when scores appear and move.  The site build copies them into the lists.
Failure-safe: any error keeps the previous entry; the file is only rewritten
when at least one entry changed.
"""
import datetime, json, os, re, sys, time, unicodedata, urllib.parse, urllib.request
sys.path.insert(0, os.path.dirname(__file__))
from atomic_json import write_json_atomic

BASE = "https://api.themoviedb.org/3"
OUT = "data/community-scores.json"
BUDGET = 600
OTHER_LISTS = ("boxoffice", "special_screenings", "revival_screenings", "tv", "awards", "now_playing")
MAX_AGE_DAYS = 7
NEW_BEFORE_DAYS, NEW_AFTER_DAYS = 14, 120


def norm(s):
    s = unicodedata.normalize("NFKC", str(s or "")).lower()
    return re.sub(r"[\s\W_]+", "", s)


def row_id(m):
    try:
        return int(m.get("tmdb_id") or m.get("tmdbId") or m.get("id") or 0)
    except (TypeError, ValueError):
        return 0


def row_key(m):
    mid = row_id(m)
    if mid:
        return f"id:{mid}"
    year = str(m.get("year") or str(m.get("date") or "")[:4])
    t = norm(m.get("title"))
    return f"t:{t}|{year}" if t and year.isdigit() else None


def tmdb_get(path, params):
    p = dict(params, api_key=os.environ["TMDB_API_KEY"], language="ja-JP")
    with urllib.request.urlopen(BASE + path + "?" + urllib.parse.urlencode(p), timeout=30) as r:
        return json.load(r)


def lookup(m, get):
    """Return a float score (0.0 when TMDB has no votes) or None if unresolved."""
    mid = row_id(m)
    if mid:
        v = get(f"/movie/{mid}", {}).get("vote_average")
    else:
        year = str(m.get("year") or str(m.get("date") or "")[:4])
        found = get("/search/movie", {"query": m.get("title", ""), "year": year}).get("results") or []
        t = norm(m.get("title"))
        hit = next((x for x in found
                    if str(x.get("release_date", ""))[:4] == year
                    and t in (norm(x.get("title")), norm(x.get("original_title")))), None)
        if not hit:
            return None
        v = hit.get("vote_average")
    try:
        v = float(v)
    except (TypeError, ValueError):
        return None
    return round(v, 1) if v > 0 else 0.0


def max_age(m, now):
    try:
        days = (now.date() - datetime.date.fromisoformat(str(m.get("date") or "")[:10])).days
    except ValueError:
        return MAX_AGE_DAYS
    return 1 if -NEW_BEFORE_DAYS <= days <= NEW_AFTER_DAYS else MAX_AGE_DAYS


def run(movies, store, get, now, budget=BUDGET, sleep=0.3):
    want = {}
    for m in movies:
        k = row_key(m)
        if k and k not in want:
            want[k] = m
    def age_rank(k):
        e = store.get(k)
        return (1, e[1]) if isinstance(e, list) and len(e) == 2 else (0, "")
    def cutoff(k):  # an hour of slack, so a daily job does not skip every other day
        return (now - datetime.timedelta(days=max_age(want[k], now)) + datetime.timedelta(hours=1)).isoformat()
    due = [k for k in want if age_rank(k)[0] == 0 or store[k][1] < cutoff(k)]
    due.sort(key=age_rank)
    used = changed = 0
    for k in due:
        if used >= budget:
            break
        used += 1
        try:
            s = lookup(want[k], get)
        except Exception as exc:  # keep previous entry
            print("skip", k, type(exc).__name__)
            continue
        finally:
            if sleep:
                time.sleep(sleep)
        if s is None:
            # unresolved: null tells the browser to fall back to the API
            store[k] = [None, now.isoformat()]
            changed += 1
            continue
        store[k] = [s, now.isoformat()]
        changed += 1
    for k in list(store):  # drop rows no longer needed
        if k not in want:
            del store[k]
            changed += 1
    return used, changed


def titled_rows(node):
    """Every film row, however deep, that carries a TMDB id."""
    if isinstance(node, list):
        for item in node:
            yield from titled_rows(item)
    elif isinstance(node, dict):
        if node.get("title") and row_id(node):
            yield {"id": row_id(node), "title": node["title"]}
        for value in node.values():
            if isinstance(value, (dict, list)):
                yield from titled_rows(value)


def gaps():
    """Films on the other lists that the availability file has no score for."""
    try:
        with open("data/availability.json", encoding="utf-8") as f:
            known = json.load(f).get("movies") or {}
    except (OSError, ValueError):
        return []
    rows = []
    for name in OTHER_LISTS:
        try:
            with open(f"data/{name}.json", encoding="utf-8") as f:
                rows += [m for m in titled_rows(json.load(f)) if not (known.get(str(m["id"])) or {}).get("score")]
        except (OSError, ValueError):
            continue
    return rows


def main():
    with open("data/movies.json", encoding="utf-8") as f:
        movies = (json.load(f).get("movies") or []) + gaps()
    try:
        with open(OUT, encoding="utf-8") as f:
            store = json.load(f).get("scores") or {}
    except (OSError, ValueError):
        store = {}
    now = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0)
    used, changed = run(movies, store, tmdb_get, now)
    print(f"community scores: {len(store)} entries, {used} TMDB requests, {changed} changed")
    if changed:
        write_json_atomic(OUT, {"generated_at": now.isoformat(), "scores": store})


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:  # optional enrichment must never fail the daily job
        print(f"::warning title=Community scores skipped::{type(exc).__name__}")
