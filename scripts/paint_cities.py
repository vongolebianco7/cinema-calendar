"""Cities in the colour of cities on the globe of the settings map: grey and sand instead of the green of the fields around them.

The Blue Marble, which gives the pictures their colours, is a green world with hardly a trace of towns. Where the ESA WorldCover
map of 2021 (CC BY 4.0, open data on AWS) says "built-up", the finished pictures keep their light and shade and take the colour of
stone and concrete, the more so the denser the houses stand.

Usage: python scripts/paint_cities.py [--only 東京,パリ]
Works on the finished pictures of build_globe_tiles.py, levels 3 to 6, once (build_terrain_tiles.py takes its colours from them): assets/map/globe/cities.json
says that it is done. Build the pictures anew before painting again. Needs numpy, Pillow, opencv-python-headless, rasterio.
"""
import argparse
import concurrent.futures
import functools
import json
import math
import re
import tempfile
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'assets/map/globe'
BUCKET = 'https://esa-worldcover.s3.eu-central-1.amazonaws.com/'
BUILT, FINE, COARSE = 50, 1125, 300  # class of the map; dots along the 3 degrees of one file, for levels 7 and 8 and for the others
CITY = np.float32([172, 165, 153])
QUALITY = {3: 76, 4: 76, 5: 78, 6: 72}


def maps():
    """South-west corner of each 3-degree map -> its address."""
    token, out = '', {}
    while True:
        query = {'list-type': 2, 'prefix': 'v200/2021/map/'} | ({'continuation-token': token} if token else {})
        with urllib.request.urlopen(BUCKET + '?' + urllib.parse.urlencode(query), timeout=60) as r:
            tree = ET.fromstring(r.read())
        space = {'s': tree.tag[1:].split('}')[0]}
        for e in tree.findall('s:Contents/s:Key', space):
            m = re.search(r'_([NS])(\d\d)([EW])(\d{3})_Map\.tif$', e.text)
            if m:
                out[int(m[2]) * (1 if m[1] == 'N' else -1), int(m[4]) * (1 if m[3] == 'E' else -1)] = e.text
        token = tree.findtext('s:NextContinuationToken', '', space)
        if not token:
            return out


def fetch(job):
    """The share of houses in one map, read from the small copies inside the file."""
    import rasterio
    key, path = job
    for attempt in range(4):
        try:
            with rasterio.open('/vsicurl/' + BUCKET + key) as src:
                small = src.overviews(1)
                if not small or max(small) < 16:
                    raise SystemExit(f'{key} has no small copies: {small}')
                built = (src.read(1, out_shape=(FINE, FINE), resampling=rasterio.enums.Resampling.nearest) == BUILT).astype('uint8') * 255
            break
        except rasterio.errors.RasterioIOError:
            if attempt == 3:
                raise
            time.sleep(3 * (attempt + 1))
    if built.any():
        np.save(path + '.fine.npy', built)
        np.save(path + '.coarse.npy', cv2.resize(built, (COARSE, COARSE), interpolation=cv2.INTER_AREA))
    return small


@functools.lru_cache(400)
def houses(path, size, sigma):
    file = Path(f'{path}.{size}.npy')
    if not file.exists():
        return None
    return cv2.GaussianBlur(np.load(file).astype('float32') / 255, (0, 0), sigma)


def corners(z, x, y):
    at = (np.arange(512) + .5) / 512
    return (x + at) / (1 << z) * 360 - 180, np.degrees(np.arctan(np.sinh(math.pi * (1 - 2 * (y + at) / (1 << z)))))


def squares(z, x, y):
    lng, lat = corners(z, x, y)
    return [(a, o) for a in range(math.floor(lat.min() / 3) * 3, math.floor(lat.max() / 3) * 3 + 1, 3)
            for o in range(math.floor(lng.min() / 3) * 3, math.floor(lng.max() / 3) * 3 + 1, 3)]


