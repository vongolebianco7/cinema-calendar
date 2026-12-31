"""Names of the countries for the globe of the settings map, and which country a town lies in.

Source: Natural Earth 1:50m "Admin 0 - Countries" (public domain), the same data as the borders:
https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson

Usage: python scripts/build_country_names.py ne_50m_admin_0_countries.geojson
Writes assets/map/countries.json: "names" is [ja, en, lat, lng, rank] of each country, best known
first, 9 for the small dependencies that are not named on the globe; "grid" is the world in
half degrees from the north-west, as runs of [length, country] with 0 for the sea, otherwise the number of the country plus one. A cell is too coarse beside a border, so "places" gives the
country (counted from 0) of every place of the map for which the grid would be wrong, worked out from the outlines; -1 for places
that belong to no single country, which keep their own name.
"""
import json
import math
import sys
from pathlib import Path

from PIL import Image, ImageDraw

# The everyday name where the official one is longer or not in use on maps in Japan.
SHORT = {'中華人民共和国': '中国', 'アメリカ合衆国': 'アメリカ', '大韓民国': '韓国', '朝鮮民主主義人民共和国': '北朝鮮', '中華民国': '台湾', 'タイ王国': 'タイ',
         '南アフリカ共和国': '南アフリカ', 'モンゴル国': 'モンゴル', 'マリ共和国': 'マリ', 'コソボ共和国': 'コソボ', '中央アフリカ共和国': '中央アフリカ',
         'コンゴ民主共和国': 'コンゴ民主共和国', '南極大陸': '南極', 'アラブ首長国連邦': 'アラブ首長国連邦'}
ENGLISH = {'United States of America': 'United States', 'Dem. Rep. Congo': 'DR Congo', 'S. Sudan': 'South Sudan', 'Central African Rep.': 'Central African Republic',
           'Dominican Rep.': 'Dominican Republic', 'Bosnia and Herz.': 'Bosnia and Herzegovina', 'Eq. Guinea': 'Equatorial Guinea', 'Solomon Is.': 'Solomon Islands'}


# Seas, mountains and regions across several countries, countries of the past, and a city whose status is disputed.
NOWHERE = {'エルサレム', '中東', '地中海', 'アルプス山脈', '日本統治時代の朝鮮', '北極', '北極点'}


def inside(lng, lat, ring):
    hit = False
    for (x1, y1, *_), (x2, y2, *_) in zip(ring, ring[1:] + ring[:1]):
        if (y1 > lat) != (y2 > lat) and lng < (x2 - x1) * (lat - y1) / (y2 - y1) + x1:
            hit = not hit
    return hit


def away(lng, lat, ring):
    """Degrees to the nearest point of an outline."""
    best, shrink = 99, math.cos(math.radians(lat))
    for (x1, y1, *_), (x2, y2, *_) in zip(ring, ring[1:] + ring[:1]):
        ax, ay, bx, by = (x1 - lng) * shrink, y1 - lat, (x2 - lng) * shrink, y2 - lat
        size = (bx - ax) ** 2 + (by - ay) ** 2
        t = max(0, min(1, -(ax * (bx - ax) + ay * (by - ay)) / size)) if size else 0
        best = min(best, math.hypot(ax + t * (bx - ax), ay + t * (by - ay)))
    return best


def country_of(lng, lat, shapes):
    for number, polygons in shapes:
        for polygon in polygons:
            if inside(lng, lat, polygon[0]) and not any(inside(lng, lat, hole) for hole in polygon[1:]):
                return number
    near = min((away(lng, lat, polygon[0]), number) for number, polygons in shapes for polygon in polygons)
    return near[1] if near[0] < 1.5 else -1


def main():
    rows = [f for f in json.loads(Path(sys.argv[1]).read_text(encoding='utf-8'))['features'] if f['properties']['TYPE'] != 'Indeterminate' and f['properties']['LABELRANK'] < 7]
    rows.sort(key=lambda f: (f['properties']['LABELRANK'], -f['properties']['POP_EST']))
    grid = Image.new('I', (720, 360))
    pen = ImageDraw.Draw(grid)
    names = []
    spot = lambda p: ((p[0] + 180) * 2, (90 - p[1]) * 2)
    # The largest first, so that Lesotho stays inside South Africa.
    for number, f in sorted(enumerate(rows, 1), key=lambda r: -r[1]['properties']['POP_EST'] if r[1]['properties']['LABELRANK'] < 3 else 0):
        shape = f['geometry']['coordinates']
        for polygon in shape if f['geometry']['type'] == 'MultiPolygon' else [shape]:
            pen.polygon([spot(p) for p in polygon[0]], fill=number)
    for f in rows:
        p = f['properties']
        names.append([SHORT.get(p['NAME_JA'], p['NAME_JA']), ENGLISH.get(p['NAME'], p['NAME']), round(p['LABEL_Y'], 1), round(p['LABEL_X'], 1),
                      9 if p['TYPE'] == 'Dependency' and p['NAME'] != 'Greenland' else p['LABELRANK']])
    runs = []
    for value in memoryview(grid.tobytes()).cast('i'):
        if runs and runs[-1][1] == value:
            runs[-1][0] += 1
        else:
            runs.append([1, value])
    cells = list(memoryview(grid.tobytes()).cast('i'))
    shapes = [(k, f['geometry']['coordinates'] if f['geometry']['type'] == 'MultiPolygon' else [f['geometry']['coordinates']]) for k, f in enumerate(rows)]
    exact = {}
    for name, _, lat, lng, *_ in json.loads((Path(__file__).resolve().parents[1] / 'data/movie-map.json').read_text(encoding='utf-8'))['places']:
        land = -1 if name in NOWHERE else country_of(lng, lat, shapes)
        if cells[min(359, int((90 - lat) * 2)) * 720 + int((lng + 180) * 2) % 720] - 1 != land:
            exact[name] = land
    out = Path(__file__).resolve().parents[1] / 'assets/map/countries.json'
    out.write_text(json.dumps({'source': 'Natural Earth (public domain)', 'names': names, 'places': exact, 'grid': [n for run in runs for n in run]}, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    print(len(names), 'countries,', len(exact), 'exact,', len(runs), 'runs,', out.stat().st_size, 'bytes')


if __name__ == '__main__':
    main()
