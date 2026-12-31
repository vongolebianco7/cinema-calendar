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
    deep, mid, shelf = (np.array(c, 'float32') / 255 for c in ((22, 74, 136), (42, 110, 174), (98, 174, 213)))
    water = np.where(d < .55, deep + (mid - deep) * (d / .55), mid + (shelf - mid) * ((d - .55) / .45))
    return (np.clip(land * (1 - sea) + water * sea, 0, 1) * 255).astype('uint8')


def save(picture, z, x, y, quality):
    path = OUT / str(z) / str(x) / f'{y}.webp'
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(picture).save(path, quality=quality, method=5)


def near_places():
    """Level 6 tiles that hold a place, or touch the edge of one that does."""
    found, size = set(), 1 << NEAR
    for _, _, lat, lng, level, *_ in json.loads((ROOT / 'data/movie-map.json').read_text(encoding='utf-8'))['places']:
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


def calm_poles():
    """The pictures end at 85 degrees, and the map draws the outermost row on to the pole, as rays. Towards that row the colours
    are therefore blended along the parallel until it has a single one. In the north that is the white of the sea ice, which
    covers the pole all year and which the pictures leave out. Works on the finished tiles, each level by itself."""
    # The edge of the ice: soft noise on a plane seen from above the pole, 40 dots a degree.
    ragged = np.zeros((640, 640), 'float32')
    for sigma, part in ((44, .6), (16, .3), (5, .1)):
        noise = cv2.GaussianBlur(np.random.default_rng(sigma).standard_normal((640, 640)).astype('float32'), (0, 0), sigma)
        ragged += part * noise / noise.std()
    height = lambda lat: .5 - math.asinh(math.tan(math.radians(lat))) / math.pi / 2
    for z in range(TOP + 1):
        side = 512 << z
        for north, lat in ((True, 79), (False, 79)):
            depth = math.ceil(height(lat) * side)
            count = min(1 << z, math.ceil(depth / 512))
            rows = range(count) if north else range((1 << z) - count, 1 << z)
            read = lambda x, y: np.asarray(Image.open(OUT / str(z) / str(x) / f'{y}.webp').convert('RGB'))
            band = np.concatenate([np.concatenate([read(x, y) for x in range(1 << z)], 1) for y in rows]).astype('float32')
            if not north:
                band = band[::-1]
            depth = min(depth, len(band))
            wave = np.arange(side // 2 + 1, dtype='float32')[None, :]
            reach = (0 if north else 3.2) * (1 - np.arange(depth, dtype='float32') / depth)[:, None] ** 2
            damp = np.exp(-(wave * reach) ** 2 / 2)
            for c in range(3):
                band[:depth, :, c] = np.fft.irfft(np.fft.rfft(band[:depth, :, c], axis=1) * damp, n=side, axis=1)
            if north:
                y = 1 - 2 * (np.arange(depth, dtype='float32') + .5) / side
                away = 90 - np.degrees(np.arctan(np.sinh(math.pi * y)))[:, None]
                turn = (np.arange(side, dtype='float32')[None, :] + .5) / side * 2 * math.pi
                edge = cv2.remap(ragged, (320 + 24 * away * np.cos(turn)).astype('float32'), (320 + 24 * away * np.sin(turn)).astype('float32'), cv2.INTER_LINEAR)
                ice = np.clip((7.4 + np.clip(edge, -1.8, 1.8) * .9 - away) / .9, 0, 1)
                ice = (ice * ice * (3 - 2 * ice))[..., None]
                band[:depth] = band[:depth] * (1 - ice) + np.float32([238, 244, 248]) * ice
            else:
                band = band[::-1]
            picture = np.clip(band + .5, 0, 255).astype('uint8')
            for k, y in enumerate(rows):
                for x in range(1 << z):
                    save(picture[k * 512:(k + 1) * 512, x * 512:(x + 1) * 512], z, x, y, 78)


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
    calm_poles()
    (OUT / 'near.json').write_text(json.dumps(sorted(f'{x}/{y}' for x, y in near), separators=(',', ':')) + '\n')


if __name__ == '__main__':
    main()
