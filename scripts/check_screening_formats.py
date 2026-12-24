import json, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
errors = []

search = (ROOT / "search.html").read_text(encoding="utf-8")
# Screening-format recommendation v2 regression gates, including source scoping.
for required in [
    'const FORMAT_ORDER=["standard","imax","dolby_cinema","motion","screenx"]',
    'data/screening_format_evidence.json',
    'function scoreScreeningFormats(',
    'function formatReasonHtml(',
    'function formatSources(',
    '上映方式おすすめの理由',
]:
    if required not in search:
        errors.append(f"search.html missing screening-format v2 requirement: {required}")
if '{name:"Dolby Atmos"' in search:
    errors.append("Dolby Atmos must not be a peer top-level screening format")
if 'sources:e.sources||[]' in search:
    errors.append("screening-format cards must not reuse all evidence sources indiscriminately")

evidence_path = ROOT / "data" / "screening_format_evidence.json"
if not evidence_path.exists():
    errors.append("screening_format_evidence.json is missing")
else:
    evidence = json.loads(evidence_path.read_text(encoding="utf-8"))
    if evidence.get("source_policy") != "official-first; unknown when unverified":
        errors.append("screening format evidence must use official-first / unknown fallback policy")
    if not evidence.get("films"):
        errors.append("screening format evidence has no verified film fixtures")
    for group in [evidence.get("films", {}), evidence.get("title_fixtures", {})]:
        for key, row in group.items():
            for src in row.get("sources", []):
                if not src.get("formats"):
                    errors.append(f"screening evidence source missing format scope: {key} / {src.get('label','source')}")

if errors:
    print("Screening format check failed:")
    for error in errors:
        print("-", error)
    sys.exit(1)

print("Screening format check passed.")
