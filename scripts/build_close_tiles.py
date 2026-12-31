"""The closest ground of the settings map: level 9 around the towns, 1024px a picture, about 76 m a pixel at the equator.

The shapes come from the ESA WorldCover Sentinel-2 composite of 2021 (CC BY 4.0, open data on AWS), read in windows of its small
copies; the overall colours come from the finished pictures of the levels above, so that nothing changes its look on the way in.

Usage: python scripts/build_close_tiles.py [--only 東京,パリ]
Writes assets/map/globe/9/{x}/{y}.webp and assets/map/globe/close.json. Needs numpy, Pillow, opencv-python-headless, rasterio.
"""
import argparse
import concurrent.futures
import functools
import json
import math
import time

import cv2
import numpy as np
from PIL import Image

from build_terrain_tiles import BUCKET, OUT, ROOT, scenes, soft, spread

LEVEL, SIZE, PAD, DOTS = 9, 1024, 128, 3000  # DOTS: samples along one degree, a quarter of the original
SIDE = SIZE + 2 * PAD


def tiles(only):
    """What a phone shows at the closest distance with the town in the middle."""
    found, size = set(), 1 << LEVEL
    for name, _, lat, lng, kind, *_ in json.loads((ROOT / 'data/movie-map.json').read_text(encoding='utf-8'))['places']:
        if kind < 2 or abs(lat) > 80 or only and name not in only:
            continue
        x = (lng + 180) / 360 * size
        y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * size
        found |= {(int(x + dx) % size, int(y + dy)) for dx in (-.32, .32) for dy in (-.42, .42)}
    return found


@functools.lru_cache(64)
def above(z, x, y):
    path = OUT / str(z) / str(x % (1 << z)) / f'{y}.webp'
    return np.asarray(Image.open(path).convert('RGB')).astype('float32') if path.exists() else None


