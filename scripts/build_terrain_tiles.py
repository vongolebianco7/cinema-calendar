"""Sharper ground around the places on the settings map, 1024px a picture: level 7 (about 300 m a pixel at the equator) for the
surroundings of every place, level 9 (about 76 m) for the towns themselves. There is no level 8: level 7 is as fine as that would be.

The shapes come from the ESA WorldCover Sentinel-2 composite of 2021 (CC BY 4.0, open data on AWS), read in windows of its small
copies; the overall colours come from the finished pictures of the levels above, so that nothing changes its look on the way in.

Usage: python scripts/build_terrain_tiles.py [--only 東京,パリ]
Runs after build_globe_tiles.py, paint_cities.py and clear_sea.py. Writes assets/map/globe/{7,9}/{x}/{y}.webp and
assets/map/globe/fine.json. Needs numpy, Pillow, opencv-python-headless, rasterio.
"""
import argparse
import concurrent.futures
import functools
import json
import math
import re
import shutil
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
BUCKET = 'https://esa-worldcover-s2.s3.eu-central-1.amazonaws.com/'
SIZE, PAD = 1024, 128
SIDE = SIZE + 2 * PAD
DOTS = {7: 1500, 9: 3000}  # samples read along one degree, of 12000
QUALITY = {7: 54, 9: 52}


def tiles(level, only):
    """Level 7: the place and all its neighbours. Level 9: what a phone shows of a town, and a little more."""
    across, down = ((-1, 0, 1), (-1, 0, 1)) if level == 7 else ((-.45, .45), (-.5, .5))
    found, size = set(), 1 << level
    for name, _, lat, lng, kind, *_ in json.loads((ROOT / 'data/movie-map.json').read_text(encoding='utf-8'))['places']:
        if kind < 2 or abs(lat) > 80 or only and name not in only:
            continue
        x = (lng + 180) / 360 * size
        y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * size
        found |= {(int(x + dx) % size, min(size - 1, max(0, int(y + dy)))) for dx in across for dy in down}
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


def soft(a, sigma):
    return cv2.GaussianBlur(a, (0, 0), sigma)


def spread(colour, weight, sigma, fallback):
    """The colour of a surface carried over to where there is none of it nearby."""
    w = soft(weight, sigma)[..., None]
    return (soft(colour * weight[..., None], sigma) + fallback * .002) / (w + .002)


@functools.lru_cache(64)
def above(z, x, y):
    path = OUT / str(z) / str(x % (1 << z)) / f'{y}.webp'
    return np.asarray(Image.open(path).convert('RGB')).astype('float32') if path.exists() else None


