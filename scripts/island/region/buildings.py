# Copyright 2026 XTE Industries LLC
# SPDX-License-Identifier: FSL-1.1-MIT
"""Build San Francisco's survey layer from DataSF Building Footprints.

    uv run scripts/island/region/buildings.py /tmp/sf-footprints

City and County of San Francisco, Department of Technology
https://data.sf.gov/d/ynuv-fyni
Open Data Commons Public Domain Dedication and License
https://opendatacommons.org/licenses/pddl/1-0/

DataSF split the 2010 Pictometry masses along parcel lines. The median of
LiDAR height cells gives height above ground, unlike absolute roof elevation
(which would count the hills twice). Preserve common walls, separate parts,
and courtyard rings. This is a baseline for the simulation.
"""
# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "shapely==2.2.0"]
# ///

import argparse
import gzip
import hashlib
import json
from pathlib import Path
import struct
import subprocess

import numpy as np
import shapely as geo

from coordinates import project


OUTPUT = Path(__file__).resolve().parents[3] / "apps/web/public/world-data/buildings-v1.bin"
PAGE = 20_000
FEATURES = 177_023
SHA256 = "fa3947257c589dcec694d4aa53835ee21bd519adc6cf367f46befdb12dc063d5"
URL = ("https://data.sf.gov/resource/ynuv-fyni.json?"
       "$select=area_id,hgt_mediancm,hgt_maxcm,shape&$order=area_id"
       f"&$limit={PAGE}&$offset=")
# LiDAR measures overhead steel at Sutro Tower as several overlapping towers
# with solid walls 180-210 m tall. Keep its ground-level equipment buildings.
SUTRO_TRUSSES = {62170, 9087, 168289}


def source(cache, offset):
    path = cache / f"source.{offset}.json"
    if not path.exists():
        temp = path.with_suffix(".part")
        subprocess.run(["curl", "-fsSL", "--compressed", "--retry", "3",
                        "--max-time", "120", URL + str(offset), "-o", temp], check=True)
        temp.replace(path)
    return path.read_bytes()


def records(rows):
    ids, heights, vertices, rings, polygons = [], [], [], [], []
    for row in rows:
        area = int(row["area_id"])
        if area in SUTRO_TRUSSES:
            continue
        height = int(row["hgt_mediancm"])
        # Some small sheds have sparse or even negative ground returns.
        if height < 150:
            height = max(150, min(300, int(row["hgt_maxcm"])))
        for polygon in row["shape"]["coordinates"]:
            for ring in polygon:
                vertices.extend(ring)
                rings.append(len(ring))
            polygons.append(len(polygon))
            ids.append(area)
            heights.append(height)

    # Project once per page. Snap to an eighth of a metre and simplify after
    # snapping so shared wall endpoints stay on the same lattice.
    x, z = project(*np.asarray(vertices).T)
    boundaries = geo.linearrings(np.column_stack([x, z]),
                                 indices=np.repeat(np.arange(len(rings)), rings))
    shapes = geo.polygons(boundaries, indices=np.repeat(np.arange(len(ids)), polygons))
    shapes = geo.set_precision(shapes, 0.125)
    shapes = geo.simplify(shapes, 0.15, preserve_topology=True)
    parts, source_index = geo.get_parts(shapes, return_index=True)
    keep = ~geo.is_empty(parts)
    parts = geo.orient_polygons(parts[keep])
    source_index = source_index[keep]
    if not geo.is_valid(parts).all():
        raise ValueError("Invalid building polygon after snapping")
    _, points, (rings, polygons) = geo.to_ragged_array(parts)
    points = np.rint(points * 8).astype(np.int32)
    origins = np.floor(geo.bounds(parts)[:, :2]).astype(np.int32)
    part_count = {}
    for i, parent in enumerate(source_index):
        area = ids[parent]
        part = part_count.get(area, 0)
        part_count[area] = part + 1
        origin = origins[i]
        # Little endian. The integer metre origin keeps eighth-metre offsets
        # inside 16 bits. Each ring omits its duplicate closing point.
        first, end = polygons[i:i + 2]
        data = bytearray(struct.pack("<IHHhh", area + part * 200_000,
                                     heights[parent], end - first, *origin))
        for j in range(first, end):
            ring = points[rings[j]:rings[j + 1] - 1] - origin * 8
            if not 3 <= len(ring) <= 512 or np.max(ring) >= 8192 or np.min(ring) < 0:
                raise ValueError(f"Unexpected ring bounds at area {area}")
            data.extend(struct.pack("<H", len(ring)))
            data.extend(ring.astype("<u2").tobytes())
        yield data


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    cache = parser.parse_args().cache
    cache.mkdir(exist_ok=True, parents=True)
    dataset = bytearray(b"SFB1\0\0\0\0")
    count = 0
    digest = hashlib.sha256()
    for offset in range(0, FEATURES, PAGE):
        raw = source(cache, offset)
        digest.update(raw)
        for record in records(json.loads(raw)):
            dataset.extend(record)
            count += 1
    if digest.hexdigest() != SHA256:
        raise ValueError("The DataSF survey has changed")
    struct.pack_into("<I", dataset, 4, count)
    packed = gzip.compress(dataset, compresslevel=9, mtime=0)
    OUTPUT.parent.mkdir(exist_ok=True, parents=True)
    OUTPUT.write_bytes(packed)
    print(f"{count:,} polygons, {len(dataset):,} bytes, {len(packed):,} compressed")


if __name__ == "__main__":
    main()
