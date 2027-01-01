#!/usr/bin/env python3
"""Give the far pictures of the globe (levels 0 to 6) the colours of the near ones (level 7).

The near pictures come from another source, so the same field was a little darker in them, and every finer picture
showed as a square when it arrived. The difference is measured where both exist, smoothed, faded out around those
places, and added to the far pictures: they are 23 MB, the near ones 470 MB. Run once on a fresh set of pictures.
"""
import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

ROOT = Path(__file__).resolve().parents[1] / "assets/map/globe"
CELLS = 32  # per side of a level 7 picture
SIDE = 128 * CELLS
FIELD = Path("/tmp/globe-colour-difference.npy")


def picture(z, x, y):
    return np.asarray(Image.open(ROOT / f"{z}/{x}/{y}.webp").convert("RGB"), np.float32)


def blocks(a, n):
    k = a.shape[0] // n
    return a.reshape(n, k, n, k, 3).mean((1, 3))


def measure(name):
    _, x, y = map(int, name.split("/"))
    near = blocks(picture(7, x, y), CELLS)
    far, size = picture(5, x // 4, y // 4), 512 // 4
    far = far[(y % 4) * size:(y % 4 + 1) * size, (x % 4) * size:(x % 4 + 1) * size]
    return x, y, near - blocks(far, CELLS)


def correct(path):
    z, x, y = int(path.parts[-3]), int(path.parts[-2]), int(path.stem)
    field = np.load(FIELD, mmap_mode="r")
    a = np.asarray(Image.open(path).convert("RGB"), np.float32)
    span = SIDE / 2 ** z
    at = (np.arange(a.shape[0]) + 0.5) / a.shape[0] * span - 0.5
    if span > a.shape[0]:  # the picture is coarser than the field: average
        k = int(span // a.shape[0])
        add = np.asarray(field[int(y * span):int((y + 1) * span), int(x * span):int((x + 1) * span)]).reshape(a.shape[0], k, a.shape[0], k, 3).mean((1, 3))
    else:
        rows, cols = y * span + at, x * span + at
        r0, c0 = max(0, int(rows[0]) - 2), max(0, int(cols[0]) - 2)
        part = np.asarray(field[r0:int(rows[-1]) + 4, c0:int(cols[-1]) + 4])
        grid = np.meshgrid(rows - r0, cols - c0, indexing="ij")
        add = np.stack([map_coordinates(part[..., i], grid, order=1, mode="nearest") for i in range(3)], -1)
    if np.abs(add).max() < 0.5:
        return 0
    Image.fromarray(np.clip(a + add + 0.5, 0, 255).astype(np.uint8)).save(path, "WEBP", quality=int(sys.argv[1]) if len(sys.argv) > 1 else 84, method=6)
    return 1


def main():
    names = [n for n in json.loads((ROOT / "fine.json").read_text()) if n[0] == "7"]
    diff, mask = np.zeros((SIDE, SIDE, 3), np.float32), np.zeros((SIDE, SIDE), np.float32)
    with ProcessPoolExecutor() as pool:
        for x, y, d in pool.map(measure, names, chunksize=16):
            diff[y * CELLS:(y + 1) * CELLS, x * CELLS:(x + 1) * CELLS] = d
            mask[y * CELLS:(y + 1) * CELLS, x * CELLS:(x + 1) * CELLS] = 1
        inside, around = gaussian_filter(mask, 1.2), gaussian_filter(mask, 6)
        out = np.empty_like(diff)
        for i in range(3):
            sharp = gaussian_filter(diff[..., i], 1.2) / np.maximum(inside, 1e-3)
            wide = gaussian_filter(diff[..., i], 6) / np.maximum(around, 1e-3)
            # Inside: the measured difference. Outside: what its surroundings show, fading to nothing.
            out[..., i] = np.where(mask > 0, sharp, wide * np.clip(around * 2, 0, 1))
        np.save(FIELD, out)
        files = [p for z in range(7) for p in (ROOT / str(z)).glob("*/*.webp")]
        print("changed", sum(pool.map(correct, files, chunksize=8)), "of", len(files))


if __name__ == "__main__":
    main()
