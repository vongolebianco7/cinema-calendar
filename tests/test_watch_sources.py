import json
import tempfile
import unittest
import urllib.error
import urllib.request
from pathlib import Path

from scripts import watch_sources as ws

ROOT = Path(__file__).resolve().parents[1]
HOSTS = {"www.ttcg.jp", "www.hibiya.tokyo-midtown.com"}
SECRET = "PERSONAL-DATA-MARKER-4471"


class NormalisationTests(unittest.TestCase):
    def test_ignores_scripts_styles_comments_head_and_whitespace(self):
        a = "<html><head><title>x</title></head><body><script>var t='nonce1'</script><!-- c1 --><p>上映  日程\n12/1</p></body></html>"
        b = "<html><head><title>y</title></head><body><script>var t='nonce2'</script><!-- c2 --><p>上映 日程 12/1</p></body></html>"
        self.assertEqual(ws.digest(a), ws.digest(b))

    def test_visible_text_change_changes_digest(self):
        self.assertNotEqual(ws.digest("<p>12/1</p>"), ws.digest("<p>12/8</p>"))


class SafeUrlTests(unittest.TestCase):
    def test_accepts_plain_https_page_on_enabled_host(self):
        self.assertTrue(ws.is_safe_url("https://www.ttcg.jp/human_shibuya/topics/2026/09161417_37398.html", HOSTS))
        self.assertTrue(ws.is_safe_url("https://www.hibiya.tokyo-midtown.com/hibiya-cinema-festival/line-up/", HOSTS))

    def test_rejects_unsafe_urls(self):
        for url in [
            "http://www.ttcg.jp/a/",  # not https
            "https://user:pw@www.ttcg.jp/a/",  # credentials
            "https://www.ttcg.jp:8443/a/",  # port
            "https://www.ttcg.jp/a/?session=abc",  # query string
            "https://www.ttcg.jp/mypage/",  # account path
            "https://www.ttcg.jp/ticket/reserve/",  # transaction path
            "https://example.com/a/",  # host not enabled
            "https://sumida-artfest.jp/programs/3968/",  # host disabled in allowlist
        ]:
            self.assertFalse(ws.is_safe_url(url, HOSTS), url)

    def test_redirects_only_to_safe_urls(self):
        handler = ws.SafeRedirect(HOSTS)
        request = urllib.request.Request("https://www.ttcg.jp/a/")
        with self.assertRaises(urllib.error.HTTPError):
            handler.redirect_request(request, None, 302, "Found", {}, "https://evil.example/login")
        with self.assertRaises(urllib.error.HTTPError):
            ws.SafeRedirect(HOSTS).redirect_request(request, None, 302, "Found", {}, "https://www.ttcg.jp/mypage/")


class StateTests(unittest.TestCase):
    def test_first_seen_is_not_a_change_then_change_is_detected(self):
        url = "https://www.ttcg.jp/a/"
        entries, changed = ws.update_state({}, {url: ("ok", "aaa")}, "2026-12-07T00:00:00Z")
        self.assertEqual(changed, [])
        entries, changed = ws.update_state(entries, {url: ("ok", "bbb")}, "2026-12-14T00:00:00Z")
        self.assertEqual(changed, [url])
        self.assertEqual(entries[url]["changed_at"], "2026-12-14T00:00:00Z")

    def test_outage_keeps_last_good_hash_and_is_not_a_change(self):
        url = "https://www.ttcg.jp/a/"
        entries, _ = ws.update_state({}, {url: ("ok", "aaa")}, "2026-12-07T00:00:00Z")
        entries, changed = ws.update_state(entries, {url: ("unavailable", None)}, "2026-12-14T00:00:00Z")
        self.assertEqual(changed, [])
        self.assertEqual(entries[url]["sha256"], "aaa")
        entries, changed = ws.update_state(entries, {url: ("ok", "aaa")}, "2026-12-21T00:00:00Z")
        self.assertEqual(changed, [])

    def test_state_rows_only_hold_non_content_fields(self):
        entries, _ = ws.update_state({}, {"https://www.ttcg.jp/a/": ("ok", "aaa")}, "2026-12-07T00:00:00Z")
        self.assertLessEqual(set(entries["https://www.ttcg.jp/a/"]), {"host", "status", "checked_at", "sha256", "changed_at", "first_seen"})


