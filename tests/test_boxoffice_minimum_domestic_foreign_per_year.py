from pathlib import Path
import json
import unittest

ROOT = Path(__file__).resolve().parents[1]

# Years where the permitted sources (JMPPA statistics) list fewer than 10 per side. These were
# previously padded from a personal site without reuse permission; do not add years to this list.
KNOWN_SHORT_YEARS={1980,1981,1982,1983,1984,1985,1987,1988,1989,1991,1992,1993,1994,1995,1996,1997,2020,2021}

class BoxOfficeMinimumDomesticForeignPerYearTests(unittest.TestCase):
    def test_every_year_has_at_least_ten_domestic_and_ten_foreign(self):
        data=json.loads((ROOT/'data/boxoffice.json').read_text(encoding='utf-8'))
        by_year=data.get('by_year',{})
        missing=[]
        for year in range(1980,2026):
            rows=by_year.get(str(year),[])
            domestic=sum(1 for r in rows if r.get('region')=='邦画')
            foreign=sum(1 for r in rows if r.get('region')=='洋画')
            if domestic<10 or foreign<10:
                if year not in KNOWN_SHORT_YEARS: missing.append((year,domestic,foreign))
        self.assertFalse(missing, f'Years below 10 per side: {missing}')

if __name__=='__main__':
    unittest.main()

# Coverage policy: every year keeps at least 10 邦画 and 10 洋画 entries, except KNOWN_SHORT_YEARS.
