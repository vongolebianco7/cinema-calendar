"""Build the map's own surface: crisp seas (drawn) over a land texture (photographed).

Usage: python scripts/build_globe_tiles.py earth-blue-marble.jpg [ne_10m_admin_0_countries_jpn.geojson]
(the second file redraws the close-up coastline of world-fine.json from Natural Earth's 1:10m countries)
- assets/map/world-base.json, world-fine.json: `land` (Natural Earth, public domain) is turned into `ocean`, so the
  coastline is a drawn edge that stays sharp at every zoom. Files that already carry `ocean` are read as they are.
- assets/map/globe/{z}/{x}/{y}.webp: NASA Earth Observatory's Blue Marble (public domain, the 4096x2048 copy from the npm
  package three-globe), brightened, with the colours of the coast carried out to sea so no blurred shore shows.
Needs numpy, Pillow, shapely and opencv-python-headless.
"""
import json
import math
import shutil
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw
from shapely import set_precision
from shapely.geometry import box, mapping, shape
from shapely.ops import unary_union

MAPS = Path(__file__).resolve().parents[1] / 'assets/map'
OUT = MAPS / 'globe'
SIDE, TILE, DEPTH = 4096, 512, 3
WIDTH, HEIGHT = 4096, 2048
WORLD = box(-180, -90, 180, 90)


def polygons(geometry):
    return [g for g in getattr(geometry, 'geoms', [geometry]) if g.geom_type == 'Polygon' and not g.is_empty]


def seas(name):
    path = MAPS / f'{name}.json'
    data = json.loads(path.read_text())
    if 'land' in data:
        land = unary_union([shape(g).buffer(0) for g in data.pop('land')['geometries']])
        # Cut into blocks: one ring around every coast on Earth would be slow to draw.
        ocean = [part for x in range(-180, 180, 30) for y in range(-90, 90, 30)
                 for part in polygons(set_precision(WORLD.intersection(box(x, y, x + 30, y + 30)).difference(land), .0005 if name.endswith('fine') else .005))]
        data = {'source': data['source'], 'ocean': {'type': 'GeometryCollection', 'geometries': [mapping(p) for p in ocean]}, **{k: v for k, v in data.items() if k != 'source'}}
        path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')))
    return [shape(g) for g in data['ocean']['geometries']]


def redraw(path):
    land = unary_union([shape(f['geometry']).buffer(0) for f in json.loads(Path(path).read_text())['features']]).simplify(.006)
    ocean = [part for x in range(-180, 180, 15) for y in range(-90, 90, 15)
             for part in polygons(set_precision(box(x, y, x + 15, y + 15).difference(land), .001))]
    fine = MAPS / 'world-fine.json'
    data = {**json.loads(fine.read_text()), 'ocean': {'type': 'GeometryCollection', 'geometries': [mapping(p) for p in ocean]}}
    fine.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')))


def ground(picture, ocean):
    """The land's own colours in soft daylight, spread over the sea from the nearest shore."""
    mask = Image.new('L', (WIDTH, HEIGHT), 255)
    pen = ImageDraw.Draw(mask)
    at = lambda ring: [((x + 180) / 360 * WIDTH, (90 - y) / 180 * HEIGHT) for x, y in ring.coords]
    for part in ocean:
        pen.polygon(at(part.exterior), fill=0)
        for hole in part.interiors:
            pen.polygon(at(hole), fill=255)
    land = cv2.erode(np.asarray(mask), np.ones((5, 5), 'uint8'))
    light = (picture / 255) ** .5
    grey = light.mean(axis=2, keepdims=True)
    light = np.clip(grey + (light - grey) * 1.2, 0, 1)
    light = light * .72 + np.array([.985, .97, .93]) * .28
    _, label = cv2.distanceTransformWithLabels(255 - land, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    ys, xs = np.nonzero(land)
    colour = np.zeros((label.max() + 1, 3), 'float32')
    colour[label[ys, xs]] = light[ys, xs]
    spread = np.where(land[..., None] > 0, light, colour[label]).astype('float32')
    soft = cv2.GaussianBlur(spread, (0, 0), 3)
    return 255 * np.where(land[..., None] > 0, spread, soft)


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
                level.crop((x * TILE, y * TILE, (x + 1) * TILE, (y + 1) * TILE)).save(OUT / str(z) / str(x) / f'{y}.webp', quality=80, method=6)


if __name__ == '__main__':
    seas('world-base')
    if len(sys.argv) > 2:
        redraw(sys.argv[2])
    photo = Image.open(sys.argv[1]).convert('RGB').resize((WIDTH, HEIGHT))
    cut(ground(np.asarray(photo).astype('float32'), seas('world-fine')))
