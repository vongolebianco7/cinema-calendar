import sys
import urllib.error
from pathlib import Path

import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from robots_guard import RobotsBlocked, ensure_allowed  # noqa: E402

_tc = unittest.TestCase()

URL = "https://cinema.109cinemas.net/cgi-bin/pc/site/det.cgi?tsc=I1&ymd=2026-12-02"


def serve(text):
    return lambda url: text.encode("utf-8")


def http_error(code):
    def fetch(url):
        raise urllib.error.HTTPError(url, code, "x", {}, None)
    return fetch



class RobotsGuardTests(unittest.TestCase):

    def test_allows_when_robots_permits(self):
        assert ensure_allowed(URL, serve("User-agent: *\nDisallow: /admin/\n"))

    def test_stops_when_robots_disallows_path(self):
        with _tc.assertRaises(RobotsBlocked):
            ensure_allowed(URL, serve("User-agent: *\nDisallow: /cgi-bin/\n"))

    def test_stops_when_robots_disallows_cinelva_specifically(self):
        with _tc.assertRaises(RobotsBlocked):
            ensure_allowed(URL, serve("User-agent: Cinelva\nDisallow: /\n"))

    def test_missing_robots_means_no_restriction(self):
        assert ensure_allowed(URL, http_error(404))

    def test_forbidden_or_unreadable_robots_stops(self):
        with _tc.assertRaises(RobotsBlocked):
            ensure_allowed(URL, http_error(403))

        def broken(url):
            raise OSError("timeout")

        with _tc.assertRaises(RobotsBlocked):
            ensure_allowed(URL, broken)

    def test_updater_checks_robots_before_requests(self):
        src = (ROOT / "scripts" / "update_theaters.py").read_text(encoding="utf-8")
        assert src.index("ensure_allowed(") < src.index("for th in THEATERS:")

    def test_public_pages_carry_attribution_and_trademark_notice(self):
        pages = ["agent", "critic", "events", "experience", "my-best10", "my-cinemap",
                 "poster-quiz", "chain-quiz", "rankings", "revivals", "search", "specials",
                 "streaming", "house-diagnosis", "index"]
        for page in pages:
            html = (ROOT / f"{page}.html").read_text(encoding="utf-8")
            assert "not endorsed or certified by TMDB" in html, page
            assert "各社の商標または登録商標" in html, page
            assert 'href="credits.html"' in html, page
        credits = (ROOT / "credits.html").read_text(encoding="utf-8")
        assert 'id="trademarks"' in credits and 'id="theater-showtimes"' not in credits


if __name__ == "__main__":
    unittest.main()
