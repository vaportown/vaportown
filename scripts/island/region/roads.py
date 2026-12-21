# Copyright 2026 XTE Industries LLC
# SPDX-License-Identifier: FSL-1.1-MIT
"""Build the Bay road index with Python 3, using a local cache of the public files.

    python3 scripts/island/region/roads.py /tmp/bay-tiger

Source: U.S. Census Bureau, 2025 TIGER/Line All Roads, nine county extracts.
https://www.census.gov/cgi-bin/geo/shapefiles/index.php?layergroup=Roads&year=2025
https://www2.census.gov/geo/pdfs/reference/mtfccs2025.pdf
"""

import gzip
import hashlib
import io
import math
from pathlib import Path
import struct
import sys
import urllib.request
import zipfile

from coordinates import inverse, project

ROOT = Path(__file__).resolve().parents[3]
OUTPUT = ROOT / "apps/web/public/world-data/roads-v1.bin"
SOURCE = "https://www2.census.gov/geo/tiger/TIGER2025/ROADS/"
# County FIPS and SHA-256 of each archive. Validate before parsing.
COUNTIES = {
    "06001": "5888fcf6b0e69220faf664fe0baa9f8123ff4b5e19ada1df77520de6eddd8a02",
    "06013": "1a53901831f93acbfa7f45f843d404b3b17cfcd9ab84c2aad474ca84f3b9da4a",
    "06041": "0b1d6175740c8ddef8a7fc83c9fd2f63865bb049d311f17cf25daae84723c014",
    "06055": "64481fa1eabffe34911316c788d5e7346c3e69cd7fed478676bf7406be2dc7e0",
    "06075": "216d1d7e37755b003389f7da6998143a4f4145db0cede470b7f40a0db3f6d1f0",
    "06081": "e370e0d954a8eef56ad5c573246b2775ca43e0a52c083d4ce54eb9864be8fdca",
    "06085": "17ee3fdd789e5f591669d513039b2340576c0d7041af4960b3aea80df88bb598",
    "06095": "820b9a6b628eb1ab9a9da9ae09d2d3d3f3ac67a70bc2447dff77f3bd3af24a4d",
    "06097": "76a79b2c88eb429a1076f164dd99108db01180e7fc214d7620b283dfd3d1215e",
}
# Metres in the region tangent plane, quantized to a quarter metre.
Q = 4
WEST, NORTH = -80000 * Q, -104000 * Q
EAST, SOUTH = 112000 * Q, 120000 * Q
CELL = 512 * Q
COLS = math.ceil((EAST - WEST) / CELL)
ROWS = math.ceil((SOUTH - NORTH) / CELL)
MOTORWAY, ARTERIAL, STREET, RAMP, PATH, SERVICE = range(6)
MTFCC = {
    "S1100": MOTORWAY, "S1200": ARTERIAL, "S1400": STREET, "S1630": RAMP,
    "S1710": PATH, "S1720": PATH, "S1820": PATH,
    "S1500": SERVICE, "S1640": SERVICE, "S1730": SERVICE, "S1740": SERVICE,
    "S1750": SERVICE, "S1780": SERVICE,
}


