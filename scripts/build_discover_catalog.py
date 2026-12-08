#!/usr/bin/env python3
"""Build the static high-rated catalog used by the discover page shelves.

The discover page used to call /api/discover 16 times (4 searches x 4 pages)
on every visit. This script runs the same TMDB discover queries once per data
refresh and writes data/discover-catalog.json, so a page view needs zero API
calls. The record shape matches backend/app/api/discover/route.ts.

If any request fails, the previous file is kept unchanged.
"""
import json, os, sys, time, urllib.parse, urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data/discover-catalog.json"
# Hand-picked theme shelves. Read only: the release check treats this file as
# reviewed source, so generated values go into the catalog instead.
FEATURES = ROOT / "data/discover-features.json"
BASE = "https://api.themoviedb.org/3"
# TMDB keyword "based on true story". The overview text rarely says so, so the
# true-story shelf relies on this community keyword.
TRUE_STORY_KEYWORD = "9672"
# Documentary, music and TV movie: concert films and specials crowd out feature films.
EXCLUDED_GENRES = "99,10402,10770"
# High vote floors keep obscure titles with a handful of enthusiastic votes out.
SEARCHES = (
    {"to": "1999", "rating": "7.5", "votes": "1000", "pages": 6},
    {"from": "2000", "to": "2015", "rating": "7.3", "votes": "1500", "pages": 6},
    {"from": "2016", "rating": "7.2", "votes": "1500", "pages": 6},
    {"rating": "7", "votes": "500", "keyword": TRUE_STORY_KEYWORD, "pages": 8, "flag": "trueStory"},
    {"rating": "7", "votes": "500", "min_runtime": "60", "max_runtime": "100", "pages": 5, "flag": "shortFeature"},
)


def tmdb_params(search, page):
    p = {
        "language": "ja-JP", "region": "JP", "include_adult": "false", "include_video": "false",
        "page": str(page), "sort_by": "vote_average.desc", "vote_count.gte": search["votes"],
        "vote_average.gte": search["rating"],
        "without_genres": EXCLUDED_GENRES,
    }
    if search.get("from"):
        p["primary_release_date.gte"] = search["from"] + "-01-01"
    if search.get("to"):
        p["primary_release_date.lte"] = search["to"] + "-12-31"
    for source, target in (("keyword", "with_keywords"), ("min_runtime", "with_runtime.gte"), ("max_runtime", "with_runtime.lte")):
        if search.get(source):
            p[target] = search[source]
    return p


def read_json(path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def feature_movies(data):
    return [m for shelf in (data or {}).get("features", {}).values() for m in shelf]


def runtime_index():
    index = {}
    # The previous outputs act as a cache, so each film is looked up only once.
    sources = [read_json(ROOT / "data" / name) for name in ("movies.json", "theatrical.json")]
    previous = read_json(OUT) or {}
    cached = [{"id": key, "runtime": value} for key, value in previous.get("featureRuntimes", {}).items()]
    sources += [previous, {"movies": cached}]
    for data in sources:
        if data is None:
            continue
        for m in data.get("movies", []) if isinstance(data, dict) else data:
            key = str(m.get("tmdbId") or m.get("tmdb_id") or m.get("id") or "")
            if key and m.get("runtime"):
                index.setdefault(key, int(m["runtime"]))
    return index


def normalize(m, runtimes):
    date = m.get("release_date") or ""
    poster = m.get("poster_path")
    return {
        "id": m["id"], "tmdbId": m["id"], "title": m.get("title"), "original_title": m.get("original_title"),
        "overview": m.get("overview"), "date": date, "release_date": date,
        "release_date_source": "tmdb_region_with_primary_fallback", "release_date_region_requested": "JP",
        "year": date[:4], "runtime": runtimes.get(str(m["id"])), "score": m.get("vote_average"),
        "votes": m.get("vote_count"), "popularity": m.get("popularity"),
        "poster": f"https://image.tmdb.org/t/p/w342{poster}" if poster else None,
        "catalog": True, "source": "tmdb",
    }


def fetch(params, key, path="/discover/movie"):
    url = BASE + path + "?" + urllib.parse.urlencode({**params, "api_key": key})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(url, timeout=30) as r:
                return json.load(r)
        except Exception:
            if attempt == 2:
                raise
            time.sleep(2 * (attempt + 1))


def build(fetcher, runtimes):
    seen, movies = {}, []
    for search in SEARCHES:
        flag = search.get("flag")
        for page in range(1, search["pages"] + 1):
            data = fetcher(tmdb_params(search, page))
            for m in data.get("results", []):
                if not m.get("id") or m.get("adult"):
                    continue
                if m["id"] not in seen:
                    seen[m["id"]] = normalize(m, runtimes)
                    movies.append(seen[m["id"]])
                if flag:
                    seen[m["id"]][flag] = True
            if page >= data.get("total_pages", search["pages"]):
                break
    return movies


def fill_runtimes(movies, runtimes, detail_fetcher):
    """Set missing runtimes. Discover results have none, so ask for movie details."""
    for m in movies:
        key = str(m.get("tmdbId") or m.get("id") or "")
        if not key:
            continue
        if key not in runtimes:
            try:
                runtimes[key] = int(detail_fetcher(key).get("runtime") or 0)
            except Exception as error:
                # One missing film must not block the refresh; retried next time.
                print(f"runtime lookup failed for {key}: {type(error).__name__}", file=sys.stderr)
                continue
        if runtimes[key]:
            m["runtime"] = runtimes[key]


def feature_runtimes(runtimes, detail_fetcher):
    """Runtimes of the hand-picked films, keyed by TMDB id."""
    movies = [dict(m) for m in feature_movies(read_json(FEATURES))]
    fill_runtimes(movies, runtimes, detail_fetcher)
    return {str(m.get("tmdbId") or m.get("id")): m["runtime"] for m in movies if m.get("runtime")}


def main():
    key = os.environ.get("TMDB_API_KEY")
    if not key:
        print("TMDB_API_KEY is not set; keeping existing discover catalog", file=sys.stderr)
        return 0
    try:
        runtimes = runtime_index()
        movies = build(lambda p: fetch(p, key), runtimes)
    except Exception as error:
        print(f"discover catalog refresh failed; keeping existing file: {error}", file=sys.stderr)
        return 0
    if len(movies) < 100:
        print(f"discover catalog too small ({len(movies)}); keeping existing file", file=sys.stderr)
        return 0
    detail = lambda movie_id: fetch({}, key, f"/movie/{movie_id}")
    fill_runtimes(movies, runtimes, detail)
    OUT.write_text(json.dumps({
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "note": "TMDB discover snapshot for the discover page high-rated shelf. This product uses the TMDB API but is not endorsed or certified by TMDB.",
        "movies": movies,
        "featureRuntimes": feature_runtimes(runtimes, detail),
    }, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"wrote {OUT.relative_to(ROOT)}: {len(movies)} movies")
    return 0


if __name__ == "__main__":
    sys.exit(main())
