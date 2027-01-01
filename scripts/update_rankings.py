#!/usr/bin/env python3
"""Refresh the TMDB rating rankings shown on the rankings page.

The full set (region x genre x era) is rebuilt once a week and the current-year
list once a day. Everything is collected first and written only when complete:
a failed request or an implausibly small result leaves the published files as
they are.
"""
import datetime, json, os, re, sys, time, urllib.error, urllib.parse, urllib.request
from pathlib import Path

from atomic_json import write_json_atomic

ROOT = Path(__file__).resolve().parents[1] / "data"
FULL_DAYS, YEAR_DAYS = 6.5, 0.9
MIN_YEAR_FILMS = 40
PAGES, SHARD_LIMIT, TOP_LIMIT = 10, 200, 50
MIN_KEPT = 0.7  # below this share of the published rows, assume a bad response
REGIONS = {"邦画": "jp", "洋画": "foreign"}
GENRES = {"アクション": 28, "アドベンチャー": 12, "アニメ": 16, "コメディ": 35, "クライム": 80, "ドキュメンタリー": 99,
          "ドラマ": 18, "ファミリー": 10751, "ファンタジー": 14, "歴史": 36, "ホラー": 27, "音楽": 10402,
          "ミステリー": 9648, "ロマンス": 10749, "SF": 878, "スリラー": 53, "戦争": 10752, "西部劇": 37}
ERAS = {"〜1979": (None, "1979-12-31"), "1980年代": ("1980-01-01", "1989-12-31"),
        "1990年代": ("1990-01-01", "1999-12-31"), "2000年代": ("2000-01-01", "2009-12-31"),
        "2010年代": ("2010-01-01", "2019-12-31"), "2020年代": ("2020-01-01", None)}


def fetcher(key, delay=0.03):
    def get(params):
        query = urllib.parse.urlencode({"api_key": key, "language": "ja-JP", "region": "JP", "include_adult": "false", **params})
        for attempt in range(4):
            try:
                with urllib.request.urlopen("https://api.themoviedb.org/3/discover/movie?" + query, timeout=20) as response:
                    result = json.load(response)
                time.sleep(delay)
                return result
            except (urllib.error.URLError, TimeoutError, ValueError):
                if attempt == 3:
                    raise
                time.sleep(2 ** (attempt + 1))
    return get


def collect(get, region, genre, start, end, votes):
    params = {"with_genres": str(GENRES[genre]), "sort_by": "vote_average.desc", "vote_count.gte": votes,
              "primary_release_date.lte": end}
    if start:
        params["primary_release_date.gte"] = start
    if genre != "アニメ":
        params["without_genres"] = "16"
    if region == "邦画":
        params["with_origin_country"] = "JP"
    films = {}
    for page in range(1, PAGES + 1):
        result = get({**params, "page": page})
        for film in result["results"]:
            # Search results carry no production country, so the language tells Japanese films apart.
            if region == "洋画" and film.get("original_language") == "ja":
                continue
            if film.get("id") and film.get("poster_path"):
                films.setdefault(film["id"], film)
        if page >= (result.get("total_pages") or 0):
            break
    ranked = sorted(films.values(), key=lambda f: (f.get("vote_average") or 0, f.get("vote_count") or 0), reverse=True)
    return [{"id": f["id"], "title": f.get("title") or f.get("original_title"), "date": (f.get("release_date") or "")[:10],
             "year": (f.get("release_date") or "")[:4], "poster": "https://image.tmdb.org/t/p/w342" + f["poster_path"],
             "score": f.get("vote_average") or 0, "votes": f.get("vote_count") or 0,
             "tmdb": f"https://www.themoviedb.org/movie/{f['id']}"} for f in ranked[:SHARD_LIMIT]]


def read(path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def age_days(data, now):
    try:
        return (now - datetime.datetime.fromisoformat(data["generated_at"].replace("Z", "+00:00"))).total_seconds() / 86400
    except (KeyError, ValueError, AttributeError, TypeError):
        return float("inf")


def shard_name(region, genre, era):
    return f"data/rankings/{REGIONS[region]}-{GENRES[genre]}-{re.search(r'[0-9]+', era).group()}.json"


def refresh_full(root, get, now, today):
    previous = read(root / "rankings_manifest.json")
    stamp = now.isoformat()
    filters, top, shards = {}, {}, {}
    for region in REGIONS:
        for genre in GENRES:
            for era, (start, end) in ERAS.items():
                rows = collect(get, region, genre, start, end or str(today), 20 if region == "邦画" else 100)
                rows = [{k: v for k, v in row.items() if k != "date"} for row in rows]
                name = shard_name(region, genre, era)
                shards[name] = {"region": region, "genre": genre, "era": era, "items": rows}
                filters.setdefault(region, {}).setdefault(genre, {})[era] = {"file": name, "count": len(rows)}
                top.setdefault(region, {}).setdefault(genre, {})[era] = rows[:TOP_LIMIT]
    count = lambda f: sum(era["count"] for region in f.values() for genre in region.values() for era in genre.values())
    if count(filters) < count(previous.get("filters", {})) * MIN_KEPT:
        raise ValueError(f"only {count(filters)} ranked rows")
    for name, shard in shards.items():
        write_json_atomic(root / name.removeprefix("data/"), shard)
    write_json_atomic(root / "rankings_manifest.json", {"generated_at": stamp, "filters": filters})
    write_json_atomic(root / "rankings.json", {"generated_at": stamp, "method": "TMDB vote_average descending; static shards, up to 200 titles per filter", "rankings": top})
    return count(filters)


def refresh_year(root, get, now, today):
    """The list of the running year. A new year opens with next to no rated films, so the year before stays until it has enough."""
    previous = read(root / "rankings_year.json")
    count = lambda r: sum(len(rows) for region in r.values() for rows in region.values())
    for year, end in ((today.year, str(today)), (today.year - 1, f"{today.year - 1}-12-31")):
        rankings = {region: {genre: collect(get, region, genre, f"{year}-01-01", end, 5 if region == "邦画" else 20)
                             for genre in GENRES} for region in REGIONS}
        if len({row["id"] for region in rankings.values() for rows in region.values() for row in rows}) >= MIN_YEAR_FILMS:
            break
    if previous.get("year") == year and count(rankings) < count(previous.get("rankings", {})) * MIN_KEPT:
        raise ValueError(f"only {count(rankings)} current-year rows")
    write_json_atomic(root / "rankings_year.json", {"generated_at": now.isoformat(), "year": year,
                                                    "method": "TMDB current-year releases, vote_average descending", "rankings": rankings})
    return count(rankings)


def main(root=ROOT, get=None, now=None):
    now = now or datetime.datetime.now(datetime.timezone.utc)
    today = now.astimezone(datetime.timezone(datetime.timedelta(hours=9))).date()
    get = get or fetcher(os.environ["TMDB_API_KEY"])
    for name, days, refresh in (("rankings_manifest.json", FULL_DAYS, refresh_full), ("rankings_year.json", YEAR_DAYS, refresh_year)):
        data = read(root / name)
        if age_days(data, now) < days:
            print(f"{name}: recent enough")
            continue
        try:
            print(f"{name}: {refresh(root, get, now, today)} rows")
        except Exception as exc:
            print(f"::warning title=Ranking refresh::{name} kept as published ({type(exc).__name__}: {str(exc)[:120] if isinstance(exc, ValueError) else 'request failed'})")


if __name__ == "__main__":
    main()
