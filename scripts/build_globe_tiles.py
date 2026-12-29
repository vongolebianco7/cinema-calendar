"""Build the map's surface: NASA's Blue Marble with shaded relief and the sea floor, in full daylight.

Usage: npm pack @freetiler/nasa-bluemarble (MIT; NASA GIBS imagery, free to use with credit), unpack it, then
       python scripts/build_globe_tiles.py package/tiles
Writes assets/map/globe/{z}/{x}/{y}.webp, 512px each: levels 0-5 for the whole Earth, and level 6 only around the
places on the map (listed in assets/map/globe/near.json) to keep the site small. Needs numpy, Pillow, opencv-python-headless.
"""
import concurrent.futures
import json
import math
import shutil
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'assets/map/globe'
SOURCE = Path(sys.argv[1]) if len(sys.argv) > 1 else Path('package/tiles')
TOP = 5
NEAR = 6


def daylight(rgb):
    """Full daylight: open the shadows of the land, and turn the near-black sea into blue water whose floor still shows."""
    p = rgb.astype('float32'); r, g, b = p[...,0], p[...,1], p[...,2]
    top = np.maximum(r, g)
    sea = np.clip((b - np.maximum(r * 1.25, g * 1.02) - 3) / 10, 0, 1) * np.clip((175 - top) / 50, 0, 1)
    # Lakes and the shaded walls of the trenches are almost black: water too, unlike the darkest forest, which stays green.
    black = np.clip((34 - np.maximum(top, b)) / 10, 0, 1) * np.clip((b - g * .78 + 6) / 4, 0, 1)
    sea = cv2.GaussianBlur(np.maximum(sea, black), (0, 0), .8)[..., None]
    x = (p / 255) ** .49
    grey = x.mean(axis=2, keepdims=True)
    land = np.clip(grey + (x - grey) * 1.25, 0, 1) * 1.0 + .03
    # depth: 0 deep trench .. 1 shelf
    d = cv2.GaussianBlur(np.clip((b + g * .6) / 200, 0, 1) ** .62, (0, 0), .8)[..., None]
    deep, mid, shelf = (np.array(c, 'float32') / 255 for c in ((42, 104, 168), (72, 146, 205), (128, 199, 229)))
    water = np.where(d < .55, deep + (mid - deep) * (d / .55), mid + (shelf - mid) * ((d - .55) / .45))
    return (np.clip(land * (1 - sea) + water * sea, 0, 1) * 255).astype('uint8')


def save(picture, z, x, y, quality):
    path = OUT / str(z) / str(x) / f'{y}.webp'
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(picture).save(path, quality=quality, method=5)


def near_places():
    """Level 6 tiles that hold a place, or touch the edge of one that does."""
    found, size = set(), 1 << NEAR
    for _, _, lat, lng, level, films in json.loads((ROOT / 'data/movie-map.json').read_text(encoding='utf-8'))['places']:
        if level == 0 or abs(lat) > 80:
            continue
        x = (lng + 180) / 360 * size
        y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * size
        for dx in (-.35, .35):
            for dy in (-.35, .35):
                found.add((int(x + dx) % size, min(size - 1, max(0, int(y + dy)))))
    return found


def block(args):
    """One level-5 tile (and the wanted level-6 tiles in it), made from 4x4 source tiles plus a margin for the blurs."""
    x, y, near = args
    tile, margin, count = 256, 8, 1 << 7
    full = np.zeros((1024 + 2 * margin, 1024 + 2 * margin, 3), 'uint8')
    for i in range(-1, 5):
        for j in range(-1, 5):
            sy = min(count - 1, max(0, y * 4 + j))
            part = np.asarray(Image.open(SOURCE / '7' / str((x * 4 + i) % count) / f'{sy}.jpeg').convert('RGB'))
            left, top = margin + i * tile, margin + j * tile
            x0, y0, x1, y1 = max(0, left), max(0, top), min(full.shape[1], left + tile), min(full.shape[0], top + tile)
            full[y0:y1, x0:x1] = part[y0 - top:y1 - top, x0 - left:x1 - left]
    day = daylight(full)[margin:-margin, margin:-margin]
    for i in range(2):
        for j in range(2):
            if (x * 2 + i, y * 2 + j) in near:
                save(day[j * 512:(j + 1) * 512, i * 512:(i + 1) * 512], NEAR, x * 2 + i, y * 2 + j, 68)
    small = cv2.resize(day, (512, 512), interpolation=cv2.INTER_AREA)
    save(small, TOP, x, y, 72)
    return x, y, small


def main():
    shutil.rmtree(OUT, ignore_errors=True)
    near, side = near_places(), 1 << TOP
    level = np.zeros((side * 512, side * 512, 3), 'uint8')
    with concurrent.futures.ProcessPoolExecutor() as pool:
        for x, y, small in pool.map(block, [(x, y, near) for x in range(side) for y in range(side)], chunksize=8):
            level[y * 512:(y + 1) * 512, x * 512:(x + 1) * 512] = small
    for z in range(TOP - 1, -1, -1):
        level = cv2.resize(level, (512 << z, 512 << z), interpolation=cv2.INTER_AREA)
        for x in range(1 << z):
            for y in range(1 << z):
                save(level[y * 512:(y + 1) * 512, x * 512:(x + 1) * 512], z, x, y, 76)
    (OUT / 'near.json').write_text(json.dumps(sorted(f'{x}/{y}' for x, y in near), separators=(',', ':')) + '\n')


if __name__ == '__main__':
    main()
