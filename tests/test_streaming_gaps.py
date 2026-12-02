import datetime
import importlib.util
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location("gaps", Path(__file__).resolve().parents[1] / "scripts/check_streaming_gaps.py")
gaps = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gaps)


def row(service, date):
    return {"service": service, "date": date, "source_url": "https://example.com/x", "title": "t"}


class StreamingGapTest(unittest.TestCase):
    def test_zero_current_month_is_reported(self):
        movies = [row(s, "2026-12-05") for s in gaps.EXPECTED_MONTHLY if s != "U-NEXT"]
        self.assertEqual(gaps.find_gaps(movies, datetime.date(2026, 12, 3)), [{"service": "U-NEXT", "month": "2026-12"}])

    def test_next_month_checked_only_from_25th(self):
        movies = [row(s, "2026-12-05") for s in gaps.EXPECTED_MONTHLY]
        self.assertEqual(gaps.find_gaps(movies, datetime.date(2026, 12, 24)), [])
        reported = gaps.find_gaps(movies, datetime.date(2026, 12, 25))
        self.assertEqual({g["month"] for g in reported}, {"2027-01"})
        self.assertEqual(len(reported), len(gaps.EXPECTED_MONTHLY))

    def test_rows_without_source_do_not_count(self):
        bad = [{"service": "U-NEXT", "date": "2026-12-05", "title": "t"}]
        self.assertIn({"service": "U-NEXT", "month": "2026-12"}, gaps.find_gaps(bad, datetime.date(2026, 12, 3)))


if __name__ == "__main__":
    unittest.main()


class FetchBudgetWorkflowTest(unittest.TestCase):
    def test_publisher_feeds_are_fetched_only_by_the_daily_schedule_or_manual_override(self):
        text = (Path(__file__).resolve().parents[1] / ".github/workflows/refresh-official-streaming.yml").read_text(encoding="utf-8")
        step = text.split("- name: Discover official announcement candidates")[1].split("- name:")[0]
        self.assertIn("github.event_name == 'schedule'", step)
        self.assertIn("inputs.force_network", step)
        self.assertEqual(text.count("python scripts/discover_streaming_announcements.py"), 1)
