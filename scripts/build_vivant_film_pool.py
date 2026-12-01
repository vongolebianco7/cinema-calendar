#!/usr/bin/env python3
"""Build the film pool for VIVANT診断 (favorites to pick from + recommendations).

Source: data/rankings/<region>-<tmdbGenreId>-<decade>.json (TMDB popularity rankings, already
approved, posters included). No network access. Output: data/vivant-film-pool.json

- favorites: well-known films (high vote counts, 2000+) so most people recognise them; the page
  draws a fresh random 18 each time.
- films: well-known films (1990+) per diagnosis genre for recommendations, each with a poster.
"""
from __future__ import annotations

import datetime as dt
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
POSTER_RE = re.compile(r"^https://image\.tmdb\.org/t/p/w\d+/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp)$", re.I)
JA_RE = re.compile(r"[぀-ヿ㐀-鿿]")
# TMDB genre id -> genre label used by the diagnosis traits.
GENRES = {
    28: "アクション", 878: "SF", 18: "ドラマ", 35: "コメディ", 16: "アニメーション", 12: "アドベンチャー",
    80: "犯罪", 53: "サスペンス", 9648: "サスペンス", 10749: "ロマンス", 27: "ホラー", 14: "ファンタジー", 10402: "ミュージカル",
}
FILE_RE = re.compile(r"^(jp|foreign)-(\d+)-(\d{4})\.json$")
REC_FROM_YEAR = 1990
REC_PER_GENRE = 80
REC_MIN_VOTES = 300
FAV_FROM_YEAR = 2000
FAV_COUNT = 90


def main() -> None:
    films: dict[str, dict] = {}
    for path in sorted((ROOT / "data/rankings").glob("*.json")):
        match = FILE_RE.match(path.name)
        if not match or int(match.group(2)) not in GENRES:
            continue
        genre = GENRES[int(match.group(2))]
        region = match.group(1)
        for row in json.loads(path.read_text(encoding="utf-8")).get("items", []):
            title, year, poster = str(row.get("title") or "").strip(), str(row.get("year") or "")[:4], str(row.get("poster") or "")
            if not title or not year.isdigit() or not POSTER_RE.match(poster) or not JA_RE.search(title):
                continue
            key = str(row.get("id") or title)
            film = films.setdefault(key, {"id": key, "title": title, "year": int(year), "poster": poster, "region": region,
                                          "votes": int(float(row.get("votes") or 0)), "genres": []})
            if genre not in film["genres"]:
                film["genres"].append(genre)
            # "foreign" rankings include every film; appearing in a Japanese list marks it Japanese.
            if region == "jp":
                film["region"] = "jp"
    all_films = list(films.values())

    rec: dict[str, dict] = {}
    for genre in dict.fromkeys(GENRES.values()):
        pool = sorted((f for f in all_films if genre in f["genres"] and f["year"] >= REC_FROM_YEAR and f["votes"] >= REC_MIN_VOTES),
                      key=lambda f: -f["votes"])[:REC_PER_GENRE]
        for f in pool:
            rec[f["id"]] = f
    # Mix well-known foreign and Japanese films so the picks feel familiar to Japanese viewers.
    def top(region: str, n: int) -> list[dict]:
        return sorted((f for f in all_films if f["year"] >= FAV_FROM_YEAR and f["region"] == region), key=lambda f: -f["votes"])[:n]
    favorites = top("foreign", FAV_COUNT * 2 // 3) + top("jp", FAV_COUNT // 3)

    def slim(f: dict) -> dict:
        return {"id": f["id"], "title": f["title"], "year": f["year"], "poster": f["poster"], "genres": f["genres"], "votes": f["votes"]}

    payload = {
        "generated_at": dt.date.today().isoformat(),
        "source": "data/rankings (TMDB)",
        "favorites": [slim(f) for f in favorites],
        "films": sorted((slim(f) for f in rec.values()), key=lambda f: -f["votes"]),
    }
    (ROOT / "data/vivant-film-pool.json").write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"favorites={len(payload['favorites'])} films={len(payload['films'])}")


if __name__ == "__main__":
    main()