def paint(job):
    (z, x, y), known = job
    size, dots = ('fine', FINE) if z > 6 else ('coarse', COARSE)
    lng, lat = corners(z, x, y)
    share = np.zeros((512, 512), 'float32')
    sigma = max(.7, 360 / (512 << z) / (3 / dots) / 2.2)
    for a, o in squares(z, x, y):
        built = houses(known[a, o], size, sigma) if (a, o) in known else None
        if built is None:
            continue
        cols, rows = np.nonzero((lng >= o) & (lng < o + 3))[0], np.nonzero((lat >= a) & (lat < a + 3))[0]
        if len(cols) and len(rows):
            across, down = np.meshgrid(((lng[cols] - o) / 3 * dots - .5).astype('float32'), ((a + 3 - lat[rows]) / 3 * dots - .5).astype('float32'))
            share[rows[0]:rows[-1] + 1, cols[0]:cols[-1] + 1] = cv2.remap(built, across, down, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    # Seen from afar a town is smaller than a dot: it still leaves a trace.
    share = np.clip(share * {3: 2, 4: 1.8, 5: 1.6, 6: 1.4}.get(z, 1.25), 0, 1)
    if (share > .06).mean() < .0004:
        return 0
    path = OUT / str(z) / str(x) / f'{y}.webp'
    picture = np.asarray(Image.open(path).convert('RGB')).astype('float32')
    light = picture @ np.float32([.3, .59, .11])
    # Light and shade of a town against the rest of the town: measured against dark woods around it, a village would turn white.
    houses_only = share + .02
    usual = cv2.GaussianBlur(light * houses_only, (0, 0), 14) / cv2.GaussianBlur(houses_only, (0, 0), 14)
    relief = np.clip((light / np.maximum(usual, 20)) ** 1.3, .62, 1.24)
    town = CITY * relief[..., None]
    cover = (share ** .8 * .84)[..., None]
    Image.fromarray(np.clip(picture * (1 - cover) + town * cover, 0, 255).astype('uint8')).save(path, quality=QUALITY[z], method=6)
    return 1


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--only', default='')
    only = set(filter(None, parser.parse_args().only.split(',')))
    done = OUT / 'cities.json'
    if done.exists():
        raise SystemExit('The cities are painted already. Build the pictures anew first.')
    pictures = [(int(p.parts[-3]), int(p.parts[-2]), int(p.stem)) for z in QUALITY for p in (OUT / str(z)).rglob('*.webp')]
    if only:
        spots = [p for p in json.loads((ROOT / 'data/movie-map.json').read_text(encoding='utf-8'))['places'] if p[0] in only]
        def near(z, x, y):
            for _, _, lat, lng, *_ in spots:
                px, py = (lng + 180) / 360 * (1 << z), (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * (1 << z)
                if abs(px - x - .5) < 1.6 and abs(py - y - .5) < 1.6:
                    return True
        pictures = [p for p in pictures if p[0] > 4 and near(*p)]
    start, keys, store = time.time(), maps(), Path(tempfile.mkdtemp())
    wanted = sorted({s for p in pictures for s in squares(*p)} & keys.keys())
    known = {w: str(store / f'{w[0]}_{w[1]}') for w in wanted}
    print(len(pictures), 'pictures,', len(wanted), 'of', len(keys), 'maps', flush=True)
    with concurrent.futures.ThreadPoolExecutor(12) as pool:
        for n, small in enumerate(pool.map(fetch, [(keys[w], known[w]) for w in wanted]), 1):
            if n % 200 == 0 or n == 1:
                print('read', n, small, round(time.time() - start), 's', flush=True)
    with concurrent.futures.ProcessPoolExecutor(4) as pool:
        painted = sum(pool.map(paint, [(p, {s: known[s] for s in squares(*p) if s in known}) for p in sorted(pictures)], chunksize=8))
    done.write_text(json.dumps({'source': 'ESA WorldCover 2021 v200, built-up', 'pictures': painted}) + '\n')
    print(painted, 'pictures painted,', round(time.time() - start), 's')


if __name__ == '__main__':
    main()
