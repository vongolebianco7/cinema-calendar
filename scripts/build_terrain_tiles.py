"""Sharper ground around the places on the settings map: levels 7 and 8 (about 600 m and 300 m a pixel), 512px each.

Detail, coasts and rivers come from the ESA WorldCover Sentinel-2 composite of 2021 (CC BY 4.0, open data on AWS, read
in windows of its overviews); the overall colours come from the Blue Marble tiles of build_globe_tiles.py, so that the
picture does not change its look on the way in.

Usage: python scripts/build_terrain_tiles.py package/tiles [--only 東京,パリ]
Writes assets/map/globe/{7,8}/{x}/{y}.webp and assets/map/globe/fine.json. Needs numpy, Pillow, opencv-python-headless, rasterio.
"""
import argparse
import concurrent.futures
import json
import math
import re
import shutil
import sys
import tempfile
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
SOURCE_ARG = sys.argv[1] if len(sys.argv) > 1 else 'package/tiles'
from build_globe_tiles import OUT, ROOT, daylight  # noqa: E402

BUCKET = 'https://esa-worldcover-s2.s3.eu-central-1.amazonaws.com/'
HALF = 20037508.342789244
SIZE, PAD = 1024, 64


def tiles(level, reach, only):
    found, size = set(), 1 << level
    for name, _, lat, lng, kind, *_ in json.loads((ROOT / 'data/movie-map.json').read_text(encoding='utf-8'))['places']:
        if kind < 2 or abs(lat) > 80 or only and name not in only:
            continue
        x = (lng + 180) / 360 * size
        y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * size
        for dx in (-reach, 0, reach):
            for dy in (-reach, 0, reach):
                found.add((int(x + dx) % size, min(size - 1, max(0, int(y + dy)))))
    return found


def listing(prefix, delimiter=''):
    """Keys and folders under a prefix of the open bucket."""
    token = ''
    while True:
        query = {'list-type': 2, 'prefix': prefix, 'delimiter': delimiter} | ({'continuation-token': token} if token else {})
        with urllib.request.urlopen(BUCKET + '?' + urllib.parse.urlencode(query), timeout=60) as r:
            tree = ET.fromstring(r.read())
        space = {'s': tree.tag[1:].split('}')[0]}
        for path in ('s:CommonPrefixes/s:Prefix', 's:Contents/s:Key'):
            yield from (e.text for e in tree.findall(path, space))
        token = tree.findtext('s:NextContinuationToken', '', space)
        if not token:
            return


def scenes():
    """South-west corner of each 1-degree picture -> its address."""
    top = list(listing('', '/'))
    print('bucket:', top, flush=True)
    folder = next(p for p in top if 'rgbnir' in p.lower())
    years = list(listing(folder, '/'))
    print('years:', years[:5], flush=True)
    folder = next((p for p in years if '2021' in p), folder)
    out = {}
    for key in listing(folder):
        m = re.search(r'([NS])(\d\d)([EW])(\d{3})[^/]*\.tif$', key)
        if m:
            out[int(m[2]) * (1 if m[1] == 'N' else -1), int(m[4]) * (1 if m[3] == 'E' else -1)] = key
    print(len(out), 'pictures, such as', key, flush=True)
    return out


def blue_marble(x, y):
    """The daylight Blue Marble for one level-7 tile, enlarged to the size of the working picture, and where it is sea."""
    first, need = 128, 8  # source level 7 tiles are 256px: a 512px level-6 tile holds four of them
    span = SIZE // 256  # one level-7 output tile is one source tile, enlarged four times
    big = np.zeros((3 * 256, 3 * 256, 3), 'uint8')
    for i in range(-1, 2):
        for j in range(-1, 2):
            part = Image.open(Path(SOURCE_ARG) / '7' / str((x + i) % first) / f'{min(first - 1, max(0, y + j))}.jpeg').convert('RGB')
            big[(j + 1) * 256:(j + 2) * 256, (i + 1) * 256:(i + 2) * 256] = np.asarray(part)
    day = daylight(big)
    edge = PAD // span + need
    cut = slice(256 - edge, 512 + edge)
    day, raw = day[cut, cut], big[cut, cut].astype('float32')
    r, g, b = raw[..., 0], raw[..., 1], raw[..., 2]
    sea = np.clip((b - np.maximum(r * 1.25, g * 1.02) - 3) / 10, 0, 1) * np.clip((175 - np.maximum(r, g)) / 50, 0, 1)
    side, off = (256 + 2 * edge) * span, need * span
    grow = lambda a: cv2.resize(a, (side, side), interpolation=cv2.INTER_CUBIC)[off:-off, off:-off]
    return np.clip(grow(day.astype('float32')), 0, 255), np.clip(grow(sea), 0, 1)


