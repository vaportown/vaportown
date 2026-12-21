# Copyright 2026 XTE Industries LLC
# SPDX-License-Identifier: FSL-1.1-MIT
"""Rebuild the global fallback elevation and land mask from the pinned sources.

NOAA ETOPO 2022 surface, 60 arc seconds, EGM2008 metres, and Natural Earth
1:10m land and lakes. See apps/web/public/world-data/relief-credits.txt.

Python 3.12, pip install numpy==2.5.5 rasterio==1.5.2 pyshp==3.2.0
python scripts/island/region/relief.py /path/to/download-cache
"""

import gzip
import hashlib
from pathlib import Path
import struct
import subprocess
import sys

import numpy as np
import rasterio
from rasterio.features import rasterize
import shapefile

noaa = "https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO2022/data/60s/60s_surface_elev_gtif/"
natural = "https://naturalearth.s3.amazonaws.com/10m_physical/"


def source(name, url, digest):
    path = cache / name
    if not path.exists():
        tmp = path.with_suffix(".tmp")
        subprocess.run(["curl", "-fsSL", "--retry", "3", url, "-o", str(tmp)], check=True)
        tmp.replace(path)
    with path.open("rb") as f:
        if hashlib.file_digest(f, "sha256").hexdigest() != digest:
            raise ValueError(f"Source changed in {name}")
    return path


def elevations():
    path = source("earth.tif", noaa + "ETOPO_2022_v1_60s_N90W180_surface.tif",
                  "9d27d4b8ea8e76977e2988bca667d7c8fa68b927355feffcddd6b4875a7fd08e")
    with rasterio.open(path) as src:
        assert (src.width, src.height) == (21600, 10800)
        assert tuple(src.bounds) == (-180, -90, 180, 90)
        result = np.zeros((2160, 4320), dtype=np.uint8)
        for y in range(0, 2160, 60):
            block = src.read(1, window=rasterio.windows.Window(0, y * 5, 21600, 300))
            if not (-12000 < block.min() and block.max() < 9500):
                raise ValueError("Unexpected ETOPO elevation")
            # Exclude bathymetry before averaging 5x5 cells. Reserve more
            # precision near sea level than at mountain summits.
            height = np.maximum(block, 0).reshape(60, 5, 4320, 5).mean(axis=(1, 3))
            result[y:y+60] = np.rint(2.6 * np.sqrt(height))
        result[-1] = np.rint(result[-1].mean())
        result[:, 1:] -= result[:, :-1]
        return result.tobytes()


def mask():
    land = source("land.zip", natural + "ne_10m_land.zip",
                  "e547d749445eaa0964aba76738090ec88f5e63c4585122170f98c67a7ea922dc")
    lakes = source("lakes.zip", natural + "ne_10m_lakes.zip",
                   "0803a06f9c3cb4671d89b68c48b142aad9366ba40f665245e12a913fbc61722a")

    def shapes():
        for path, value in ((land, 1), (lakes, 0)):
            with shapefile.Reader(str(path)) as source_file:
                for shape in source_file.iterShapes():
                    yield shape.__geo_interface__, value

    transform = rasterio.Affine(1/60, 0, -180, 0, -1/60, 90)
    pixels = rasterize(shapes(), (10800, 21600), transform=transform, dtype="uint8")
    # Store 60x60 bits only where a degree square contains both land and water.
    blocks = pixels.reshape(180, 60, 360, 60).transpose(0, 2, 1, 3)
    index = blocks.min(axis=(2, 3)).astype("<u2")
    mixed = index != blocks.max(axis=(2, 3))
    count = mixed.sum()
    assert count < 16384
    index[mixed] = np.arange(2, count + 2)
    bits = np.packbits(blocks[mixed].reshape(count, 3600), axis=1, bitorder="little")
    return struct.pack("<I", count) + index.tobytes() + bits.tobytes()


if __name__ == "__main__":
    cache = Path(sys.argv[1])
    cache.mkdir(exist_ok=True, parents=True)
    packed = gzip.compress(b"VTR1" + mask() + elevations(), compresslevel=6, mtime=0)
    output = Path(__file__).resolve().parents[3] / "apps/web/public/world-data/relief-v1.bin"
    output.write_bytes(packed)
    print(output, len(packed))
