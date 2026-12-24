"""Data refreshes that share a queue wait for each other instead of being cancelled."""
import unittest
from pathlib import Path

WORKFLOWS = Path(__file__).resolve().parents[1] / ".github/workflows"


class DataWriteQueueTests(unittest.TestCase):
    def setUp(self):
        self.members = {p.name: p.read_text(encoding="utf-8") for p in WORKFLOWS.glob("*.yml")
                        if "group: cinema-database-write" in p.read_text(encoding="utf-8")}

    def test_every_member_keeps_waiting_runs(self):
        self.assertGreaterEqual(len(self.members), 9)
        for name, text in self.members.items():
            block = text[text.index("group: cinema-database-write"):][:120]
            self.assertIn("cancel-in-progress: false", block, name)
            self.assertIn("queue: max", block, name)

    def test_queued_runs_read_the_current_branch(self):
        for name, text in self.members.items():
            checkout = text[text.index("actions/checkout@v4"):][:260]
            self.assertRegex(checkout, r"ref: (main|\$\{\{ github\.ref \}\})", name)

    def test_only_push_runs_give_way_to_a_newer_movie_refresh(self):
        text = self.members["update-movies.yml"]
        self.assertIn('[ "$GITHUB_EVENT_NAME" = push ]', text)
        self.assertIn("needs.superseded.outputs.skip != 'true'", text)


if __name__ == "__main__":
    unittest.main()