def corners(x, y):
    """The working picture of one level-7 tile: longitude of each column, latitude of each row."""
    side = SIZE + 2 * PAD
    at = (np.arange(side) + .5 - PAD) / SIZE
    lng = (x + at) / 128 * 360 - 180
    lat = np.degrees(np.arctan(np.sinh(math.pi * (1 - 2 * (y + at) / 128))))
    return lng, lat


def squares(x, y):
    lng, lat = corners(x, y)
    return [(a, o) for a in range(math.floor(lat.min()), math.floor(lat.max()) + 1)
            for o in range(math.floor(lng.min()), math.floor(lng.max()) + 1)]


def fetch(job):
    """One 1-degree picture at a sixteenth of its size, read from the small copies inside the file and kept on disk."""
    import rasterio
    where, key, path = job
    for attempt in range(4):
        try:
            with rasterio.open('/vsicurl/' + BUCKET + key) as src:
                small = src.overviews(1)
                if not small or max(small) < 8:
                    raise SystemExit(f'{key} has no small copies: {small}')
                data = src.read([1, 2, 3, 4], out_shape=(4, 750, 750), resampling=rasterio.enums.Resampling.nearest)
            break
        except rasterio.errors.RasterioIOError:
            if attempt == 3:
                raise
            time.sleep(3 * (attempt + 1))
    np.save(path, data)
    return small


