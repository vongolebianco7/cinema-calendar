from pathlib import Path
s=Path('index.html').read_text()
def test_fast_first_paint_is_only_a_slow_connection_stopgap():
    assert 'async function fastInitialCalendarPaint()' in s
    boot=s.index('async function boot()')
    fast=s.index('setTimeout(fastInitialCalendarPaint,2500)',boot)
    heavy=s.index('Promise.all([',boot)
    assert fast < heavy
    assert 'clearTimeout(slowPaint)' in s
def test_catalog_is_revalidated_and_not_replaced_by_a_second_source():
    assert 'fetch("data/movies.json",{cache:"force-cache"})' not in s
    assert '/api/calendar' not in s
    assert '/api/calendar' not in Path('discover.html').read_text()
