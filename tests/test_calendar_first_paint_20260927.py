from pathlib import Path
s=Path('index.html').read_text()
boot=s[s.index('async function boot()'):]
first=boot[:boot.index('let md=await mr.json()')]
def test_calendar_is_painted_once_without_a_partial_stopgap():
    assert 'fastInitialCalendarPaint' not in s
    assert '読み込み中' in s[s.index('id="dates"'):s.index('id="dates"')+80]
def test_first_paint_does_not_wait_for_large_detail_data_or_the_worker():
    for name in ('theater_schedules','theaters_master','locations.json','fetchBackendOrFallback'):
        assert name not in first
    assert 'mode==="streaming"?getStatic("data/availability.json"):null' in first
def test_catalog_is_revalidated_and_not_replaced_by_a_second_source():
    assert 'fetch("data/movies.json",{cache:"force-cache"})' not in s
    assert '/api/calendar' not in s
    assert '/api/calendar' not in Path('discover.html').read_text()
