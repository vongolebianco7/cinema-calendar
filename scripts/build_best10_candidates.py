#!/usr/bin/env python3
"""Build the slim "2026年公開作から選ぶ" candidate list for My Best 10.

Reads data/movies.json (already-approved TMDB-derived catalog) and writes
data/best10-candidates.json with theatrical releases of the target year that
have already opened, sorted by TMDB vote count. No network access.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
POSTER_RE = re.compile(r"^https://image\.tmdb\.org/t/p/w\d+(/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp))$", re.I)


def slim(movie: dict) -> dict | None:
    date = str(movie.get("date") or "")[:10]
    poster = POSTER_RE.match(str(movie.get("poster") or ""))
    title = str(movie.get("title") or "").strip()
    if not title or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", date):
        return None
    return {
        "id": str(movie.get("id") or ""),
        "tmdbId": str(movie.get("id") or ""),
        "title": title,
        "original_title": str(movie.get("original_title") or ""),
        "year": date[:4],
        "date": date,
        "poster": "https://image.tmdb.org/t/p/w342" + poster.group(1) if poster else "",
        "director": str(movie.get("director") or ""),
        "runtime": str(movie.get("runtime") or ""),
        "votes": int(float(movie.get("votes") or 0)),
    }


def build(movies: list[dict], year: int, today: dt.date) -> list[dict]:
    seen: set[str] = set()
    out: list[dict] = []
    for movie in movies:
        if movie.get("event") != "theatrical":
            continue
        item = slim(movie)
        if not item or item["year"] != str(year) or item["date"] > today.isoformat():
            continue
        key = item["id"] or item["title"]
        if key in seen:
            continue
        seen.add(key)
        out.append(item)
    out.sort(key=lambda x: (-x["votes"], x["date"]))
    return out


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--year", type=int, default=dt.date.today().year)
    parser.add_argument("--today", default=dt.date.today().isoformat())
    args = parser.parse_args()
    source = json.loads((ROOT / "data/movies.json").read_text(encoding="utf-8"))
    movies = source["movies"] if isinstance(source, dict) else source
    films = build(movies, args.year, dt.date.fromisoformat(args.today))
    payload = {"generated_at": args.today, "year": args.year, "source": "data/movies.json (TMDB)", "films": films}
    (ROOT / "data/best10-candidates.json").write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"wrote {len(films)} films for {args.year}")


if __name__ == "__main__":
    main()
