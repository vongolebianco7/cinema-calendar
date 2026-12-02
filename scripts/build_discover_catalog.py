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
BASE = "https://api.themoviedb.org/3"
PAGES = (1, 2, 3, 4)
# Keep in sync with the historical searches previously issued by discover.html.
SEARCHES = (
    {"to": "1999", "rating": "7.5", "votes": "500"},
    {"from": "2000", "to": "2015", "rating": "7.3", "votes": "400"},
    {"from": "2016", "rating": "7.2", "votes": "300"},
    {"to": "2015", "rating": "7", "votes": "50"},
)


def tmdb_params(search, page):
    p = {
        "language": "ja-JP", "region": "JP", "include_adult": "false", "include_video": "false",
        "page": str(page), "sort_by": "vote_average.desc", "vote_count.gte": search["votes"],
        "vote_average.gte": search["rating"],
    }
    if search.get("from"):
        p["primary_release_date.gte"] = search["from"] + "-01-01"
    if search.get("to"):
        p["primary_release_date.lte"] = search["to"] + "-12-31"
    return p


def runtime_index():
    index = {}
    for name in ("movies.json", "theatrical.json"):
        try:
            data = json.loads((ROOT / "data" / name).read_text(encoding="utf-8"))
        except (OSError, ValueError):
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


def fetch(params, key):
    url = BASE + "/discover/movie?" + urllib.parse.urlencode({**params, "api_key": key})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(url, timeout=30) as r:
                return json.load(r)
        except Exception:
            if attempt == 2:
                raise
            time.sleep(2 * (attempt + 1))


def build(fetcher, runtimes):
    seen, movies = set(), []
    for search in SEARCHES:
        for page in PAGES:
            for m in fetcher(tmdb_params(search, page)).get("results", []):
                if not m.get("id") or m.get("adult") or m["id"] in seen:
                    continue
                seen.add(m["id"])
                movies.append(normalize(m, runtimes))
    return movies


def main():
    key = os.environ.get("TMDB_API_KEY")
    if not key:
        print("TMDB_API_KEY is not set; keeping existing discover catalog", file=sys.stderr)
        return 0
    try:
        movies = build(lambda p: fetch(p, key), runtime_index())
    except Exception as error:
        print(f"discover catalog refresh failed; keeping existing file: {error}", file=sys.stderr)
        return 0
    if len(movies) < 100:
        print(f"discover catalog too small ({len(movies)}); keeping existing file", file=sys.stderr)
        return 0
    OUT.write_text(json.dumps({
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "note": "TMDB discover snapshot for the discover page high-rated shelf. This product uses the TMDB API but is not endorsed or certified by TMDB.",
        "movies": movies,
    }, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"wrote {OUT.relative_to(ROOT)}: {len(movies)} movies")
    return 0


if __name__ == "__main__":
    sys.exit(main())
