# Copyright 2026 XTE Industries LLC
# SPDX-License-Identifier: FSL-1.1-MIT
"""Extract dedicated paths and signals using the extracts in neighborhoods.py.

    python3 scripts/island/region/mobility.py /path/to/extracts SanFrancisco

The gzip JSON outputs are © OpenStreetMap contributors under ODbL 1.0.
"""
import gzip
import json
import math
import sys
from pathlib import Path

import osmium
from neighborhoods import bounds


def extract(root, city):
    west, south, east, north = bounds[city]
    unit = 111320 * math.cos(math.radians((south+north)/2))
    source = osmium.FileProcessor(str(root / (city+'.osm.pbf'))).with_locations()
    source.with_filter(osmium.filter.TagFilter(
        ('highway', 'traffic_signals'), ('crossing', 'traffic_signals'),
        ('crossing:signals', 'yes'), ('highway', 'cycleway'), ('highway', 'path'),
        ('highway', 'footway'), ('leisure', 'track')))
    signals, paths = [], []
    for obj in source:
        t = obj.tags
        if obj.is_node():
            if not (t.get('highway') == 'traffic_signals' or t.get('crossing') == 'traffic_signals'
                    or t.get('crossing:signals') == 'yes'):
                continue
            x, y = obj.location.lon, obj.location.lat
            if west <= x <= east and south <= y <= north:
                signals.append([round(x*1e6), round(y*1e6)])
            continue
        if not obj.is_way() or not 2 <= len(obj.nodes) <= 2000:
            continue
        first = obj.nodes[0]
        if not first.location.valid() or not (west <= first.lon <= east and south <= first.lat <= north):
            continue
        if (t.get('access') in ('private', 'no', 'customers', 'permit', 'military')
                or any(t.get(k, 'no') != 'no' for k in ('bridge', 'tunnel', 'indoor', 'area', 'covered'))
                or t.get('level', '0') != '0' or t.get('layer', '0') != '0'):
            continue
        highway = t.get('highway')
        if t.get('leisure') == 'track' and t.get('sport') in ('running', 'athletics'):
            bike = False
        elif highway in ('cycleway', 'path', 'footway'):
            if t.get('footway') in ('sidewalk', 'crossing', 'traffic_island', 'access_aisle'):
                continue
            bike = highway == 'cycleway' or t.get('bicycle') == 'designated'
            if not bike and highway == 'footway' and not t.get('name') and not t.get('surface'):
                continue
        else:
            continue
        if t.get('bicycle' if bike else 'foot') in ('no', 'private', 'dismount'):
            continue
        if not all(p.location.valid() and west <= p.lon <= east and south <= p.lat <= north for p in obj.nodes):
            continue
        coords = [(p.lon, p.lat) for p in obj.nodes]
        length = sum(math.hypot((x-u)*unit, (y-v)*111320) for (x,y),(u,v) in zip(coords, coords[1:]))
        if length < (24 if bike else 62):
            continue
        direction = t.get('oneway:bicycle', t.get('oneway')) if bike else None
        if direction == '-1':
            coords.reverse()
        paths.append([int(bike), int(direction in ('yes', 'true', '1', '-1')),
                      [round(k*1e6) for point in coords for k in point]])
    packed = json.dumps([signals, paths], separators=(',', ':')).encode()
    output = Path('apps/web/public/world-data') / ('mobility-'+city+'.bin')
    output.write_bytes(gzip.compress(packed, compresslevel=7, mtime=0))
    print(city, len(signals), len(paths), sum(p[0] for p in paths), len(packed), output.stat().st_size, flush=True)


if __name__ == '__main__':
    for name in sys.argv[2:] or bounds:
        extract(Path(sys.argv[1]), name)
