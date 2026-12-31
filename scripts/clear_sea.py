"""Clears the green patches out of the sea on the globe of the settings map.

Shallow and muddy water is green in the Blue Marble, and where the satellite pictures end offshore it was taken for land. The ESA
WorldCover map of 2021 (CC BY 4.0) knows better: a green dot that it calls water, or has no data for off a coast, takes the colour of the
water around it.

Usage: python scripts/clear_sea.py [--only ロンドン]
Works on the finished pictures, levels 5 to 8; running it again changes nothing more. Needs the packages of paint_cities.py.
"""
import argparse
import concurrent.futures
import json
import math
import tempfile
import time
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from paint_cities import BUCKET, FINE, OUT, QUALITY, ROOT, corners, maps, squares

WATER = 80  # class of the map


def fetch(job):
    """Where one map says water or nothing, read from the small copies inside the file."""
    import rasterio
    key, path = job
    for attempt in range(4):
        try:
            with rasterio.open('/vsicurl/' + BUCKET + key) as src:
                blank = np.isin(src.read(1, out_shape=(FINE, FINE), resampling=rasterio.enums.Resampling.nearest), (0, WATER))
            break
        except rasterio.errors.RasterioIOError:
            if attempt == 3:
                raise
            time.sleep(3 * (attempt + 1))
    if blank.any():
        np.save(path, blank.astype('uint8') * 255)


def clear(job):
    (z, x, y), known = job
    lng, lat = corners(z, x, y)
    if lat.max() > 70 or lat.min() < -58:  # ice is not blue either
        return 0
    blank = np.zeros((512, 512), 'float32')
    for a, o in squares(z, x, y):
        file = known.get((a, o))
        if not file or not Path(file).exists():
            continue
        data = np.load(file)
        cols, rows = np.nonzero((lng >= o) & (lng < o + 3))[0], np.nonzero((lat >= a) & (lat < a + 3))[0]
        if len(cols) and len(rows):
            across, down = np.meshgrid(((lng[cols] - o) / 3 * FINE - .5).astype('float32'), ((a + 3 - lat[rows]) / 3 * FINE - .5).astype('float32'))
            blank[rows[0]:rows[-1] + 1, cols[0]:cols[-1] + 1] = cv2.remap(data, across, down, cv2.INTER_NEAREST, borderMode=cv2.BORDER_REPLICATE) / 255
    if not blank.any():
        return 0
    path = OUT / str(z) / str(x) / f'{y}.webp'
    picture = np.asarray(Image.open(path).convert('RGB')).astype('float32')
    r, g, b = picture[..., 0], picture[..., 1], picture[..., 2]
    green = ((b < np.maximum(g * 1.18, r * 1.35)) & (blank > .5)).astype('uint8')
    if green.sum() < 40:
        return 0
    wide = cv2.dilate(green, np.ones((13, 13), 'uint8')) * (blank > .5)
    # The sea around: blue dots only, near ones first, those further off where a patch is large.
    blue = ((b > g * 1.25) & (wide == 0)).astype('float32')
    if blue.mean() < .01:
        return 0
    sea = np.zeros_like(picture)
    left = np.ones((512, 512, 1), 'float32')
    for sigma in (12, 40, 140):
        weight = cv2.GaussianBlur(blue, (0, 0), sigma)[..., None]
        tone = cv2.GaussianBlur(picture * blue[..., None], (0, 0), sigma) / np.maximum(weight, 1e-6)
        part = np.clip(weight * 8, 0, 1) * left
        sea += tone * part
        left = left - part
    sea += tone * left
    cover = cv2.GaussianBlur(wide.astype('float32'), (0, 0), 2)[..., None] * (blank > .5)[..., None]
    Image.fromarray(np.clip(picture * (1 - cover) + sea * cover, 0, 255).astype('uint8')).save(path, quality=QUALITY[z] + 6, method=6)
    return 1


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--only', default='')
    only = set(filter(None, parser.parse_args().only.split(',')))
    pictures = [(int(p.parts[-3]), int(p.parts[-2]), int(p.stem)) for z in (5, 6, 7, 8) for p in (OUT / str(z)).rglob('*.webp')]
    if only:
        spots = [p for p in json.loads((ROOT / 'data/movie-map.json').read_text(encoding='utf-8'))['places'] if p[0] in only]
        at = lambda p, z: ((p[3] + 180) / 360 * (1 << z), (1 - math.asinh(math.tan(math.radians(p[2]))) / math.pi) / 2 * (1 << z))
        pictures = [(z, x, y) for z, x, y in pictures if any(abs(at(p, z)[0] - x - .5) < 2.6 and abs(at(p, z)[1] - y - .5) < 2.6 for p in spots)]
    start, keys, store = time.time(), maps(), Path(tempfile.mkdtemp())
    wanted = sorted({s for p in pictures for s in squares(*p)} & keys.keys())
    known = {w: str(store / f'{w[0]}_{w[1]}.npy') for w in wanted}
    with concurrent.futures.ThreadPoolExecutor(12) as pool:
        list(pool.map(fetch, [(keys[w], known[w]) for w in wanted]))
    with concurrent.futures.ProcessPoolExecutor(4) as pool:
        cleared = sum(pool.map(clear, [(p, {s: known[s] for s in squares(*p) if s in known}) for p in sorted(pictures)], chunksize=8))
    print(len(wanted), 'maps,', cleared, 'of', len(pictures), 'pictures cleared,', round(time.time() - start), 's')


if __name__ == '__main__':
    main()
