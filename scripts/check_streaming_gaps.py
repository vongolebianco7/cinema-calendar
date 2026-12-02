#!/usr/bin/env python3
"""Offline gap detector for the streaming calendar. Makes no network calls.

A service that normally publishes monthly lineups but has zero dated premieres
in the current month (or, from the 25th, next month) is reported as a gap.
Exit code 0 always; a non-empty report is written for the workflow to raise an Issue.
"""
import argparse
import datetime
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
EXPECTED_MONTHLY = ["Netflix", "Prime Video", "U-NEXT", "Hulu", "FOD", "Disney+"]
NEXT_MONTH_FROM_DAY = 25
JST = datetime.timezone(datetime.timedelta(hours=9))


def month_key(day):
    return f"{day.year:04d}-{day.month:02d}"


def next_month(day):
    return datetime.date(day.year + (day.month == 12), day.month % 12 + 1, 1)


def find_gaps(movies, today, expected=EXPECTED_MONTHLY):
    months = [month_key(today)]
    if today.day >= NEXT_MONTH_FROM_DAY:
        months.append(month_key(next_month(today)))
    counts = {}
    for movie in movies:
        service, date = movie.get("service"), movie.get("date", "")
        if service and movie.get("source_url") and len(date) >= 7:
            counts[(service, date[:7])] = counts.get((service, date[:7]), 0) + 1
    return [{"service": s, "month": m} for m in months for s in expected if not counts.get((s, m))]


def render(gaps):
    lines = ["以下のサービスは、公式発表に基づく配信予定が0件です。公式ラインナップの取り込みが漏れている可能性があります。", ""]
    lines += [f"- {g['service']}: {g['month']}" for g in gaps]
    return "\n".join(lines) + "\n"


def main(argv=None):
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", default=str(ROOT / "data/streaming.json"))
    parser.add_argument("--output", default="")
    parser.add_argument("--today", default="")
    args = parser.parse_args(argv)
    today = datetime.date.fromisoformat(args.today) if args.today else datetime.datetime.now(JST).date()
    movies = json.loads(Path(args.input).read_text(encoding="utf-8")).get("movies", [])
    gaps = find_gaps(movies, today)
    print(render(gaps) if gaps else "no streaming gaps")
    if args.output:
        out = Path(args.output)
        if gaps:
            out.write_text(render(gaps), encoding="utf-8")
        elif out.exists():
            out.unlink()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
