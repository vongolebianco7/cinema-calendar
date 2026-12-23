#!/usr/bin/env python3
"""Give dated streaming premieres their TMDB id from Cinelva's own catalog.

An id is assigned only when the title and the poster already on the row point
to the same single film. Either one alone is not enough: remakes share titles,
and a poster found by search may belong to another film. No network access.

One premiere listed under both its English and Japanese title is also merged.
"""
import json, re, unicodedata
from collections import defaultdict
from pathlib import Path

from atomic_json import write_json_atomic

ROOT = Path(__file__).resolve().parents[1] / "data"
CATALOGS = ("movies", "theatrical", "directors-mobile", "boxoffice", "awards", "discover-catalog", "now_playing")
JAPANESE = re.compile(r"[\u3040-\u30ff\u4e00-\u9fff]")


def title_key(value):
    return "".join(c for c in unicodedata.normalize("NFKC", str(value or "")).casefold() if c.isalnum())


def poster_key(value):
    value = str(value or "")
    return value.rsplit("/", 1)[-1] if value.startswith("https://image.tmdb.org/") else ""


def row_id(row):
    value = row.get("tmdb_id") or row.get("tmdbId") or row.get("id")
    return int(value) if str(value or "").isdigit() else None


def index(sources):
    titles, posters = defaultdict(set), defaultdict(set)

    def add(movie_id, row):
        if row.get("title"):
            titles[title_key(row["title"])].add(movie_id)
        if poster_key(row.get("poster")):
            posters[poster_key(row["poster"])].add(movie_id)

    def walk(value):
        if isinstance(value, dict):
            if value.get("title") and row_id(value):
                add(row_id(value), value)
            for child in value.values():
                walk(child)
        elif isinstance(value, list):
            for child in value:
                walk(child)

    for source in sources:
        movies = source.get("movies") if isinstance(source, dict) else None
        if isinstance(movies, dict):  # availability.json is keyed by TMDB id
            for movie_id, row in movies.items():
                if movie_id.isdigit():
                    add(int(movie_id), row)
        else:
            walk(source)
    return titles, posters


def link(rows, titles, posters):
    linked = 0
    for row in rows:
        if row_id(row) or not poster_key(row.get("poster")):
            continue
        same = posters.get(poster_key(row["poster"]), set())
        if len(same) == 1 and same <= titles.get(title_key(row.get("title")), set()):
            movie_id = next(iter(same))
            row.update(id=movie_id, tmdbId=movie_id, tmdb=f"https://www.themoviedb.org/movie/{movie_id}")
            linked += 1
    return linked


def merge_translations(rows):
    """Drop the untranslated twin of a premiere that is also listed in Japanese."""
    groups = defaultdict(list)
    for row in rows:
        if row_id(row):
            groups[(row_id(row), row.get("date"), row.get("service"))].append(row)
    dropped = set()
    for group in groups.values():
        if any(JAPANESE.search(row["title"]) for row in group):
            dropped.update(id(row) for row in group if not JAPANESE.search(row["title"]))
    return [row for row in rows if id(row) not in dropped]


def main(root=ROOT):
    names = [root / f"{name}.json" for name in CATALOGS + ("availability",)] + sorted((root / "rankings").glob("*.json"))
    titles, posters = index(json.loads(path.read_text(encoding="utf-8")) for path in names if path.exists())
    for name in ("streaming.json", "movies.json"):
        path = root / name
        data = json.loads(path.read_text(encoding="utf-8"))
        streaming = [row for row in data["movies"] if row.get("event") == "streaming"]
        linked = link(streaming, titles, posters)
        kept = {id(row) for row in merge_translations(streaming)}
        movies = [row for row in data["movies"] if row.get("event") != "streaming" or id(row) in kept]
        merged = len(data["movies"]) - len(movies)
        if linked or merged:
            write_json_atomic(path, {**data, "movies": movies})
        print(f"{name}: linked={linked} merged={merged} without id={sum(1 for r in movies if r.get('event') == 'streaming' and not row_id(r))}")


if __name__ == "__main__":
    main()
