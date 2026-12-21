# Copyright 2026 XTE Industries LLC
# SPDX-License-Identifier: FSL-1.1-MIT
"""Build the optional district files with Python 3 and osmium 4.4.

    python3 scripts/island/region/neighborhoods.py /path/to/extracts SanFrancisco

Inputs <City>.osm.pbf from https://download.bbbike.org/osm/bbbike/ for
SanFrancisco, NewYork, and Melbourne. For SanJuan and Shanghai use
https://download.geofabrik.de/north-america/us/puerto-rico-latest.osm.pbf
and https://download.geofabrik.de/asia/china/shanghai-latest.osm.pbf.
The gzip JSON outputs are © OpenStreetMap contributors under ODbL 1.0.
"""
import gzip
import json
import math
import re
import sys
from pathlib import Path

import osmium

bounds = {
    'SanFrancisco': (-122.53, 37.7, -122.35, 37.82),
    'NewYork': (-74.03, 40.67, -73.93, 40.8),
    'SanJuan': (-66.14, 18.39, -66.025, 18.49),
    'Shanghai': (121.42, 31.18, 121.56, 31.29),
    'Melbourne': (144.92, -37.85, 145.01, -37.77),
}
# Never infer the type of an entire building from one of its tenants.
types = {
    'residential': 1, 'apartments': 1, 'dormitory': 1,
    'office': 2, 'commercial': 2, 'industrial': 2, 'warehouse': 2, 'retail': 2,
    'hotel': 3, 'public': 4, 'school': 4, 'university': 4, 'civic': 4,
    'college': 4, 'museum': 4, 'government': 4,
}
hours = re.compile(r'[A-Za-z0-9:,; \-\/]{1,128}')
color = re.compile(r'(?:#[a-f0-9]{3}(?:[a-f0-9]{3})?|[a-z]{3,20})')
shapes = {'flat', 'gabled', 'hipped', 'pyramidal', 'skillion', 'dome'}
metadata = ('building:use', 'opening_hours', 'leisure', 'height', 'building:levels',
            'roof:shape', 'building:colour', 'roof:colour', 'building:color', 'roof:color')


def paint(tags, surface):
    for key in (surface+':colour', surface+':color'):
        value = tags.get(key, '').strip().lower()
        if color.fullmatch(value):
            return value
    return ''


def centimetres(raw):
    # https://wiki.openstreetmap.org/wiki/Key:height
    raw = raw.strip()
    metres = re.fullmatch(r'([0-9]{1,4}(?:\.[0-9]{1,8})?) ?m?', raw)
    feet = re.fullmatch(r"""([0-9]{1,4})'(?:([0-9]{1,2})")?""", raw)
    if metres:
        cm = round(float(metres[1])*100)
    elif feet and int(feet[2] or 0) < 12:
        cm = round((12*int(feet[1])+int(feet[2] or 0))*2.54)
    else:
        return 0
    return cm if 0 < cm <= 120000 else 0


def extract(root, city):
    source = osmium.FileProcessor(str(root / (city+'.osm.pbf'))).with_locations()
    source.with_filter(osmium.filter.KeyFilter(
        'leisure', 'dog', 'opening_hours', 'building'))
    write(city, *collect(source, city))


def collect(source, city):
    west, south, east, north = bounds[city]
    lon_metres = 111320 * math.cos(math.radians((south+north)/2))
    shops, parks, walls, parts = [], [], [], []
    for obj in source:
        if 'building' in obj.tags and not (
            obj.tags.get('building') in types or any(key in obj.tags for key in metadata)):
            continue
        if obj.is_node():
            x, y = obj.location.lon, obj.location.lat
            points = []
        elif obj.is_way() and obj.is_closed() and 4 <= len(obj.nodes) <= 1000:
            if not all(p.location.valid() for p in obj.nodes):
                continue
            points = [(p.lon, p.lat) for p in obj.nodes]
            xx, yy = zip(*points)
            x, y = (max(xx)+min(xx))/2, (max(yy)+min(yy))/2
        else:
            continue
        if not (west <= x <= east and south <= y <= north):
            continue
        t = obj.tags
        coord = [round(x*1000000), round(y*1000000)]
        if points and t.get('building') not in (None, '', 'no', 'roof', 'bridge'):
            occupancy = types.get(t.get('building:use') or t.get('building'), 0)
            paints = [paint(t, 'building'), paint(t, 'roof')]
            cm = centimetres(t.get('height', ''))
            levels = t.get('building:levels', '').strip()
            floors = int(levels) if re.fullmatch('[0-9]{1,3}', levels) and int(levels) <= 300 else 0
            roof = t.get('roof:shape', '')
            shape = roof if roof in shapes else ''
            if t.get('building:part'):
                # Some ways are also tagged as parts. Keep their finishes
                # and use but never transfer the height or shape to a parent.
                if occupancy or any(paints):
                    parts.append([*coord, occupancy, *paints])
            elif occupancy or any(paints) or cm or floors or shape:
                row = [*coord, occupancy, *paints]
                if cm or floors or shape:
                    # Compare both spans, in metres, before transferring
                    # geometry to a separately quantized tile footprint.
                    width = round((max(xx)-min(xx))*lon_metres)
                    depth = round((max(yy)-min(yy))*111320)
                    row.extend([cm, floors, shape, width, depth])
                walls.append(row)
        if t.get('access') in ('private', 'no'):
            continue
        name = t.get('name', '')[:90]
        schedule = t.get('opening_hours', '')
        if name and hours.fullmatch(schedule) and any(k in t for k in ('amenity', 'shop', 'tourism', 'leisure')):
            shops.append([*coord, name, schedule])
        leisure = t.get('leisure')
        if leisure not in ('dog_park', 'playground', 'park', 'pitch', 'fitness_station', 'track'):
            continue
        if not points:
            continue
        dog = t.get('dog')
        # Keep way boundaries so activity can be tested against the park
        # rather than its bounding rectangle. No approximate dog enclosures.
        ring = [n for u,v in points[:-1] for n in (round(u*1000000), round(v*1000000))]
        parks.append([leisure, name, dog if dog in ('no', 'leashed') else '', ring])
    return shops, parks, walls+parts


def write(city, shops, parks, walls):
    if city == 'SanFrancisco':
        # The fixed survey already has height throughout this district.
        # Omit height-only records, which cannot refine measured footprints.
        walls = [r for r in walls if any(r[2:5]) or any(r[6:8])]
    packed = json.dumps([shops, parks, walls], ensure_ascii=False, separators=(',', ':')).encode()
    if len(packed) >= 9000000 or max(len(shops), len(parks), len(walls)) >= 150000:
        raise ValueError(f'{city}: district exceeds reader limit ({len(walls)} buildings, {len(packed)} bytes)')
    output = Path('apps/web/public/world-data') / ('district-'+city+'.bin')
    output.write_bytes(gzip.compress(packed, compresslevel=7, mtime=0))
    print(city, len(shops), len(parks), len(walls), output.stat().st_size, flush=True)


if __name__ == '__main__':
    for name in sys.argv[2:] or bounds:
        extract(Path(sys.argv[1]), name)
