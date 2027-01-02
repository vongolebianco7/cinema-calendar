import datetime, sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "scripts"))
import build_community_scores as b

NOW = datetime.datetime(2026, 12, 4, tzinfo=datetime.timezone.utc)

def fake(calls, table):
    def get(path, params):
        calls.append(path)
        return table[path] if not callable(table[path]) else table[path](params)
    return get

def test_refreshes_every_listed_film_and_stamps():
    movies = [{"id": 1, "title": "A", "score": 0.0}, {"id": 2, "title": "B", "score": 7.1}]
    calls, store = [], {}
    b.run(movies, store, fake(calls, {"/movie/1": {"vote_average": 6.84}, "/movie/2": {"vote_average": 7.4}}), NOW, sleep=0)
    assert calls == ["/movie/1", "/movie/2"] and store["id:1"][0] == 6.8 and store["id:2"][0] == 7.4

def test_no_votes_recorded_as_zero_and_skipped_while_fresh():
    movies = [{"id": 1, "title": "A", "score": 0}]
    calls, store = [], {}
    g = fake(calls, {"/movie/1": {"vote_average": 0}})
    b.run(movies, store, g, NOW, sleep=0)
    assert store["id:1"][0] == 0.0
    b.run(movies, store, g, NOW + datetime.timedelta(days=1), sleep=0)
    assert calls == ["/movie/1"]

def test_stale_entry_refreshed_and_failure_keeps_old():
    movies = [{"id": 1, "title": "A", "score": 0}]
    store = {"id:1": [5.0, (NOW - datetime.timedelta(days=9)).isoformat()]}
    def boom(path, params): raise OSError("x")
    b.run(movies, store, boom, NOW, sleep=0)
    assert store["id:1"][0] == 5.0

def test_title_year_search_requires_exact_match():
    movies = [{"title": "みらい", "date": "2026-12-05", "score": 0}]
    calls, store = [], {}
    res = {"results": [{"title": "別作品", "release_date": "2026-01-01", "vote_average": 9},
                       {"title": "みらい", "release_date": "2026-12-05", "vote_average": 7.04}]}
    b.run(movies, store, fake(calls, {"/search/movie": res}), NOW, sleep=0)
    assert store["t:みらい|2026"][0] == 7.0

def test_budget_and_cleanup():
    movies = [{"id": i, "title": "t", "score": 0} for i in range(1, 6)]
    store = {"id:99": [3.0, NOW.isoformat()]}
    calls = []
    b.run(movies, store, fake(calls, {f"/movie/{i}": {"vote_average": 1} for i in range(1, 6)}), NOW, budget=2, sleep=0)
    assert len(calls) == 2 and "id:99" not in store

def test_unresolved_is_null_not_zero():
    movies = [{"title": "zz", "date": "2026-12-05", "score": 0}]
    store = {}
    b.run(movies, store, fake([], {"/search/movie": {"results": []}}), NOW, sleep=0)
    assert store["t:zz|2026"][0] is None

def test_new_releases_are_rechecked_daily():
    movies = [{"id": 1, "title": "New", "date": "2026-12-01"}, {"id": 2, "title": "Old", "date": "2026-01-01"}]
    calls, store = [], {}
    g = fake(calls, {"/movie/1": {"vote_average": 0}, "/movie/2": {"vote_average": 7}})
    b.run(movies, store, g, NOW, sleep=0)
    b.run(movies, store, g, NOW + datetime.timedelta(days=1), sleep=0)
    assert calls == ["/movie/1", "/movie/2", "/movie/1"]
