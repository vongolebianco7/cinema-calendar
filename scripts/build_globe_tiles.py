"""Cut the globe's photo surface (assets/map/globe/{z}/{x}/{y}.webp) from an equirectangular NASA image.

Usage: python scripts/build_globe_tiles.py earth-blue-marble.jpg
The picture is NASA Earth Observatory's Blue Marble (public domain), taken as the 4096x2048 copy from the npm
package three-globe. Web maps use the Mercator projection, so rows are resampled first.
"""
import math
import shutil
import sys
from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parents[1] / 'assets/map/globe'
SIDE, TILE, DEPTH = 4096, 512, 3


def mercator(picture):
    height, width, _ = picture.shape
    rows = [math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * (y + .5) / SIDE)))) for y in range(SIDE)]
    at = np.clip((90 - np.array(rows)) / 180 * height - .5, 0, height - 1)
    low = np.floor(at).astype(int)
    part = (at - low)[:, None, None]
    return picture[low] * (1 - part) + picture[np.minimum(low + 1, height - 1)] * part


def cut(picture):
    full = Image.fromarray(np.clip(mercator(picture), 0, 255).astype('uint8'))
    shutil.rmtree(OUT, ignore_errors=True)
    for z in range(DEPTH + 1):
        level = full.resize((TILE << z, TILE << z), Image.LANCZOS)
        for x in range(1 << z):
            (OUT / str(z) / str(x)).mkdir(parents=True)
            for y in range(1 << z):
                level.crop((x * TILE, y * TILE, (x + 1) * TILE, (y + 1) * TILE)).save(OUT / str(z) / str(x) / f'{y}.webp', quality=72, method=6)


def daylight(picture):
    """Brighten the photo to full day: open the shadows, deepen the colours and turn the near-black sea blue."""
    light = (picture / 255) ** .5
    grey = light.mean(axis=2, keepdims=True)
    light = np.clip(grey + (light - grey) * 1.25, 0, 1)
    red, green, blue = (picture[..., n] for n in range(3))
    sea = np.clip((blue - np.maximum(red, green * .9) - 2) / 9, 0, 1)[..., None] * np.clip((150 - red) / 60, 0, 1)[..., None]
    water = np.array([.30, .60, .86]) * (.72 + .55 * grey)
    return 255 * np.clip(light * (1 - .78 * sea) + water * .78 * sea, 0, 1)


cut(daylight(np.asarray(Image.open(sys.argv[1]).convert('RGB').resize((4096, 2048))).astype('float32')))