def sentinel(x, y, known):
    lng, lat = corners(x, y)
    side = len(lng)
    out = np.zeros((4, side, side), 'float32')
    for a, o in squares(x, y):
        path = known.get((a, (o + 180) % 360 - 180))
        if not path:
            continue
        data = np.load(path).astype('float32')
        cols, rows = np.nonzero((lng >= o) & (lng < o + 1))[0], np.nonzero((lat >= a) & (lat < a + 1))[0]
        if not len(cols) or not len(rows):
            continue
        across, down = np.meshgrid(((lng[cols] - o) * 750 - .5).astype('float32'), ((a + 1 - lat[rows]) * 750 - .5).astype('float32'))
        # Smoothed to the size of an output pixel, so that nothing flickers between the samples.
        full = (data.min(axis=0) > 0).astype('float32')
        weight = cv2.GaussianBlur(full, (0, 0), .8)
        pick = lambda b: cv2.remap(b, across, down, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        ok = pick(full) > .5
        share = np.maximum(pick(weight), .01)
        for k in range(4):
            part = pick(cv2.GaussianBlur(data[k] * full, (0, 0), .8)) / share
            view = out[k][rows[0]:rows[-1] + 1, cols[0]:cols[-1] + 1]
            view[ok] = np.maximum(part, 1)[ok]
    return out


def soft(a, sigma):
    return cv2.GaussianBlur(a, (0, 0), sigma)


def spread(colour, weight, sigma, fallback):
    """The colour of a surface carried over to where there is none of it nearby."""
    w = soft(weight, sigma)[..., None]
    return (soft(colour * weight[..., None], sigma) + fallback * .002) / (w + .002)


def picture(x, y, known):
    band = sentinel(x, y, known)
    seen = (band[0] > 0).astype('float32')
    if seen.mean() < .002:
        return None
    base, sea = blue_marble(x, y)
    # Bands are B02, B03, B04, B08: blue, green, red, near infrared.
    blue, green, red, nir = band
    rgb = (np.clip(np.stack([red, green, blue], -1) / 3200, 0, 1.3) ** .62).astype('float32')
    index = (green - nir) / np.maximum(green + nir, 1)
    water = np.clip((index + .02) / .14, 0, 1) * np.clip((1900 - nir) / 500, 0, 1) * seen
    ground = seen * (1 - water)
    # Fine structure against its own surroundings, laid over the colours of the Blue Marble.
    mean = spread(rgb, ground, 18, np.float32([.5, .5, .4]))
    detail = np.clip(rgb / np.maximum(mean, .08), .45, 2.1) ** .85
    # The enlarged Blue Marble blurs its coasts, so land and sea each take their colour a little away from the shore.
    inland = cv2.erode(ground, np.ones((9, 9), 'uint8')) * (1 - sea)
    near = np.clip(soft(inland, 6)[..., None] * 12, 0, 1)
    colour = spread(base, inland, 6, np.float32([0, 0, 0])) * near + spread(base, ground * (1 - sea), 24, np.float32([120, 130, 90])) * (1 - near)
    land = np.clip(colour * detail, 0, 255)
    deep = spread(base, cv2.erode(np.clip(sea * 1.4 - .4, 0, 1), np.ones((9, 9), 'uint8')), 12, np.float32([52, 120, 180]))
    wet = np.clip(np.maximum(water, (1 - seen) * sea), 0, 1)[..., None]
    out = land * (1 - wet) + deep * wet
    # Nothing was photographed here (snow, open sea): the enlarged Blue Marble fills in without an edge.
    gap = soft(1 - seen, 3)[..., None]
    out = out * (1 - gap) + base * gap
    return np.clip(out, 0, 255).astype('uint8')[PAD:-PAD, PAD:-PAD]


def save(image, z, x, y, quality):
    path = OUT / str(z) / str(x) / f'{y}.webp'
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(image).save(path, quality=quality, method=6)


def work(job):
    x, y, seven, eight, known = job
    image = picture(x, y, known)
    done = []
    if image is None:
        return done
    if seven:
        save(cv2.resize(image, (512, 512), interpolation=cv2.INTER_AREA), 7, x, y, 66)
        done.append(f'7/{x}/{y}')
    for i, j in eight:
        save(image[j * 512:(j + 1) * 512, i * 512:(i + 1) * 512], 8, x * 2 + i, y * 2 + j, 60)
        done.append(f'8/{x * 2 + i}/{y * 2 + j}')
    return done


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('source')
    parser.add_argument('--only', default='')
    args = parser.parse_args()
    only = set(filter(None, args.only.split(',')))
    seven, eight = tiles(7, 1, only), tiles(8, .4, only)
    for z in (7, 8):
        shutil.rmtree(OUT / str(z), ignore_errors=True)
    start, places = time.time(), sorted(seven | {(x // 2, y // 2) for x, y in eight})
    keys, store = scenes(), Path(tempfile.mkdtemp())
    wanted = {(a, (o + 180) % 360 - 180) for x, y in places for a, o in squares(x, y)} & keys.keys()
    known = {w: str(store / f'{w[0]}_{w[1]}.npy') for w in wanted}
    print(len(places), 'areas from', len(wanted), 'pictures', flush=True)
    with concurrent.futures.ThreadPoolExecutor(12) as pool:
        for n, small in enumerate(pool.map(fetch, [(w, keys[w], known[w]) for w in sorted(wanted)]), 1):
            if n % 200 == 0 or n == 1:
                print('read', n, small, round(time.time() - start), 's', flush=True)
    jobs = []
    for x, y in places:
        jobs.append((x, y, (x, y) in seven, [(i, j) for i in (0, 1) for j in (0, 1) if (x * 2 + i, y * 2 + j) in eight],
                     known))
    done = []
    with concurrent.futures.ProcessPoolExecutor(4) as pool:
        for n, part in enumerate(pool.map(work, jobs), 1):
            done += part
            if n % 50 == 0 or n < 4:
                print(n, 'of', len(jobs), jobs[n - 1][:2], round(time.time() - start), 's', flush=True)
    (OUT / 'fine.json').write_text(json.dumps(sorted(done), separators=(',', ':')) + '\n')
    weight = sum(f.stat().st_size for z in (7, 8) for f in (OUT / str(z)).rglob('*.webp'))
    print(len(done), 'tiles,', round(weight / 1e6, 1), 'MB')


if __name__ == '__main__':
    main()