def paths(cache, county):
    """Read matched DBF (FULLNAME, RTTYP, MTFCC) and SHP PolyLine records."""
    base = f"tl_2025_{county}_roads"
    archive = cache / (base + ".zip")
    if archive.exists():
        raw = archive.read_bytes()
    else:
        with urllib.request.urlopen(SOURCE + archive.name, timeout=60) as response:
            raw = response.read()
    if hashlib.sha256(raw).hexdigest() != COUNTIES[county]:
        raise ValueError(f"Unexpected TIGER/Line archive for county {county}")
    if not archive.exists():
        archive.write_bytes(raw)
    with zipfile.ZipFile(io.BytesIO(raw)) as source:
        dbf = source.read(base + ".dbf")
        shp = source.read(base + ".shp")
    count, header, step = struct.unpack_from("<IHH", dbf, 4)
    assert (header, step) == (161, 129)
    cursor = 100
    for n in range(count):
        row = header + n * step
        name = dbf[row + 23:row + 123].decode().strip().replace("I- ", "I-")
        route = dbf[row + 123:row + 124].decode()
        kind = MTFCC[dbf[row + 124:row + 129].decode()]
        if name.endswith(" Brg"):
            name = name[:-4] + " Bridge"
        if name == "Sf Oakland Bay Bridge":
            name = "Bay Bridge"
        _, words = struct.unpack_from(">II", shp, cursor)
        start = cursor + 8
        cursor = start + words * 2
        parts, points = struct.unpack_from("<II", shp, start + 36)
        indexes = struct.unpack_from(f"<{parts}I", shp, start + 44) + (points,)
        offset = start + 44 + 4 * parts
        for a, b in zip(indexes, indexes[1:]):
            line = []
            for lon, lat in struct.iter_unpack("<dd", shp[offset + a * 16:offset + b * 16]):
                x, z = project(lon, lat)
                p = round(x * Q), round(z * Q)
                if not line or p != line[-1]:
                    line.append(p)
            if len(line) > 1:
                # One geometry may carry several route numbers and a street name.
                # Keep bridge names, then numbered freeways and local street names.
                priority = (not name.endswith(" Bridge"), kind, not name,
                            route != ("I" if kind == MOTORWAY else "M"))
                yield priority, name, kind, line


def unique_paths(records):
    # Resolve aliases at the edge level. They often cover only part of a street.
    edges = set()
    for _, name, kind, line in sorted(records, key=lambda rec: rec[0]):
        first = 0
        for i, (a, b) in enumerate(zip(line, line[1:])):
            key = (a, b) if a < b else (b, a)
            if key in edges:
                if i > first:
                    yield name, kind, line[first:i + 1]
                first = i + 1
            else:
                edges.add(key)
        if len(line) - first > 1:
            yield name, kind, line[first:]


def simplify(line, start, end):
    """Douglas-Peucker, with a one metre tolerance between junctions."""
    a, b = line[start], line[end]
    if end - start > 1:
        dx, dz = b[0] - a[0], b[1] - a[1]
        length2 = dx * dx + dz * dz
        error = Q * Q
        split = None
        for i in range(start + 1, end):
            u, v = line[i][0] - a[0], line[i][1] - a[1]
            t = min(1, max(0, (u * dx + v * dz) / length2)) if length2 else 0
            d2 = (u - t * dx)**2 + (v - t * dz)**2
            if d2 > error:
                error, split = d2, i
        if split is not None:
            yield from simplify(line, start, split)
            yield from simplify(line, split, end)
            return
    if a != b:
        yield a, b


def segments(cache, county):
    records = list(unique_paths(paths(cache, county)))
    # Preserve every shared node, including through roads meeting at a T.
    seen, junctions = set(), set()
    for _, _, line in records:
        for p in line:
            if p in seen:
                junctions.add(p)
            seen.add(p)
    del seen
    for name, kind, line in records:
        start = 0
        for i in range(1, len(line)):
            if i == len(line) - 1 or line[i] in junctions:
                for a, b in simplify(line, start, i):
                    yield a, b, name, kind
                start = i


def clip(a, b):
    """Clip the few cross-boundary segments to the playable rectangle."""
    low, high = 0, 1
    for start, end, minimum, maximum in (
        (a[0], b[0], WEST, EAST), (a[1], b[1], NORTH, SOUTH)
    ):
        if max(start, end) < minimum or min(start, end) > maximum:
            return None
        if start != end:
            t1, t2 = (minimum - start) / (end - start), (maximum - start) / (end - start)
            low, high = max(low, min(t1, t2)), min(high, max(t1, t2))
    if low >= high:
        return None
    return [
        (round(a[0] + (b[0] - a[0]) * t), round(a[1] + (b[1] - a[1]) * t))
        for t in (low, high)
    ]


