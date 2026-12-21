# Copyright 2026 XTE Industries LLC
# SPDX-License-Identifier: FSL-1.1-MIT
"""Resample USGS 3DEP and Census TIGER/Line into the game's local tangent plane.

USGS National Map 1 and 1/3 arc-second bare-earth DEMs, metres NAVD88.
https://www.usgs.gov/3d-elevation-program
US Census Bureau 2025 TIGER/Line area water (bays, oceans, and streams).
https://www.census.gov/geographies/mapping-files/time-series/geo/tiger-line-file.html
Both sources are US federal public data. Treat NAD83 as WGS84 at this grid
spacing. This model omits tidal variability, bathymetry, and elevated lakes.

The cache can be used entirely offline. If USGS republishes a tile, inspect
changes before refreshing its checksum in terrain.sha256 and rebuilding.

Python 3.12, pip install numpy==2.5.5 scipy==1.18.1 rasterio==1.5.2 pyshp==3.2.0
python -B scripts/island/region/terrain.py /path/to/download-cache
"""

import gzip
import hashlib
from pathlib import Path
import subprocess
import sys

import numpy as np
import rasterio
from rasterio.features import rasterize
from scipy import ndimage
import shapefile

from coordinates import inverse, project


def source(name, url):
    path = cache / name
    if not path.exists():
        tmp = path.with_suffix(".tmp")
        subprocess.run(["curl", "-fsSL", "--retry", "3", url, "-o", str(tmp)], check=True)
        tmp.replace(path)
    with path.open("rb") as f:
        digest = hashlib.file_digest(f, "sha256").hexdigest()
    if digest != expected[name]:
        raise ValueError(f"Elevation or water data changed in {name}")
    return path


def mosaic(north, west, degrees, size):
    # Each USGS tile includes between 2 and 6 overlapping pixels per edge.
    data = np.zeros((degrees * size, degrees * size), np.float32)
    res = "13" if size == 10800 else "1"
    for j in range(degrees):
        for i in range(degrees):
            tile = f"n{north-j}w{west-i}"
            if tile == "n37w124":  # Pacific
                continue
            path = source(
                "sf.tif" if res == "13" else tile + ".tif",
                "https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/"
                f"{res}/TIFF/current/{tile}/USGS_{res}_{tile}.tif",
            )
            with rasterio.open(path) as src:
                pad = (src.width - size) // 2
                window = rasterio.windows.Window(pad, pad, size, size)
                data[j*size:(j+1)*size, i*size:(i+1)*size] = src.read(1, window=window)
    return data


def water_polygons():
    for county in "001 013 041 053 055 067 075 077 081 085 087 095 097 113".split():
        path = source(
            county + ".zip",
            "https://www2.census.gov/geo/tiger/TIGER2025/AREAWATER/"
            f"tl_2025_06{county}_areawater.zip",
        )
        with shapefile.Reader(str(path)) as census:
            for row in census.iterShapeRecords():
                if row.record.MTFCC not in {"H2051", "H2053", "H3010"}:
                    continue
                shape = row.shape
                points = np.stack(project(*np.asarray(shape.points).T), axis=-1)
                rings = np.split(points, shape.parts[1:])
                yield {"type": "Polygon", "coordinates": [r.tolist() for r in rings]}


def grid(x0, z0, width, height, step, north, west, degrees, size):
    data = mosaic(north, west, degrees, size)
    # Convert pixel centers into source coordinates in strips to bound peak memory.
    elev = np.empty((height, width), np.float32)
    x = x0 + step * np.arange(width)[None, :]
    z = z0 + step * np.arange(height)[:, None]
    for start in range(0, height, 128):
        rows = slice(start, start+128)
        lon, lat = inverse(x, z[rows])
        u = (lon + west) * size - 0.5
        v = (north - lat) * size - 0.5
        elev[rows] = ndimage.map_coordinates(data, (v, u), order=1)
    del data
    if not (-500 < elev.min() and elev.max() < 2000):
        raise ValueError("Unexpected elevation range")
    transform = rasterio.Affine(step, 0, x0-step/2, 0, step, z0-step/2)
    mask = rasterize(water_polygons(), elev.shape, transform=transform, dtype="uint8")
    # County polygons stop offshore. Extend through the flat Pacific to the map edge.
    ocean = ndimage.binary_propagation(mask, mask=(elev == 0) | (elev < -500))
    wet = ocean & (elev < 4)
    # Synthetic water floor. Keep tidal marshes above water unless inside a mapped channel.
    return np.where(wet, -3, np.maximum(elev, 1.5))


def encode(elev, precision):
    # Second difference (left + above - upper left) predicts even tilted surfaces.
    a = np.rint(elev * precision).astype("<i2")
    a[:, 1:] -= a[:, :-1]
    a[1:] -= a[:-1]
    return a.tobytes()


if __name__ == "__main__":
    expected = {}
    for row in Path(__file__).with_suffix(".sha256").read_text().splitlines():
        checksum, name = row.split()
        expected[name] = checksum
    cache = Path(sys.argv[1])
    cache.mkdir(exist_ok=True, parents=True)
    region = grid(-80000, -104000, 3841, 4481, 50, 39, 124, 3, 3600)
    city = grid(-12000, -4000, 1801, 1601, 10, 38, 123, 1, 10800)
    packed = gzip.compress(encode(region, 2) + encode(city, 4), compresslevel=6, mtime=0)
    path = Path(__file__).resolve().parents[3] / "apps/web/public/world-data/terrain-v1.bin"
    path.write_bytes(packed)
    print(path, len(packed))