def look(level, x, y):
    """The finished picture of the levels above for the same ground, at a quarter of the size, the finest there is for every part."""
    side = SIDE // 4
    at = (np.arange(side) + .5) * 4 - PAD
    out = np.zeros((side, side, 3), 'float32')
    for z in (5, 6, 7)[:2 if level == 7 else 3]:
        wide = 1024 if z == 7 else 512
        scale = wide / SIZE / (1 << (level - z))
        px, py = (x * SIZE + at) * scale, (y * SIZE + at) * scale
        for tx in range(int(px[0] // wide), int(px[-1] // wide) + 1):
            for ty in range(int(py[0] // wide), int(py[-1] // wide) + 1):
                part = above(z, tx, ty)
                if part is None:
                    continue
                cols, rows = np.nonzero(px // wide == tx)[0], np.nonzero(py // wide == ty)[0]
                across, down = np.meshgrid((px[cols] - tx * wide - .5).astype('float32'), (py[rows] - ty * wide - .5).astype('float32'))
                out[rows[0]:rows[-1] + 1, cols[0]:cols[-1] + 1] = cv2.remap(part, across, down, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    return out


@functools.lru_cache(10)
def window(key, dots, left, top, right, bottom):
    """Part of a 1-degree picture, taken from the small copies inside the file."""
    import rasterio
    from rasterio.windows import Window
    for attempt in range(5):
        try:
            with rasterio.open('/vsicurl/' + BUCKET + key) as src:
                k = src.width / dots
                return src.read([1, 2, 3, 4], window=Window(left * k, top * k, (right - left) * k, (bottom - top) * k),
                                out_shape=(4, bottom - top, right - left), resampling=rasterio.enums.Resampling.nearest).astype('float32')
        except rasterio.errors.RasterioIOError:
            if attempt == 4:
                raise
            time.sleep(3 * (attempt + 1))


def sentinel(level, x, y, keys):
    dots = DOTS[level]
    at = (np.arange(SIDE) + .5 - PAD) / SIZE
    lng = (x + at) / (1 << level) * 360 - 180
    lat = np.degrees(np.arctan(np.sinh(math.pi * (1 - 2 * (y + at) / (1 << level)))))
    out = np.zeros((4, SIDE, SIDE), 'float32')
    for a in range(math.floor(lat.min()), math.floor(lat.max()) + 1):
        for o in range(math.floor(lng.min()), math.floor(lng.max()) + 1):
            key = keys.get((a, (o + 180) % 360 - 180))
            if not key:
                continue
            cols, rows = np.nonzero((lng >= o) & (lng < o + 1))[0], np.nonzero((lat >= a) & (lat < a + 1))[0]
            if not len(cols) or not len(rows):
                continue
            px, py = (lng[cols] - o) * dots - .5, (a + 1 - lat[rows]) * dots - .5
            left, right = max(0, int(px[0]) - 6), min(dots, int(px[-1]) + 7)
            top, bottom = max(0, int(py[0]) - 6), min(dots, int(py[-1]) + 7)
            if level == 7:  # neighbouring pictures read the same files: whole ones can be used again
                left, top, right, bottom = 0, 0, dots, dots
            data = window(key, dots, left, top, right, bottom)
            across, down = np.meshgrid((px - left).astype('float32'), (py - top).astype('float32'))
            # Smoothed to the size of an output pixel, which is larger near the equator.
            blur = max(.35, (px[-1] - px[0]) / max(1, len(px) - 1) / 2.4), max(.35, (py[-1] - py[0]) / max(1, len(py) - 1) / 2.4)
            full = (data.min(axis=0) > 0).astype('float32')
            pick = lambda b: cv2.remap(b, across, down, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
            ok = pick(full) > .5
            share = np.maximum(pick(cv2.GaussianBlur(full, (0, 0), blur[0], sigmaY=blur[1])), .01)
            for k in range(4):
                part = pick(cv2.GaussianBlur(data[k] * full, (0, 0), blur[0], sigmaY=blur[1])) / share
                out[k][rows[0]:rows[-1] + 1, cols[0]:cols[-1] + 1][ok] = np.maximum(part, 1)[ok]
    return out


def picture(level, x, y, keys):
    band = sentinel(level, x, y, keys)
    seen = (band[0] > 0).astype('float32')
    if seen[PAD:-PAD, PAD:-PAD].mean() < .01:
        return None
    blue, green, red, nir = band  # B02, B03, B04, B08
    base = look(level, x, y)
    rgb = (np.clip(np.stack([red, green, blue], -1) / 3200, 0, 1.3) ** .62).astype('float32')
    index = (green - nir) / np.maximum(green + nir, 1)
    water = np.clip((index + .02) / .14, 0, 1) * np.clip((1900 - nir) / 500, 0, 1) * seen
    green_share = (nir - red) / np.maximum(nir + red, 1)
    quarter = lambda a: cv2.resize(a, (SIDE // 4, SIDE // 4), interpolation=cv2.INTER_AREA)
    whole = lambda a: cv2.resize(a, (SIDE, SIDE), interpolation=cv2.INTER_CUBIC)
    bluish = np.clip((base[..., 2] - base[..., 0] * 1.25 - 5) / 25, 0, 1) * np.clip((base[..., 2] - base[..., 1]) / 12, 0, 1)
    # Haze and thin clouds far out at sea are no land; whatever grows there is.
    far_out = np.clip(whole(cv2.erode(bluish, np.ones((13, 13), 'uint8'))), 0, 1)
    water = np.maximum(water, far_out * np.clip((.3 - green_share) / .1, 0, 1) * seen)
    ground = seen * (1 - water)
    land, wet = quarter(ground), quarter(water)
    inland = land ** 3 * (1 - bluish)
    middle = whole(spread(quarter(rgb), land, 10, np.float32([.5, .5, .4])))
    colour = whole(spread(base, inland, 10, np.float32([120, 130, 90])))
    detail = np.clip(rgb / np.maximum(middle, .08), .35, 2.4) ** 1.05
    # Half of what single dots add in colour is noise: roofs would turn pink.
    detail = detail * .65 + detail.mean(axis=2, keepdims=True) * .35
    top = np.clip(colour * detail, 0, 255)
    # Woods and crops are green, also where the ground around them is yellow; sand never is.
    bright = rgb.mean(axis=2)
    leaves = (np.clip((green_share - .42) / .2, 0, 1) * np.clip((.56 - bright) / .1, 0, 1) * np.clip((green / np.maximum(red, 1) - .85) / .15, 0, 1)
              * (.35 + .35 * np.clip((.36 - bright) / .08, 0, 1)))
    light = (top @ np.float32([.3, .59, .11]))[..., None]
    top += (np.float32([.82, 1.12, .52]) * light - top) * leaves[..., None]
    # Bare rock and roofs among green fields are grey, and snow is white.
    bare = np.clip((.32 - green_share) / .15, 0, 1) * np.clip((colour[..., 1] - colour[..., 0]) / 12, 0, 1)
    top += (np.float32([1.06, 1, .87]) * light - top) * (bare * .75)[..., None]
    snow = np.clip((bright - .8) / .2, 0, 1) * np.clip((blue / np.maximum(red, 1) - .85) / .1, 0, 1)
    red_over = colour[..., :1] - colour[..., 1:]
    snow *= 1 - np.clip((red_over[..., 0] + 4) / 6, 0, 1) * np.clip((red_over[..., 1] - 14) / 12, 0, 1)  # the brightest sand is as white, but lies in brown country
    top += (np.float32([240, 243, 246]) - top) * (snow * .9)[..., None]
    # Rivers too narrow for the levels above take the colour of the sea.
    open_sea = bluish * np.clip(wet * 1.2 + (1 - quarter(seen)), 0, 1)
    deep = np.clip(cv2.erode(open_sea, np.ones((9, 9), 'uint8')), 0, 1)
    deep = soft(deep, 3)[..., None] * deep[..., None]  # away from the coast the floor of the sea shows
    sea = whole(spread(base, open_sea, 8, np.float32([66, 130, 182])) * (1 - deep) + base * deep)
    cover = np.clip(np.maximum(water, (1 - seen) * whole(bluish)), 0, 1)[..., None]
    out = top * (1 - cover) + sea * cover
    gap = soft(1 - seen, 4)[..., None] * (1 - cover)
    out = out * (1 - gap) + whole(base) * gap
    return np.clip(out, 0, 255).astype('uint8')[PAD:-PAD, PAD:-PAD]


def make(job):
    (level, x, y), keys = job
    done = picture(level, x, y, keys)
    if done is None:
        return None
    path = OUT / str(level) / str(x) / f'{y}.webp'
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(done).save(path, quality=QUALITY[level], method=6)
    return f'{level}/{x}/{y}', path.stat().st_size


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--only', default='')
    only = set(filter(None, parser.parse_args().only.split(',')))
    keys, start, made = scenes(), time.time(), []
    for level in (7, 9):
        shutil.rmtree(OUT / str(level), ignore_errors=True)
        todo = sorted(tiles(level, only))
        print('level', level, len(todo), 'pictures', flush=True)
        with concurrent.futures.ProcessPoolExecutor(12) as pool:
            for n, one in enumerate(pool.map(make, [((level, *t), keys) for t in todo], chunksize=6), 1):
                if one:
                    made.append(one)
                if n % 100 == 0:
                    print(n, round(time.time() - start), 's', flush=True)
    (OUT / 'fine.json').write_text(json.dumps(sorted(m[0] for m in made), separators=(',', ':')) + '\n')
    print(len(made), 'pictures,', round(sum(m[1] for m in made) / 1e6, 1), 'MB,', round(time.time() - start), 's')


if __name__ == '__main__':
    main()
