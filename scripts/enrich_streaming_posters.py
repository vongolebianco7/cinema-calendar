#!/usr/bin/env python3
"""Attach TMDB poster URLs to official streaming announcements by strict identity.

The official source remains authoritative for date and service. Existing TMDB
IDs are preferred. Without an ID, a title search is eligible only when the
reviewed movie release year is also present and exactly matches one result.
Ambiguous or yearless titles are left without a poster rather than guessed.
"""
import json
import os
import pathlib
import re
import tempfile
import time
import unicodedata
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
INPUT = ROOT / "data/streaming-official-current.json"
CATALOG = ROOT / "data/movies.json"
DIRECTOR_CATALOG = ROOT / "data/directors-mobile.json"
BASE = "https://api.themoviedb.org/3/search/movie"
DETAILS = "https://api.themoviedb.org/3/movie/{}"
IMAGE_BASE = "https://image.tmdb.org/t/p/w500"
POSTER_SEARCH_ALIASES = {
    # Alternate titles used only to find artwork; these never set a TMDB identity.
    "スカイ・フォース": "Sky Force",
    "デッドウォーカー・インフェルノ": "Deadwalker: Inferno",
    "ヒットマン・ボディガード": "The Hitman's Bodyguard",
    "ヒットマン リサージェンス": "Hitman 2",
    "大海原のソングライン": "Songlines",
    "ブラック･ロータス 誓いの刻印": "Black Lotus",
    "ブラック・ロータス 誓いの刻印": "Black Lotus",
    "鬼哭 忌まわしき地": "The Cursed Land",
    "トレンケ・ラウケン Part1": "Trenque Lauquen",
    "トレンケ・ラウケン Part2": "Trenque Lauquen",
    "ガーディング・スター": "Guarding Stars",
    "ヌーヴェルヴァーグ": "Nouvelle Vague",
    "プリミティブ・ウォー　恐竜戦争": "Primitive War",
}

OFFICIAL_IDENTITY_ALIASES = {
    # Netflix's official Spain announcement names Proxies as En nombre de otro.
    # Recheck only rows carrying a fuzzy poster marker; require one exact TMDB
    # title/year result before replacing the fallback poster or assigning an ID.
    "Proxies": "En nombre de otro",
}


LOCAL_TITLE_ALIASES = {
    # U-NEXT adds the descriptive "映画" prefix to its official title.
    "映画 仮面ライダーゼッツ さよならのミッション": "仮面ライダーゼッツ さよならのミッション",
    # Amazon's official November 2026 announcement supplies the original
    # title MADDEN. The reviewed local TMDB catalog stores that title in
    # English, while the streaming row uses the Japanese transcription.
    "マッデン": "Madden",
    # U-NEXT adds the descriptive "映画" prefix here as well.
    "映画　超宇宙刑事ギャバン　インフィニティ　太陽が泣いた日": "超宇宙刑事ギャバン インフィニティ 太陽が泣いた日",
}


def normalize(value):
    return "".join(c for c in unicodedata.normalize("NFKC", str(value or "")).casefold() if c.isalnum())


def _catalog_records(value):
    """Yield poster-bearing TMDB movie records from supported catalog shapes."""
    if isinstance(value, dict):
        if (value.get("id") and value.get("poster") and
                (value.get("title") or value.get("original_title"))):
            yield value
        for child in value.values():
            yield from _catalog_records(child)
    elif isinstance(value, list):
        for child in value:
            yield from _catalog_records(child)


