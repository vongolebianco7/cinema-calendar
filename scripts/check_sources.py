import json, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
REGISTRY = ROOT / "data" / "source_registry.json"

APPROVED_AUTOMATED_SOURCES = {
    "tmdb",
    "justwatch_via_tmdb",
    "wikidata",
    "wikipedia_setting_categories",
    "wikipedia_number_one_films",
    "syoboi_calendar",
    "official_event_page_change_watch",
}

with REGISTRY.open(encoding="utf-8") as f:
    registry = json.load(f)

sources = {x["id"]: x for x in registry.get("sources", [])}
errors = []

for source_id in APPROVED_AUTOMATED_SOURCES:
    source = sources.get(source_id)
    if not source:
        errors.append(f"Missing source registry entry: {source_id}")
    elif source.get("mode") != "approved":
        errors.append(f"Automated source is not approved: {source_id} ({source.get('mode')})")

COMMERCIAL_VALUES = set(registry.get("commercial_use_values", {}))

for source in registry.get("sources", []):
    if source.get("mode") not in {"approved", "link_only", "disabled"}:
        errors.append(f"Invalid compliance mode for {source.get('id')}: {source.get('mode')}")
    # Every source records whether it may be used once CINELVA becomes commercial.
    if source.get("commercial_use") not in COMMERCIAL_VALUES:
        errors.append(f"Missing or invalid commercial_use for {source.get('id')}: {source.get('commercial_use')}")

if "--commercial" in sys.argv[1:]:
    # Report what must be resolved before monetizing. Only sources in active use matter.
    blockers = [x for x in registry.get("sources", [])
                if x.get("mode") == "approved" and x.get("commercial_use") not in {"allowed", "not_applicable"}]
    print("Before commercial use, resolve:")
    for x in blockers:
        print(f"- {x['id']}: {x['commercial_use']} - {x.get('commercial_use_note', '')}")

if errors:
    print("Compliance gate failed:")
    for error in errors:
        print("-", error)
    sys.exit(1)

print("Compliance gate passed.")
print("Approved automated sources:", ", ".join(sorted(APPROVED_AUTOMATED_SOURCES)))
