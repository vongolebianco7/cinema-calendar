"""Pre-resolve TMDB community scores into data/community-scores.json.

The browser used to look up every card whose static row had no positive score
(unreleased films, rows without a TMDB id) on each visit.  Resolving them here,
once a day, means visitors read one static file instead of hitting the API.
Entries: key -> [score, checked_at]; score 0 means "checked, no votes yet";
score null means "could not resolve" (the browser falls back to the API).
Failure-safe: any error keeps the previous entry; the file is only rewritten
when at least one entry changed.
"""
import datetime, json, os, re, sys, time, unicodedata, urllib.parse, urllib.request
sys.path.insert(0, os.path.dirname(__file__))
from atomic_json import write_json_atomic

BASE = "https://api.themoviedb.org/3"
OUT = "data/community-scores.json"
BUDGET = 400
MAX_AGE_DAYS = 7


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


def run(movies, store, get, now, budget=BUDGET, sleep=0.3):
    want = {}
    for m in movies:
        k = row_key(m)
        if k and k not in want and not float(m.get("score") or 0) > 0:
            want[k] = m
    def age_rank(k):
        e = store.get(k)
        return (1, e[1]) if isinstance(e, list) and len(e) == 2 else (0, "")
    cutoff = (now - datetime.timedelta(days=MAX_AGE_DAYS)).isoformat()
    due = [k for k in want if age_rank(k)[0] == 0 or store[k][1] < cutoff]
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


def main():
    with open("data/movies.json", encoding="utf-8") as f:
        movies = json.load(f).get("movies") or []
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
