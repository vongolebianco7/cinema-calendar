"""Derive per-film format availability from official theater schedules.

Reads data/theater_schedules.json (official 109シネマズ schedules) and writes the
auto-managed `live_formats` section of data/screening_format_evidence.json.
Curated fields elsewhere in that file are never modified.
"""
import json, re, datetime, pathlib, unicodedata

ROOT = pathlib.Path(__file__).resolve().parent.parent
SCHEDULES = ROOT / "data" / "theater_schedules.json"
EVIDENCE = ROOT / "data" / "screening_format_evidence.json"
TAG_RE = re.compile(r"[\[［(（]([^\]］)）]+)[\]］)）]")


def norm_title(title):
    # Must stay identical to normTitle() in js/screening-model-v7.js.
    t = unicodedata.normalize("NFKC", TAG_RE.sub("", str(title or "")))
    return re.sub(r"[\s/:・\-~〜!?.,、。'\"“”…『』「」【】〈〉《》]", "", t).lower()


def formats_of(title, screen=""):
    tags = " ".join(TAG_RE.findall(str(title or ""))) + " " + str(screen or "")
    up = tags.upper()
    out = set()
    if "IMAX" in up:
        out.add("imax")
    if "4DX" in up:
        out.add("4dx")
    if "MX4D" in up:
        out.add("mx4d")
    if "SCREENX" in up:
        out.add("screenx")
    if "DOLBY CINEMA" in up or "ドルビーシネマ" in tags:
        out.add("dolby_cinema")
    return sorted(out)


def build(schedules):
    live = {}
    for row in schedules:
        key = norm_title(row.get("title"))
        if not key:
            continue
        fm = row.get("formats") or formats_of(row.get("title"), row.get("screen"))
        entry = live.setdefault(key, {"formats": set(), "theaters": set(), "last_seen": ""})
        entry["formats"].update(fm)
        entry["theaters"].add(row.get("theater") or "")
        entry["last_seen"] = max(entry["last_seen"], str(row.get("date") or ""))
    return {
        k: {"formats": sorted(v["formats"]), "theaters": len(v["theaters"] - {""}), "last_seen": v["last_seen"]}
        for k, v in sorted(live.items())
        if v["formats"]
    }


def main():
    data = json.loads(SCHEDULES.read_text(encoding="utf-8"))
    evidence = json.loads(EVIDENCE.read_text(encoding="utf-8"))
    evidence["live_formats"] = {
        "generated_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "source": data.get("source", ""),
        "schedule_generated_at": data.get("generated_at", ""),
        "policy": "Auto-generated from official theater schedules. A format seen here confirms a Japanese release of that version; absence proves nothing.",
        "titles": build(data.get("schedules", [])),
    }
    EVIDENCE.write_text(json.dumps(evidence, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("live_formats titles:", len(evidence["live_formats"]["titles"]))


if __name__ == "__main__":
    main()
