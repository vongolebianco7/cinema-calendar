"""US dates and services for the English site."""
import datetime as dt
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import us_listings as us  # noqa: E402


def film(dates, providers=None, **more):
    return {'id': 7, 'title': 'A', 'poster_path': '/a.jpg', 'runtime': 100, 'release_date': '2026-05-01', 'release_dates': {'results': [{'iso_3166_1': 'US', 'release_dates': [{'release_date': d + 'T00:00:00.000Z', 'type': t, 'note': n} for d, t, n in dates]}]}, 'watch/providers': {'results': {'US': providers or {}}}, **more}


class UsListings(unittest.TestCase):
    window = ('2026-10-01', '2027-06-01', '2027-01-01')

    def test_services_get_one_name_and_channels_stay_out(self):
        self.assertEqual([us.service(n) for n in ('Netflix Standard with Ads', 'Amazon Prime Video with Ads', 'HBO Max', 'Peacock Premium Plus', 'Paramount+ Amazon Channel', 'Apple TV', 'Apple TV Store', 'Nobody')],
                         ['Netflix', 'Prime Video', 'HBO Max', 'Peacock', None, 'Apple TV+', 'Apple TV Store', None])

    def test_cinema_day_is_the_wide_one_before_it_opens_and_the_first_once_it_has(self):
        self.assertEqual(us.listing(film([('2026-12-25', 2, ''), ('2027-01-09', 3, '')]), *self.window)['cinema'], '2026-12-25')
        self.assertEqual(us.listing(film([('2027-01-20', 2, ''), ('2027-02-03', 3, '')]), *self.window)['cinema'], '2027-02-03')

    def test_a_digital_day_names_a_service_only_with_evidence(self):
        one = {'flatrate': [{'provider_name': 'Netflix'}]}
        self.assertEqual(us.listing(film([('2026-12-05', 4, '')], one), *self.window)['service'], 'Netflix')
        self.assertNotIn('service', us.listing(film([('2026-10-05', 3, ''), ('2026-12-05', 4, '')], one), *self.window))
        self.assertNotIn('service', us.listing(film([('2026-12-05', 4, '')], {**one, 'rent': [{'provider_name': 'Amazon Video'}]}), *self.window))
        self.assertEqual(us.listing(film([('2026-10-05', 3, ''), ('2026-12-05', 4, 'Hulu')]), *self.window)['service'], 'Hulu')

    def test_wrestling_cards_and_fireplace_loops_are_not_films(self):
        show = lambda title, **more: us.listing({**film([('2027-01-05', 4, '')], **more), 'title': title}, '2026-12-01', '2027-02-01', '2027-01-01')
        self.assertIsNone(show('NJPW New Year Dash !! 2027')); self.assertIsNone(show("Harry Potter and the Philosopher's Stone Yule Log"))
        for title in ('94th Annual Christmas in Rockefeller Center', 'CMA Country Christmas', 'NBC100: The Live Celebration', 'Dancing With the Stars: Dancing With the Holidays', 'The Golden Globe Awards 2027'):
            self.assertIsNone(show(title), title)
        for title in ('The Holiday', 'The Parade', '14TH', 'The 12 Dates of Christmas', 'Awards'):
            self.assertIsNotNone(show(title), title)
        self.assertIsNotNone(show('WWE: The Story', genres=[{'id': 99}])); self.assertIsNotNone(show('The Wrestler'))

    def test_no_us_date_no_row(self):
        self.assertIsNone(us.listing(film([('2025-01-01', 3, '')]), *self.window))

    def test_watch_file_round_trip(self):
        with tempfile.TemporaryDirectory() as folder:
            path, now = Path(folder) / 'us/a.json', dt.datetime(2027, 1, 1, 5, tzinfo=dt.timezone.utc)
            watch = us.Watch(path)
            watch.put(12, {'flatrate': [{'provider_name': 'Hulu'}], 'buy': [{'provider_name': 'Amazon Video'}]}, now)
            watch.put(3, None, now)
            watch.save(now)
            again = us.Watch(path)
            self.assertEqual(again.movies['12'][1][0], ['Hulu'])
            self.assertEqual(again.movies['12'][1][4], ['Amazon Video'])
            self.assertEqual(again.movies['3'][0], '2027-01-01T05')


    def test_two_cinema_rows_on_one_day_are_sorted(self):
        rows = [{'type': t, 'release_date': '2024-02-27T00:00:00.000Z'} for t in (2, 3, 3)]
        detail = {'release_dates': {'results': [{'iso_3166_1': 'US', 'release_dates': rows}]}}
        self.assertEqual([d for d, _ in us.us_dates(detail)[0]], ['2024-02-27'] * 3)

    def test_crew_names_and_first_wide_day(self):
        import build_en_crew as crew
        detail = {'credits': {'crew': [{'id': 1, 'job': 'Producer', 'name': 'Cale Boyter'}, {'id': 2, 'job': 'Editor', 'name': '조영욱'}, {'id': 3, 'job': 'Gaffer', 'name': 'X Y'}]},
                  'release_dates': {'results': [{'iso_3166_1': 'US', 'release_dates': [{'type': 2, 'release_date': '2024-02-25'}, {'type': 3, 'release_date': '2024-03-01'}]}]}}
        self.assertEqual((crew.crew(detail), crew.opened(detail), crew.opened(None)), ({1: 'Cale Boyter'}, '2024-03-01', ''))

if __name__ == '__main__':
    unittest.main()