class RunTests(unittest.TestCase):
    def build_root(self, mode="approved", robots_disallow=False):
        directory = tempfile.TemporaryDirectory()
        root = Path(directory.name)
        (root / "quality").mkdir()
        (root / "data").mkdir()
        allowlist = json.loads((ROOT / "quality" / "source-watch-allowlist.json").read_text(encoding="utf-8"))
        allowlist["delay_seconds"] = 0
        (root / "quality" / "source-watch-allowlist.json").write_text(json.dumps(allowlist), encoding="utf-8")
        (root / "data" / "source_registry.json").write_text(json.dumps({"sources": [{"id": allowlist["registry_source_id"], "mode": mode}]}), encoding="utf-8")
        (root / "data" / "events.json").write_text(json.dumps({"events": [
            {"source_url": "https://www.ttcg.jp/human_shibuya/topics/a.html"},
            {"source_url": "https://www.ttcg.jp/mypage/secret/"},
            {"source_url": "https://sumida-artfest.jp/programs/3968/"},
        ]}), encoding="utf-8")
        requested = []

        def fetch(url, *, as_page=False):
            requested.append(url)
            if url.endswith("/robots.txt"):
                return b"User-agent: *\nDisallow: /human_shibuya/\n" if robots_disallow else b"User-agent: *\nAllow: /\n"
            return f"<html><body><p>schedule {SECRET}</p></body></html>".encode()

        return directory, root, fetch, requested

    def test_requests_only_safe_enabled_urls_and_stores_no_text(self):
        directory, root, fetch, requested = self.build_root()
        with directory:
            state, report = ws.run(root=root, fetch=fetch, now="2026-12-07T00:00:00Z", sleep=lambda _: None)
            self.assertEqual(list(state["entries"]), ["https://www.ttcg.jp/human_shibuya/topics/a.html"])
            self.assertNotIn("sumida-artfest.jp", " ".join(requested))
            self.assertNotIn("mypage", " ".join(requested))
            self.assertNotIn(SECRET, json.dumps(state, ensure_ascii=False))
            self.assertEqual(report, "")

    def test_robots_disallow_skips_the_page(self):
        directory, root, fetch, requested = self.build_root(robots_disallow=True)
        with directory:
            state, _ = ws.run(root=root, fetch=fetch, now="2026-12-07T00:00:00Z", sleep=lambda _: None)
            row = state["entries"]["https://www.ttcg.jp/human_shibuya/topics/a.html"]
            self.assertEqual(row["status"], "robots_blocked")
            self.assertNotIn("sha256", row)
            self.assertFalse([u for u in requested if u.endswith("a.html")])

    def test_unapproved_registry_entry_requests_nothing(self):
        directory, root, fetch, requested = self.build_root(mode="disabled")
        with directory:
            with self.assertRaises(SystemExit):
                ws.run(root=root, fetch=fetch, now="2026-12-07T00:00:00Z", sleep=lambda _: None)
            self.assertEqual(requested, [])


class RepositoryPolicyTests(unittest.TestCase):
    def test_only_reviewed_hosts_are_enabled(self):
        allowlist = json.loads((ROOT / "quality" / "source-watch-allowlist.json").read_text(encoding="utf-8"))
        self.assertEqual(ws.enabled_hosts(allowlist), HOSTS)

    def test_workflow_is_weekly_and_never_push_triggered(self):
        text = (ROOT / ".github" / "workflows" / "watch-sources.yml").read_text(encoding="utf-8")
        self.assertIn("schedule:", text)
        self.assertIn("workflow_dispatch:", text)
        self.assertNotIn("push:", text)
        self.assertNotIn("pull_request", text)

    def test_workflow_commits_a_brand_new_state_file(self):
        text = (ROOT / ".github" / "workflows" / "watch-sources.yml").read_text(encoding="utf-8")
        self.assertLess(text.index("git add data/source-watch.json"), text.index("git diff --cached --quiet"))
        self.assertNotIn("git diff --quiet -- data/source-watch.json", text)

    def test_hash_state_does_not_invalidate_the_production_receipt(self):
        text = (ROOT / "scripts" / "verify-production-release.cjs").read_text(encoding="utf-8")
        self.assertIn("'source-watch'", text)


if __name__ == "__main__":
    unittest.main()
