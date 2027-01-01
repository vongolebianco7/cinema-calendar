#!/usr/bin/env python3
"""Build the year-switchable "公開作から選ぶ" candidate lists for My Best 10.

Sources (already-approved, TMDB-derived, no network access):
  - data/movies.json            theatrical releases (current/next year)
  - data/boxoffice.json         Japanese box-office hits by year (1980-)
  - data/rankings/*.json        TMDB popularity rankings by region/genre/decade

Writes data/best10-candidates.json (index of years) and
data/best10-candidates/<year>.json (films of that year, hits first).
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
POSTER_RE = re.compile(r"^https://image\.tmdb\.org/t/p/w\d+(/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp))$", re.I)
MIN_FILMS = 20
MAX_FILMS = 300
FIRST_YEAR = 1980


def poster(url: object) -> str:
    match = POSTER_RE.match(str(url or ""))
    return "https://image.tmdb.org/t/p/w342" + match.group(1) if match else ""


def film(id_: object, title: object, year: str, date: str = "", **extra) -> dict | None:
    title = str(title or "").strip()
    if not title or not re.fullmatch(r"\d{4}", year):
        return None
    return {
        "id": str(id_ or ""),
        "tmdbId": str(id_ or ""),
        "title": title,
        "original_title": str(extra.get("original_title") or ""),
        "year": year,
        "date": date,
        "poster": poster(extra.get("poster")),
        "director": str(extra.get("director") or ""),
        "runtime": str(extra.get("runtime") or ""),
        "rank": float(extra.get("rank") or 0),
    }


def load(path: str):
    return json.loads((ROOT / path).read_text(encoding="utf-8"))


RECENT_DAYS = 30
POPULARITY_VOTES = 10


def recent_rank(votes: float, date: str, today: dt.date, popularity: float) -> float:
    """Vote count, raised for big releases of the last RECENT_DAYS whose votes have not built up yet."""
    try:
        age = (today - dt.date.fromisoformat(date)).days
    except ValueError:
        return votes
    if 0 <= age <= RECENT_DAYS and popularity > 0:
        return max(votes, popularity * POPULARITY_VOTES)
    return votes


def collect(today: dt.date) -> dict[str, list[dict]]:
    years: dict[str, dict[str, dict]] = {}

    def add(item: dict | None) -> None:
        if not item:
            return
        bucket = years.setdefault(item["year"], {})
        key = item["id"] or item["title"]
        old = bucket.get(key)
        if old is None or item["rank"] > old["rank"]:
            merged = {**(old or {}), **{k: v for k, v in item.items() if v}}
            merged["rank"] = max(item["rank"], (old or {}).get("rank", 0))
            bucket[key] = merged

    # Box-office hits rank highest, in gross order.
    for year, rows in load("data/boxoffice.json").get("by_year", {}).items():
        for i, row in enumerate(rows or []):
            add(film(row.get("tmdbId"), row.get("title"), str(year), str(row.get("tmdb_release_date") or "")[:10],
                     original_title=row.get("original_title"), poster=row.get("poster"), rank=1_000_000 - i))

    # Theatrical releases already open, by TMDB vote count. A release from the last RECENT_DAYS has
    # not had time to collect votes, so a big new one (judged by TMDB popularity among the films now
    # playing in Japan) is ranked as if it had POPULARITY_VOTES votes per popularity point.
    popularity: dict[str, float] = {}
    try:
        for row in load("data/now_playing.json").get("movies", []):
            popularity[str(row.get("tmdbId") or row.get("id"))] = float(row.get("popularity") or 0)
    except (OSError, ValueError):
        pass
    source = load("data/movies.json")
    for movie in source["movies"] if isinstance(source, dict) else source:
        date = str(movie.get("date") or "")[:10]
        if movie.get("event") != "theatrical" or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", date) or date > today.isoformat():
            continue
        add(film(movie.get("id"), movie.get("title"), date[:4], date, original_title=movie.get("original_title"),
                 poster=movie.get("poster"), director=movie.get("director"), runtime=movie.get("runtime"),
                 rank=recent_rank(float(movie.get("votes") or 0), date, today, popularity.get(str(movie.get("id")), 0.0))))

    # Popular films of each year from the decade rankings.
    for path in sorted((ROOT / "data/rankings").glob("*.json")):
        data = json.loads(path.read_text(encoding="utf-8"))
        for row in data.get("items", []) if isinstance(data, dict) else []:
            year = str(row.get("year") or "")[:4]
            add(film(row.get("id"), row.get("title"), year, poster=row.get("poster"), rank=float(row.get("votes") or 0)))

    out: dict[str, list[dict]] = {}
    for year, bucket in years.items():
        if not year.isdigit() or int(year) < FIRST_YEAR or int(year) > today.year:
            continue
        cap = 2000 if int(year) == today.year else MAX_FILMS  # all released films of the current year (low-vote ones were being cut)
        films = sorted(bucket.values(), key=lambda f: (-f["rank"], f["title"]))[:cap]
        if len(films) >= MIN_FILMS:
            out[year] = [{k: v for k, v in f.items() if k != "rank"} for f in films]
    add_manual(out)
    return out


def add_manual(out: dict[str, list[dict]]) -> None:
    """Append hand-added works (data/best10-manual-additions.json) that the ranking sources lack."""
    try:
        extra = load("data/best10-manual-additions.json").get("films", [])
    except OSError:
        return
    for row in extra:
        item = film(row.get("tmdbId"), row.get("title"), str(row.get("year") or ""), str(row.get("date") or ""),
                    original_title=row.get("original_title"), poster=row.get("poster"),
                    director=row.get("director"), runtime=row.get("runtime"))
        year = str(row.get("year") or "")
        if not item or year not in out:
            continue
        # The hand-checked Japanese release year wins over the year of the original release.
        for other in out:
            if other != year:
                out[other] = [f for f in out[other] if f.get("id") != item["id"]]
        if any(f["id"] == item["id"] for f in out[year]):
            continue
        item.pop("rank", None)
        if row.get("aliases"):
            item["aliases"] = [str(a) for a in row["aliases"]]
        out[year].append(item)


ENOUGH_RELEASED = 30


def opening_year(by_year, this_year):
    """The year the page opens on: the newest one of which thirty films are already out. In January that is still last year,
    the one people are choosing their ten from; the new year's list holds a handful by then."""
    years = sorted((int(y) for y in by_year), reverse=True)
    return next((y for y in years if sum(bool(f.get("date")) for f in by_year[str(y)]) >= ENOUGH_RELEASED), years[0] if years else this_year)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--today", default=dt.date.today().isoformat())
    args = parser.parse_args()
    today = dt.date.fromisoformat(args.today)
    by_year = collect(today)
    folder = ROOT / "data/best10-candidates"
    folder.mkdir(exist_ok=True)
    for old in folder.glob("*.json"):
        if old.stem not in by_year:
            old.unlink()
    for year, films in by_year.items():
        (folder / f"{year}.json").write_text(json.dumps({"year": int(year), "generated_at": args.today, "films": films},
                                                        ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    years = sorted((int(y) for y in by_year), reverse=True)
    index = {"generated_at": args.today, "default_year": opening_year(by_year, today.year),
             "source": "data/movies.json, data/boxoffice.json, data/rankings (TMDB)",
             "years": [{"year": y, "count": len(by_year[str(y)])} for y in years]}
    (ROOT / "data/best10-candidates.json").write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"wrote {len(years)} years: {years[:3]}…{years[-3:]}")


if __name__ == "__main__":
    main()
