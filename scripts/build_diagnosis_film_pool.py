#!/usr/bin/env python3
"""Build the film pool for ハリー・ポッター寮診断 (favorites to pick from + recommendations).

Source: data/rankings/<region>-<tmdbGenreId>-<decade>.json (TMDB popularity rankings, already
approved, posters included). No network access. Output: data/diagnosis-film-pool.json

- favorites: well-known films (high vote counts, 2000+) so most people recognise them; the page
  draws a fresh random 18 each time.
- films: well-known films (1990+) per diagnosis genre for recommendations, each with a poster.
"""
from __future__ import annotations

import datetime as dt
import json
import re
import unicodedata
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


def norm(title: str) -> str:
    return re.sub(r"[\s\W_]+", "", unicodedata.normalize("NFKC", str(title)).lower())


def build_title_index(ranked: dict[str, dict]) -> dict[str, dict]:
    """Normalised title -> best known film (poster, year, votes, genres) across rankings, best10 candidates and movies.json."""
    idx: dict[str, dict] = {}
    # Re-release listings carry the re-release year; the earliest year seen for a TMDB id is the original one.
    first_year: dict[str, int] = {}

    def add(title, year, poster, votes, id_, genres) -> None:
        poster, year = str(poster or ""), str(year or "")[:4]
        if not title or not POSTER_RE.match(poster) or not year.isdigit():
            return
        first_year[str(id_)] = min(int(year), first_year.get(str(id_), int(year)))
        key = norm(title)
        if key and (key not in idx or votes > idx[key]["votes"]):
            idx[key] = {"id": str(id_), "title": str(title), "year": int(year), "poster": poster, "votes": votes, "genres": genres}

    for f in ranked.values():
        add(f["title"], f["year"], f["poster"], f["votes"], f["id"], f["genres"])
    for path in sorted((ROOT / "data/best10-candidates").glob("*.json")):
        for f in json.loads(path.read_text(encoding="utf-8")).get("films", []):
            add(f.get("title"), f.get("year"), f.get("poster"), 0, f.get("id"), [])
    movies_path = ROOT / "data/movies.json"
    if movies_path.exists():
        for f in json.loads(movies_path.read_text(encoding="utf-8")).get("movies", []):
            add(f.get("title"), str(f.get("date", ""))[:4], f.get("poster"), int(float(f.get("votes") or 0)), f.get("id"), [])
    for film in idx.values():
        film["year"] = first_year[film["id"]]
    return idx


def resolve_curation(idx: dict[str, dict]) -> tuple[dict, dict, list[dict]]:
    """Resolve hand-curated picks (data/diagnosis-curation.json) to films with posters. Unresolved or pre-1990 titles are dropped."""
    cur = json.loads((ROOT / "data/diagnosis-curation.json").read_text(encoding="utf-8"))

    def pick(entry) -> dict | None:
        film = idx.get(norm(entry[0]))
        if not film or film["year"] < REC_FROM_YEAR:
            return None
        return {"id": film["id"], "title": film["title"], "year": film["year"], "poster": film["poster"], "reason": str(entry[1]).strip()}

    related, favorite_films = {}, []
    for row in cur.get("favorites", []):
        base = idx.get(norm(row["title"]))
        items = [x for x in (pick(e) for e in row.get("related", [])) if x]
        if base and items:
            related[row["title"]] = items
            favorite_films.append({"id": base["id"], "title": base["title"], "year": base["year"], "poster": base["poster"],
                                   "genres": base["genres"] or ["ドラマ"], "votes": base["votes"]})
    roles = {}
    for role_id, entries in cur.get("roles", {}).items():
        items = [x for x in (pick(e) for e in entries) if x]
        if items:
            roles[role_id] = items
    return related, roles, favorite_films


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
    related, roles, curated_favorites = resolve_curation(build_title_index(films))
    # Every favourite that has hand-picked related films must be offered as a choice.
    seen_titles = {norm(f["title"]) for f in curated_favorites}
    favorites = [f for f in favorites if norm(f["title"]) not in seen_titles] + curated_favorites

    def slim(f: dict) -> dict:
        return {"id": f["id"], "title": f["title"], "year": f["year"], "poster": f["poster"], "genres": f["genres"], "votes": f["votes"]}

    payload = {
        "generated_at": dt.date.today().isoformat(),
        "source": "data/rankings (TMDB)",
        "favorites": [slim(f) for f in favorites],
        "curated": {"related": related, "roles": roles},
        "films": sorted((slim(f) for f in rec.values()), key=lambda f: -f["votes"]),
    }
    (ROOT / "data/diagnosis-film-pool.json").write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"favorites={len(payload['favorites'])} films={len(payload['films'])} related={len(related)} roles={len(roles)}")


if __name__ == "__main__":
    main()