def enrich(path=INPUT, api_key=None, opener=urllib.request.urlopen, delay=0.35, catalog_path=CATALOG):
    # An explicit empty key disables external requests, which keeps offline tests and
    # deployments without credentials from silently inheriting a process secret.
    api_key = os.environ.get("TMDB_API_KEY", "") if api_key is None else api_key
    data = json.loads(path.read_text(encoding="utf-8"))
    rows = data.get("movies") if isinstance(data, dict) else None
    if not isinstance(rows, list) or not rows:
        raise ValueError("Official streaming output is invalid; existing data is preserved")

    # Reuse existing, locally reviewed TMDB identities where the announced
    # title has exactly one normalized match in the canonical movie catalog.
    catalog_paths = [catalog_path]
    if catalog_path.resolve() == CATALOG.resolve():
        # Director credits are refreshed from TMDB movie-credit identities and
        # contain reviewed IDs/posters absent from the compact movie catalog.
        catalog_paths.append(DIRECTOR_CATALOG)
    by_title = {}
    by_id = {}
    for current_path in catalog_paths:
        if not current_path.exists():
            continue
        catalog = json.loads(current_path.read_text(encoding="utf-8"))
        for item in _catalog_records(catalog):
            by_id[str(item["id"])] = item
            for name in (item.get("title"), item.get("original_title")):
                key = normalize(name)
                if key:
                    by_title.setdefault(key, {})[str(item["id"])] = item

    last_request = 0.0
    enriched = ambiguous = unresolved = runtime_enriched = 0
    detail_cache = {}
    # Published-catalog fallback is limited to unique exact-title matches and never assigns movie identity.
    allow_fuzzy_posters = (
        os.environ.get("CINELVA_ALLOW_FUZZY_POSTER_FALLBACK") == "1"
        or path.resolve() == (ROOT / "data/streaming.json").resolve()
    )
    candidate_review = []
    for movie in rows:
        needs_poster = not movie.get("poster")
        needs_runtime = os.environ.get("CINELVA_ENRICH_RUNTIME") == "1" and not (isinstance(movie.get("runtime"), (int, float)) and movie.get("runtime") > 0)
        needs_identity_recheck = (
            movie.get("poster_match_status") == "fuzzy_search_fallback"
            and movie.get("title") in OFFICIAL_IDENTITY_ALIASES
        )
        if not needs_poster and not needs_runtime and not needs_identity_recheck:
            continue
        # Preserve existing canonical identities, regardless of alias.
        # A title search must never override a reviewed movie ID.
        identity_values = [movie.get(field) for field in ("tmdb_id", "tmdbId", "id")
                           if movie.get(field) is not None]
        # A canonical TMDB movie URL is also a reviewed identity. Never use a
        # same-title search when the URL and numeric aliases disagree.
        tmdb_url = movie.get("tmdb")
        if isinstance(tmdb_url, str):
            match = re.fullmatch(r"https://www\.themoviedb\.org/movie/([1-9][0-9]*)/?", tmdb_url)
            if match:
                identity_values.append(int(match.group(1)))
        identity_ids = {str(value) for value in identity_values}
        if len(identity_ids) > 1:
            ambiguous += 1
            candidate_review.append({
                "query": movie.get("title"),
                "reason": "conflicting existing TMDB identity aliases; no poster assigned",
                "candidates": [],
            })
            continue
        reviewed_id = identity_values[0] if identity_values else None
        if isinstance(reviewed_id, str) and reviewed_id.isdecimal():
            reviewed_id = int(reviewed_id)
        if reviewed_id is not None and (not isinstance(reviewed_id, int) or reviewed_id <= 0):
            unresolved += 1
            continue
        if needs_identity_recheck and reviewed_id is not None:
            # An upstream fuzzy search may already have stored a candidate ID.
            # Re-verify that candidate against the officially announced alias,
            # release year, and one exact TMDB result before replacing its art.
            expected_year = movie.get("release_year") or movie.get("year")
            if not api_key or not expected_year:
                unresolved += 1
                continue
            alias = OFFICIAL_IDENTITY_ALIASES[movie.get("title")]
            needle = normalize(alias)
            params = urllib.parse.urlencode({
                "api_key": api_key,
                "query": alias,
                "language": "ja-JP",
                "region": "JP",
                "include_adult": "false",
                "page": 1,
            })
            wait = delay - (time.monotonic() - last_request)
            if wait > 0:
                time.sleep(wait)
            request = urllib.request.Request(BASE + "?" + params, headers={"Accept": "application/json"})
            try:
                with opener(request, timeout=15) as response:
                    result = json.load(response)
                last_request = time.monotonic()
            except Exception:
                unresolved += 1
                continue
            exact = {}
            for candidate in result.get("results", []):
                release_date = candidate.get("release_date") or ""
                if (candidate.get("id") and candidate.get("poster_path")
                        and needle in {normalize(candidate.get("title")), normalize(candidate.get("original_title"))}
                        and release_date.startswith(str(expected_year) + "-")):
                    exact[int(candidate["id"])] = candidate
            if len(exact) == 1 and next(iter(exact)) == reviewed_id:
                identity = next(iter(exact.values()))
                movie["poster"] = IMAGE_BASE + identity["poster_path"]
                movie["tmdb"] = "https://www.themoviedb.org/movie/" + str(reviewed_id)
                movie.pop("poster_match_status", None)
                movie.pop("poster_match_query", None)
                enriched += 1
            elif exact:
                ambiguous += 1
                candidate_review.append({
                    "query": alias,
                    "reason": "official alias/year result conflicts with existing fuzzy identity; row preserved",
                    "candidates": [
                        {"id": movie_id, "title": value.get("title") or "",
                         "original_title": value.get("original_title") or "",
                         "release_date": value.get("release_date") or "",
                         "tmdb_url": "https://www.themoviedb.org/movie/" + str(movie_id)}
                        for movie_id, value in sorted(exact.items())
                    ],
                })
            else:
                unresolved += 1
            continue
        if isinstance(reviewed_id, int) and reviewed_id > 0:
            # An exact reviewed ID in the local catalog is safe to reuse
            # offline; never replace it with a same-title different movie.
            reviewed_catalog = by_id.get(str(reviewed_id))
            if reviewed_catalog is not None:
                if needs_poster and reviewed_catalog.get("poster"):
                    movie["poster"] = reviewed_catalog["poster"]
                local_runtime = reviewed_catalog.get("runtime")
                if needs_runtime and isinstance(local_runtime, (int, float)) and local_runtime > 0:
                    movie["runtime"] = int(local_runtime)
                    runtime_enriched += 1
                movie["id"] = reviewed_id
                movie["tmdb"] = reviewed_catalog.get("tmdb") or (
                    "https://www.themoviedb.org/movie/" + str(reviewed_id)
                )
                if (not needs_poster or movie.get("poster")) and (not needs_runtime or movie.get("runtime")):
                    enriched += 1
                    continue
            if not api_key:
                unresolved += 1
                continue
            try:
                result = detail_cache.get(reviewed_id)
                if result is None:
                    wait = delay - (time.monotonic() - last_request)
                    if wait > 0:
                        time.sleep(wait)
                    request = urllib.request.Request(
                        DETAILS.format(reviewed_id) + "?" + urllib.parse.urlencode({"api_key": api_key, "language": "ja-JP"}),
                        headers={"Accept": "application/json"},
                    )
                    with opener(request, timeout=15) as response:
                        result = json.load(response)
                    last_request = time.monotonic()
                    detail_cache[reviewed_id] = result
                if result.get("id") != reviewed_id:
                    unresolved += 1
                    continue
                if needs_poster and result.get("poster_path"):
                    movie["poster"] = IMAGE_BASE + result["poster_path"]
                runtime = result.get("runtime")
                if needs_runtime and isinstance(runtime, (int, float)) and runtime > 0:
                    movie["runtime"] = int(runtime)
                    runtime_enriched += 1
                movie["id"] = reviewed_id
                movie["tmdb"] = "https://www.themoviedb.org/movie/" + str(reviewed_id)
                if (not needs_poster or movie.get("poster")) and (not needs_runtime or movie.get("runtime")):
                    enriched += 1
                else:
                    unresolved += 1
            except Exception:
                unresolved += 1
            continue
        expected_year = movie.get("release_year") or movie.get("year")
        reviewed_alias = LOCAL_TITLE_ALIASES.get(movie.get("title"))
        if not expected_year and reviewed_alias:
            # A source-reviewed alias may reuse a local identity without a
            # release year only when the alias resolves to one TMDB ID across
            # the entire canonical catalog. Generic same-title records keep
            # requiring a reviewed year, so remakes cannot be guessed.
            alias_matches = by_title.get(normalize(reviewed_alias), {})
            if len(alias_matches) == 1:
                identity = next(iter(alias_matches.values()))
                movie["poster"] = identity["poster"]
                movie["id"] = identity["id"]
                movie["tmdb"] = identity.get("tmdb") or (
                    "https://www.themoviedb.org/movie/" + str(identity["id"])
                )
                release_year = (identity.get("release_year") or identity.get("year") or
                                str(identity.get("release_date") or "")[:4])
                if str(release_year).isdigit() and 1888 <= int(release_year) <= 2100:
                    movie["release_year"] = int(release_year)
                enriched += 1
                continue
            if len(alias_matches) > 1:
                ambiguous += 1
                candidate_review.append({
                    "query": reviewed_alias,
                    "reason": "reviewed alias matched multiple local TMDB identities; no poster assigned",
                    "candidates": [
                        {
                            "id": int(movie_id),
                            "title": identity.get("title"),
                            "original_title": identity.get("original_title"),
                            "release_date": identity.get("release_date") or "",
                            "tmdb_url": identity.get("tmdb") or
                            "https://www.themoviedb.org/movie/" + str(movie_id),
                        }
                        for movie_id, identity in sorted(alias_matches.items())
                    ],
                })
                continue
        if expected_year:
            expected_year = str(expected_year)
        elif not allow_fuzzy_posters:
            unresolved += 1
            candidate_review.append({
                "query": movie.get("title") or movie.get("original_title"),
                "reason": "release year missing; identity assignment skipped",
                "candidates": [],
            })
            continue
        exact = {}
        for name in (movie.get("title"), movie.get("original_title"), LOCAL_TITLE_ALIASES.get(movie.get("title")), OFFICIAL_IDENTITY_ALIASES.get(movie.get("title"))):
            exact.update(by_title.get(normalize(name), {}))
        exact = {
            movie_id: identity for movie_id, identity in exact.items()
            if str(identity.get("release_year") or identity.get("year") or
                   str(identity.get("release_date") or "")[:4]) == expected_year
        }
        if len(exact) == 1:
            identity = next(iter(exact.values()))
            if needs_poster or needs_identity_recheck:
                movie["poster"] = identity["poster"]
            identity_runtime = identity.get("runtime")
            if needs_runtime and isinstance(identity_runtime, (int, float)) and identity_runtime > 0:
                movie["runtime"] = int(identity_runtime)
                runtime_enriched += 1
            movie["id"] = identity["id"]
            movie["tmdb"] = identity.get("tmdb") or "https://www.themoviedb.org/movie/" + str(identity["id"])
            if needs_identity_recheck:
                movie.pop("poster_match_status", None)
                movie.pop("poster_match_query", None)
            identity_year = identity.get("release_year") or identity.get("year")
            if identity_year is None:
                identity_year = str(identity.get("release_date") or "")[:4]
            if str(identity_year).isdigit() and 1888 <= int(identity_year) <= 2100:
                movie["release_year"] = int(identity_year)
            if (not needs_poster or movie.get("poster")) and (not needs_runtime or movie.get("runtime")):
                enriched += 1
            else:
                unresolved += 1
            continue
        if len(exact) > 1:
            ambiguous += 1
            candidate_review.append({
                "query": movie.get("title") or movie.get("original_title"),
                "reason": "multiple exact identities in canonical movie catalog",
                "candidates": [
                    {
                        "id": int(movie_id),
                        "title": identity.get("title"),
                        "original_title": identity.get("original_title"),
                        "release_date": identity.get("release_date") or "",
                        "source": "canonical movie catalog",
                        "tmdb_url": identity.get("tmdb") or "https://www.themoviedb.org/movie/" + str(movie_id),
                    }
                    for movie_id, identity in sorted(exact.items())
                ],
            })
            continue
        if not api_key:
            unresolved += 1
            continue
        title = OFFICIAL_IDENTITY_ALIASES.get(movie.get("title")) or POSTER_SEARCH_ALIASES.get(movie.get("title")) or movie.get("original_title") or movie.get("title")
        needle = normalize(title)
        if not needle:
            unresolved += 1
            continue
        wait = delay - (time.monotonic() - last_request)
        if wait > 0:
            time.sleep(wait)
        params = urllib.parse.urlencode({
            "api_key": api_key,
            "query": title,
            "language": "ja-JP",
            "region": "JP",
            "include_adult": "false",
            "page": 1,
        })
        request = urllib.request.Request(BASE + "?" + params, headers={"Accept": "application/json"})
        try:
            with opener(request, timeout=15) as response:
                result = json.load(response)
        except Exception:
            unresolved += 1
            last_request = time.monotonic()
            continue
        last_request = time.monotonic()
        matches = {}
        exact_candidates = []
        search_candidates = []
        for candidate in result.get("results", [])[:10]:
            if not candidate.get("id"):
                continue
            search_candidates.append({
                "id": int(candidate["id"]),
                "title": candidate.get("title") or "",
                "original_title": candidate.get("original_title") or "",
                "release_date": candidate.get("release_date") or "",
                "exact_title_match": needle in {
                    normalize(candidate.get("title")),
                    normalize(candidate.get("original_title")),
                },
                "has_poster": bool(candidate.get("poster_path")),
                "tmdb_url": "https://www.themoviedb.org/movie/" + str(candidate["id"]),
            })
        for candidate in result.get("results", []):
            if not candidate.get("id") or not candidate.get("poster_path"):
                continue
            if needle not in {normalize(candidate.get("title")), normalize(candidate.get("original_title"))}:
                continue
            release_date = candidate.get("release_date") or ""
            if expected_year and (not release_date.startswith(str(expected_year) + "-")):
                continue
            exact_candidates.append(candidate)
            matches[int(candidate["id"])] = candidate
        if not expected_year:
            matches = {}
        if len(matches) == 1:
            identity = next(iter(matches.values()))
            if needs_poster or needs_identity_recheck:
                movie["poster"] = IMAGE_BASE + identity["poster_path"]
            movie_id = int(identity["id"])
            movie["id"] = movie_id
            movie["tmdb"] = "https://www.themoviedb.org/movie/" + str(movie_id)
            if needs_identity_recheck:
                movie.pop("poster_match_status", None)
                movie.pop("poster_match_query", None)
            release_year = (identity.get("release_date") or "")[:4]
            if release_year.isdigit() and 1888 <= int(release_year) <= 2100:
                movie.setdefault("release_year", int(release_year))
            if needs_runtime and expected_year:
                wait = delay - (time.monotonic() - last_request)
                if wait > 0:
                    time.sleep(wait)
                request = urllib.request.Request(
                    DETAILS.format(movie_id) + "?" + urllib.parse.urlencode({"api_key": api_key, "language": "ja-JP"}),
                    headers={"Accept": "application/json"},
                )
                try:
                    with opener(request, timeout=15) as response:
                        result = json.load(response)
                    last_request = time.monotonic()
                    runtime = result.get("runtime")
                    if result.get("id") == movie_id and isinstance(runtime, (int, float)) and runtime > 0:
                        movie["runtime"] = int(runtime)
                        runtime_enriched += 1
                except Exception:
                    unresolved += 1
            if (not needs_runtime or movie.get("runtime")) and (not needs_poster or movie.get("poster")):
                enriched += 1
            else:
                unresolved += 1
        elif len(matches) > 1:
            ambiguous += 1
            # The user approved approximate artwork for low-priority entries.
            # Keep the source title, year, TMDB ID, and runtime unchanged.
            # More than one exact title/year identity is ambiguous; don't assign an image.
            fuzzy = None
            if needs_identity_recheck:
                unresolved += 1
            elif needs_poster and fuzzy and allow_fuzzy_posters:
                movie["poster"] = IMAGE_BASE + fuzzy["poster_path"]
                movie["poster_match_status"] = "fuzzy_search_fallback"
                movie["poster_match_query"] = title
                if needs_runtime and not movie.get("runtime"):
                    unresolved += 1
                else:
                    enriched += 1
            elif needs_runtime and not movie.get("runtime"):
                unresolved += 1
            candidate_review.append({
                "query": title,
                "reason": "ambiguous exact titles; poster-only fallback applied" if needs_poster and fuzzy and allow_fuzzy_posters else "multiple exact-title candidates; no identity assigned",
                "candidates": [
                    {
                        "id": int(candidate["id"]),
                        "title": candidate.get("title") or "",
                        "original_title": candidate.get("original_title") or "",
                        "release_date": candidate.get("release_date") or "",
                        "exact_title_match": True,
                        "has_poster": bool(candidate.get("poster_path")),
                        "tmdb_url": "https://www.themoviedb.org/movie/" + str(candidate["id"]),
                    }
                    for candidate in matches.values()
                ],
            })
        else:
            # A unique title match without a verified release year may supply a
            # runtime, but never an ID. A poster may use any search hit when the
            # low-priority fallback is explicitly enabled.
            if needs_runtime and not movie.get("runtime") and api_key and len(exact_candidates) == 1:
                candidate = exact_candidates[0]
                movie_id = int(candidate["id"])
                try:
                    wait = delay - (time.monotonic() - last_request)
                    if wait > 0:
                        time.sleep(wait)
                    request = urllib.request.Request(
                        DETAILS.format(movie_id) + "?" + urllib.parse.urlencode({"api_key": api_key, "language": "ja-JP"}),
                        headers={"Accept": "application/json"},
                    )
                    with opener(request, timeout=15) as response:
                        detail = json.load(response)
                    last_request = time.monotonic()
                    runtime = detail.get("runtime")
                    if detail.get("id") == movie_id and isinstance(runtime, (int, float)) and runtime > 0:
                        movie["runtime"] = int(runtime)
                        runtime_enriched += 1
                except Exception:
                    pass
            needle = normalize(title)
            poster_candidates = [
                item for item in result.get("results", [])
                if item.get("poster_path") and needle in {
                    normalize(item.get("title")), normalize(item.get("original_title"))
                }
            ]
            if expected_year:
                same_year = [
                    item for item in poster_candidates
                    if (item.get("release_date") or "").startswith(str(expected_year) + "-")
                ]
                fuzzy = same_year[0] if len(same_year) == 1 else (
                    poster_candidates[0] if len(poster_candidates) == 1 else None
                )
            else:
                fuzzy = poster_candidates[0] if len(poster_candidates) == 1 else None
            if needs_poster and fuzzy and allow_fuzzy_posters:
                movie["poster"] = IMAGE_BASE + fuzzy["poster_path"]
                movie["poster_match_status"] = "fuzzy_search_fallback"
                movie["poster_match_query"] = title
            if needs_identity_recheck:
                unresolved += 1
            elif needs_runtime and not movie.get("runtime"):
                unresolved += 1
            elif needs_poster and not movie.get("poster"):
                unresolved += 1
            elif needs_poster and not allow_fuzzy_posters and not exact_candidates:
                unresolved += 1
            else:
                enriched += 1
            candidate_review.append({
                "query": title,
                "reason": "user-approved poster-only fuzzy fallback; movie identity remains unchanged" if needs_poster and fuzzy and allow_fuzzy_posters else "no unique exact-title candidate; poster left unresolved",
                "candidates": search_candidates,
            })

    if candidate_review:
        print(
            "Streaming poster candidate review (fuzzy fallback keeps movie identity unchanged): "
            + json.dumps(candidate_review, ensure_ascii=False, sort_keys=True),
            flush=True,
        )

    data["poster_enrichment"] = {
        "source": "TMDB identity matches; optional workflow-approved fuzzy posters are explicitly marked",
    }
    content = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    if path.read_text(encoding="utf-8") == content:
        return enriched, ambiguous, unresolved
    with tempfile.NamedTemporaryFile("w", encoding="utf-8", dir=path.parent, delete=False) as tmp:
        tmp.write(content)
        temp_path = tmp.name
    os.replace(temp_path, path)
    return enriched, ambiguous, unresolved


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", default=str(INPUT), help="Streaming JSON snapshot to enrich")
    args = parser.parse_args()
    try:
        counts = enrich(pathlib.Path(args.input))
    except (OSError, ValueError, json.JSONDecodeError) as exc:
        print(f"Streaming poster enrichment failed: {exc}", flush=True)
        raise SystemExit(1)
    print("Streaming poster and runtime enrichment: enriched=%d ambiguous=%d unresolved=%d" % counts)