def look(x, y):
    """The finished picture of the levels above for the same ground, at a quarter of the size, the finest there is for every part."""
    side = SIDE // 4
    at = (np.arange(side) + .5) * 4 - PAD
    out = np.zeros((side, side, 3), 'float32')
    for z in range(5, LEVEL):
        scale = 512 / SIZE / (1 << (LEVEL - z))
        px, py = (x * SIZE + at) * scale, (y * SIZE + at) * scale
        for tx in range(int(px[0] // 512), int(px[-1] // 512) + 1):
            for ty in range(int(py[0] // 512), int(py[-1] // 512) + 1):
                part = above(z, tx, ty)
                if part is None:
                    continue
                cols, rows = np.nonzero(px // 512 == tx)[0], np.nonzero(py // 512 == ty)[0]
                across, down = np.meshgrid((px[cols] - tx * 512 - .5).astype('float32'), (py[rows] - ty * 512 - .5).astype('float32'))
                out[rows[0]:rows[-1] + 1, cols[0]:cols[-1] + 1] = cv2.remap(part, across, down, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    return out


def window(key, left, top, right, bottom):
    """Part of a 1-degree picture in samples of a quarter of its size."""
    import rasterio
    from rasterio.windows import Window
    for attempt in range(5):
        try:
            with rasterio.open('/vsicurl/' + BUCKET + key) as src:
                k = src.width / DOTS
                return src.read([1, 2, 3, 4], window=Window(left * k, top * k, (right - left) * k, (bottom - top) * k),
                                out_shape=(4, bottom - top, right - left), resampling=rasterio.enums.Resampling.nearest).astype('float32')
        except rasterio.errors.RasterioIOError:
            if attempt == 4:
                raise
            time.sleep(3 * (attempt + 1))


def sentinel(x, y, keys):
    at = (np.arange(SIDE) + .5 - PAD) / SIZE
    lng = (x + at) / (1 << LEVEL) * 360 - 180
    lat = np.degrees(np.arctan(np.sinh(math.pi * (1 - 2 * (y + at) / (1 << LEVEL)))))
    out = np.zeros((4, SIDE, SIDE), 'float32')
    for a in range(math.floor(lat.min()), math.floor(lat.max()) + 1):
        for o in range(math.floor(lng.min()), math.floor(lng.max()) + 1):
            key = keys.get((a, (o + 180) % 360 - 180))
            if not key:
                continue
            cols, rows = np.nonzero((lng >= o) & (lng < o + 1))[0], np.nonzero((lat >= a) & (lat < a + 1))[0]
            if not len(cols) or not len(rows):
                continue
            px, py = (lng[cols] - o) * DOTS - .5, (a + 1 - lat[rows]) * DOTS - .5
            left, right = max(0, int(px[0]) - 6), min(DOTS, int(px[-1]) + 7)
            top, bottom = max(0, int(py[0]) - 6), min(DOTS, int(py[-1]) + 7)
            data = window(key, left, top, right, bottom)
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


def picture(x, y, keys):
    band = sentinel(x, y, keys)
    seen = (band[0] > 0).astype('float32')
    if seen[PAD:-PAD, PAD:-PAD].mean() < .01:
        return None
    blue, green, red, nir = band  # B02, B03, B04, B08
    base = look(x, y)
    rgb = (np.clip(np.stack([red, green, blue], -1) / 3200, 0, 1.3) ** .62).astype('float32')
    index = (green - nir) / np.maximum(green + nir, 1)
    water = np.clip((index + .02) / .14, 0, 1) * np.clip((1900 - nir) / 500, 0, 1) * seen
    ground = seen * (1 - water)
    quarter = lambda a: cv2.resize(a, (SIDE // 4, SIDE // 4), interpolation=cv2.INTER_AREA)
    whole = lambda a: cv2.resize(a, (SIDE, SIDE), interpolation=cv2.INTER_CUBIC)
    land, wet = quarter(ground), quarter(water)
    bluish = np.clip((base[..., 2] - base[..., 0] * 1.25 - 5) / 25, 0, 1)
    inland = land ** 3 * (1 - bluish)
    middle = whole(spread(quarter(rgb), land, 10, np.float32([.5, .5, .4])))
    colour = whole(spread(base, inland, 10, np.float32([120, 130, 90])))
    detail = np.clip(rgb / np.maximum(middle, .08), .35, 2.4) ** .95
    top = np.clip(colour * detail, 0, 255)
    # Rivers too narrow for the levels above take the colour of the sea.
    sea = whole(spread(base, bluish * np.clip(wet * 1.2 + (1 - quarter(seen)), 0, 1), 8, np.float32([66, 130, 182])))
    cover = np.clip(np.maximum(water, (1 - seen) * whole(bluish)), 0, 1)[..., None]
    out = top * (1 - cover) + sea * cover
    gap = soft(1 - seen, 4)[..., None] * (1 - cover)
    out = out * (1 - gap) + whole(base) * gap
    return np.clip(out, 0, 255).astype('uint8')[PAD:-PAD, PAD:-PAD]


def make(job):
    (x, y), keys = job
    done = picture(x, y, keys)
    if done is None:
        return None
    path = OUT / str(LEVEL) / str(x) / f'{y}.webp'
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(done).save(path, quality=56, method=6)
    return f'{LEVEL}/{x}/{y}', path.stat().st_size


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--only', default='')
    only = set(filter(None, parser.parse_args().only.split(',')))
    todo, keys, start, made = sorted(tiles(only)), scenes(), time.time(), []
    print(len(todo), 'pictures', flush=True)
    with concurrent.futures.ProcessPoolExecutor(8) as pool:
        for n, one in enumerate(pool.map(make, [(t, keys) for t in todo], chunksize=2), 1):
            if one:
                made.append(one)
            if n % 100 == 0:
                print(n, round(time.time() - start), 's', flush=True)
    (OUT / 'close.json').write_text(json.dumps(sorted(m[0] for m in made), separators=(',', ':')) + '\n')
    print(len(made), 'pictures,', round(sum(m[1] for m in made) / 1e6, 1), 'MB,', round(time.time() - start), 's')


if __name__ == '__main__':
    main()
