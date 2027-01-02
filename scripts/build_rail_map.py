#!/usr/bin/env python3
"""Railways and stations of Japan for the theater layer of the globe.

Source: 国土数値情報「鉄道データ」2024年版 (N02-24), 国土交通省, CC BY 4.0
https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N02-2024.html

Usage: build_rail_map.py N02-24_RailroadSection.geojson N02-24_Station.geojson

Writes assets/map/rail-lines.json, GeoJSON that the map library reads in its own worker: the lines by kind (fast = 新幹線, jr,
other) and the dots of the stations by rank (at most 4). assets/map/rail-stops.json names the stations: [name, lat, lng, rank], most important first. The rank counts the
lines that stop there, and more for a 新幹線 station and for the station next to a movie theater.
"""
import json
import math
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
UNIT = 10000
# Centres that the count of lines misses, mostly because every railway there has a name of its own (大阪, 梅田, 大阪梅田).
HUBS = {'大阪': 34.7, '難波': 34.67, '三ノ宮': 34.69, '天神': 33.59, '札幌': 43.07, '広島': 34.4, '上野': 35.71, '銀座': 35.67, '川崎': 35.53, '立川': 35.7, '吉祥寺': 35.7,
        '町田': 35.54, '千葉': 35.61, '船橋': 35.7, '栄': 35.17, '静岡': 34.97, '浜松': 34.7, '金沢': 36.58, '鹿児島中央': 31.58, '那覇空港': 26.2, '県庁前': 26.21}
SLACK = 1.8  # how far a simplified line may leave the real one, in units of some 10 m


def load(path):
    return json.loads(Path(path).read_text(encoding='utf-8'))['features']


def kind(p):
    return 'fast' if p['N02_002'] == '1' else 'jr' if p['N02_002'] == '2' else 'other'


def stitch(parts):
    """Joins sections that meet end to end, so that a line is drawn in one stroke."""
    ends = defaultdict(set)
    parts = {n: p for n, p in enumerate(parts)}
    for n, p in parts.items():
        ends[p[0]].add(n)
        ends[p[-1]].add(n)
    done = []
    while parts:
        n = min(parts)
        line = parts.pop(n)
        for _ in range(2):
            while True:
                found = next((m for m in sorted(ends[line[-1]]) if m in parts), None)
                if found is None:
                    break
                more = parts.pop(found)
                line = line + (more if more[0] == line[-1] else more[::-1])[1:]
            line = line[::-1]
        done.append(line)
    return done


def simplify(line):
    keep = {0, len(line) - 1}
    todo = [(0, len(line) - 1)]
    while todo:
        a, b = todo.pop()
        (ax, ay), (bx, by) = line[a], line[b]
        dx, dy = bx - ax, by - ay
        size = dx * dx + dy * dy
        worst, at = 0, None
        for n in range(a + 1, b):
            px, py = line[n][0] - ax, line[n][1] - ay
            t = max(0, min(1, (px * dx + py * dy) / size)) if size else 0
            far = math.hypot(px - t * dx, py - t * dy)
            if far > worst:
                worst, at = far, n
        if worst > SLACK:
            keep.add(at)
            todo += [(a, at), (at, b)]
    return [line[n] for n in sorted(keep)]


def rounded(line):
    points = [(round(x), round(y)) for x, y in line]
    return tuple(p for n, p in enumerate(points) if not n or p != points[n - 1])


def read_lines(features):
    groups = defaultdict(list)
    for f in features:
        p = f['properties']
        groups[kind(p), p['N02_003'], p['N02_004']].append([(x * UNIT, y * UNIT) for x, y in f['geometry']['coordinates']])
    lines = {'fast': set(), 'jr': set(), 'other': set()}
    for (sort, *_), parts in sorted(groups.items()):
        for line in stitch(parts):
            row = rounded(simplify(line))
            if len(row) > 1:
                lines[sort].add(row)
    return {sort: sorted(rows) for sort, rows in lines.items()}


def read_stops(features, theaters):
    groups = defaultdict(lambda: {'at': [], 'lines': set(), 'fast': False})
    for f in features:
        p, points = f['properties'], f['geometry']['coordinates']
        g = groups[p['N02_005g'], p['N02_005']]
        g['at'].append(points[len(points) // 2] if len(points) > 2 else [(points[0][k] + points[-1][k]) / 2 for k in (0, 1)])
        g['lines'].add((p['N02_003'], p['N02_004']))
        g['fast'] |= p['N02_002'] == '1'
    stops = []
    for (_, name), g in groups.items():
        lng, lat = (sum(a[k] for a in g['at']) / len(g['at']) for k in (0, 1))
        stops.append([name, lat, lng, len(g['lines']) + 2 * g['fast']])
    for _, lat, lng, *_ in theaters:
        far = lambda s: math.hypot(s[1] - lat, (s[2] - lng) * math.cos(math.radians(lat))) * 111.2
        best = min(stops, key=far)
        if far(best) < 1.5 and len(best) == 4:
            best[3] += 3
            best.append(True)
    for name, lat in HUBS.items():
        best = max((s for s in stops if s[0] == name and abs(s[1] - lat) < 0.06), key=lambda s: s[3])
        best[3] = max(best[3], 8)
    return sorted(([name, round(lat, 4), round(lng, 4), rank] for name, lat, lng, rank, *_ in stops), key=lambda s: (-s[3], s[0], s[1]))


def main():
    theaters = json.loads((ROOT / 'data/movie-map-theaters.json').read_text(encoding='utf-8'))['theaters']
    source = '国土数値情報（鉄道データ 2024年）（国土交通省）を加工して作成, CC BY 4.0'
    lines, stops = read_lines(load(sys.argv[1])), read_stops(load(sys.argv[2]), theaters)
    features = [{'type': 'Feature', 'properties': {'kind': k}, 'geometry': {'type': 'MultiLineString', 'coordinates': [[[x / UNIT, y / UNIT] for x, y in row] for row in rows]}} for k, rows in lines.items()]
    features += [{'type': 'Feature', 'properties': {'rank': rank}, 'geometry': {'type': 'MultiPoint', 'coordinates': [[lng, lat] for _, lat, lng, r in stops if min(r, 4) == rank]}} for rank in (1, 2, 3, 4)]
    for name, out in {'rail-lines': {'type': 'FeatureCollection', 'source': source, 'features': features}, 'rail-stops': {'source': source, 'stops': stops}}.items():
        path = ROOT / f'assets/map/{name}.json'
        path.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
        print(path.name, path.stat().st_size, 'bytes')
    print({k: (len(v), sum(map(len, v))) for k, v in lines.items()}, len(stops), 'stations')


if __name__ == '__main__':
    main()
