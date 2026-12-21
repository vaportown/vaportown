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
color = re.compile(r'(?:#[a-fA-F0-9]{3,6}|[a-z]{3,14})')


def extract(root, city):
    west, south, east, north = bounds[city]
    source = osmium.FileProcessor(str(root / (city+'.osm.pbf'))).with_locations()
    source.with_filter(osmium.filter.KeyFilter(
        'leisure', 'dog', 'opening_hours', 'building', 'building:colour', 'roof:colour'))
    shops, parks, walls = [], [], []
    for obj in source:
        if 'building' in obj.tags and not (
            obj.tags.get('building') in types or any(
                key in obj.tags for key in ('building:use', 'opening_hours', 'building:colour',
                                           'roof:colour', 'leisure'))):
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
        if t.get('building') and points:
            occupancy = types.get(t.get('building:use') or t.get('building'), 0)
            paints = [t.get(k, '').lower() for k in ('building:colour', 'roof:colour')]
            paints = [p if color.fullmatch(p) else '' for p in paints]
            if occupancy or any(paints):
                walls.append([*coord, occupancy, *paints])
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
    packed = json.dumps([shops, parks, walls], ensure_ascii=False, separators=(',', ':')).encode()
    output = Path('apps/web/public/world-data') / ('district-'+city+'.bin')
    output.write_bytes(gzip.compress(packed, compresslevel=7, mtime=0))
    print(city, len(shops), len(parks), len(walls), output.stat().st_size, flush=True)


if __name__ == '__main__':
    for name in sys.argv[2:] or bounds:
        extract(Path(sys.argv[1]), name)
