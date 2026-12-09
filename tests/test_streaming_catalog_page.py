import json
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]


class CurrentStreamingCatalogContractTests(unittest.TestCase):
    def test_page_uses_observed_availability_separately_from_premiere_dates(self):
        page = (ROOT / "discover.html").read_text(encoding="utf-8") + (ROOT / "js/cinelva-watch-now.js").read_text(encoding="utf-8")
        # Loaded once through the shared JSON loader (js/cinelva-shared-json.js).
        self.assertIn('"data/availability.json"', page)
        self.assertIn("cinelvaSharedJson", page)
        self.assertIn("entry.checked_at", page)
        self.assertIn("7*86400000", page)
        self.assertNotIn('id="theatricalTab"', page)
        self.assertIn('id="streamingPanel"', page)
        self.assertIn('class="wnControls streamingFilters"', page)
        self.assertIn("配信状況は直近の確認結果です。", page)
        self.assertNotIn("直近7日以内に観測がないサービスは掲載していません", page)

    def test_page_exposes_services_and_distinct_access_types(self):
        page = (ROOT / "discover.html").read_text(encoding="utf-8") + (ROOT / "js/cinelva-watch-now.js").read_text(encoding="utf-8")
        for service in ("Netflix", "Prime Video", "U-NEXT", "Disney+", "ABEMA", "WOWOW", "Hulu", "FOD", "Apple TV+", "Lemino", "DMM TV", "TELASA"):
            self.assertIn('"' + service + '"', page)
        for kind in ("flatrate", "rent", "buy"):
            self.assertIn('data-kind="' + kind + '"', page)
        self.assertIn("ポスター未確認", page)
        self.assertIn("CinelvaMovieIdentity", page)

    def test_homepage_links_to_catalog(self):
        home = (ROOT / "index.html").read_text(encoding="utf-8")
        self.assertIn('href="discover.html#watchNow"', home)
        self.assertIn("いま観られる作品", home)

    def test_legacy_streaming_url_redirects_to_discover(self):
        legacy = (ROOT / "streaming.html").read_text(encoding="utf-8")
        self.assertIn("discover.html?view=streaming", legacy)
        redirects = (ROOT / "_redirects").read_text(encoding="utf-8")
        self.assertIn("/streaming.html /discover.html?view=streaming 301", redirects)

    def test_current_snapshot_has_substantial_japan_availability_observations(self):
        data = json.loads((ROOT / "data/availability.json").read_text(encoding="utf-8"))
        self.assertEqual(data["country"], "JP")
        self.assertIn("配信開始日ではありません", data["note"])
        self.assertGreaterEqual(len(data["movies"]), 1500)


if __name__ == "__main__":
    unittest.main()