def classify(name, kind, x, z):
    # TIGER labels several crossings only as a numbered highway or splits the
    # name at a county boundary. Limit deck overrides to the highway itself.
    if kind == MOTORWAY:
        lon, lat = inverse(x / Q, z / Q)
        if -122.482 < lon < -122.475 and 37.808 < lat < 37.828:
            name = "Golden Gate Bridge"
        elif -122.49 < lon < -122.385 and 37.928 < lat < 37.95:
            name = "Richmond-San Rafael Bridge"
        elif -122.23 < lon < -122.22 and 38.055 < lat < 38.066:
            name = "Carquinez Bridge"
        elif -122.13 < lon < -122.11 and 38.031 < lat < 38.048:
            name = "Benicia-Martinez Bridge"
    if kind == STREET and (name.endswith((" Blvd", " Expy")) or name in {
        "Market St", "The Embarcadero", "Van Ness Ave", "El Camino Real",
    }):
        kind = ARTERIAL
    # Width is a rendering estimate per centreline, including each side of
    # divided highways. The stacked decks use one footprint.
    width = (13, 12, 8, 6, 3, 5)[kind]
    if name == "Bay Bridge" and x / Q < 3000:
        width = 24
    elif name == "Richmond-San Rafael Bridge":
        width = 18
    elif name == "Golden Gate Bridge":
        width = 11
    elif kind == STREET and not name:
        width = 5
    return name, kind | (int(name.endswith(" Bridge")) << 3) | (width << 4)


def build(cache, output):
    cache.mkdir(parents=True, exist_ok=True)
    names = {"": 0}
    cells = {}
    for county in COUNTIES:
        print(f"Building {county}", flush=True)
        for a, b, name, kind in segments(cache, county):
            if not (WEST <= a[0] <= EAST and NORTH <= a[1] <= SOUTH and
                    WEST <= b[0] <= EAST and NORTH <= b[1] <= SOUTH):
                clipped = clip(a, b)
                if not clipped:
                    continue
                a, b = clipped
            # Midpoint indexing gives each segment exactly one owner. Bound
            # its reach to 128 m in each axis for local range queries.
            dx, dz = b[0] - a[0], b[1] - a[1]
            parts = math.ceil(max(abs(dx), abs(dz)) / (256 * Q))
            last = a
            for i in range(1, parts + 1):
                end = b if i == parts else (a[0] + round(dx*i/parts), a[1] + round(dz*i/parts))
                x, z = (last[0] + end[0]) // 2, (last[1] + end[1]) // 2
                col = min(COLS - 1, (x - WEST) // CELL)
                row = min(ROWS - 1, (z - NORTH) // CELL)
                ox, oz = WEST + CELL * col, NORTH + CELL * row
                label, flags = classify(name, kind, x, z)
                label_id = names.setdefault(label, len(names))
                p, q = (last, end) if last < end else (end, last)
                key = struct.pack("<hhhh", p[0] - ox, p[1] - oz, q[0] - ox, q[1] - oz)
                cells.setdefault(row * COLS + col, {})[key] = flags | (label_id << 9)
                last = end
    offsets, edges = bytearray(), bytearray()
    for i in range(COLS * ROWS):
        for key, flags in cells.get(i, {}).items():
            edges += key + struct.pack("<I", flags)
        offsets += struct.pack("<I", len(edges) // 12)
    header = struct.pack("<4sI", b"VRD1", len(edges) // 12)
    raw = header + offsets + edges + "\0".join(names).encode()
    packed = gzip.compress(bytes(raw), compresslevel=6, mtime=0)
    print(len(names), "names,", len(edges) // 12, "segments,", len(packed), "compressed bytes")
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_bytes(packed)


if __name__ == "__main__":
    build(Path(sys.argv[1]), OUTPUT)
