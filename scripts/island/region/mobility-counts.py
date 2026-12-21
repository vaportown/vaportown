# Copyright 2026 XTE Industries LLC
# SPDX-License-Identifier: FSL-1.1-MIT
"""Build local profiles using the public Socrata APIs, or pass a cache directory.

    python3 scripts/island/region/mobility-counts.py

NYC DOT bicycle counts and sensors, NYPD collision reports, and injury
crashes in DataSF. Only sums by location and clock bins leave the APIs.
"""
import json
import sys
from collections import defaultdict
from pathlib import Path
from urllib.request import urlopen
from urllib.parse import urlencode

ny = 'data.cityofnewyork.us'


def data(key, host, view, **params):
    if len(sys.argv) > 1:
        records = json.loads((Path(sys.argv[1])/(key+'.json')).read_text())
    else:
        url = 'https://'+host+'/resource/'+view+'.json?'
        with urlopen(url+urlencode({'$'+k:v for k,v in params.items()}), timeout=120) as source:
            records = json.load(source)
    if not 0 < len(records) < params.get('limit',1000):
        raise ValueError(key)
    return records


def clusters(rows):
    # Suppress single reports and pairs. Retain only the centroid and the
    # number of reports in a 40 m cell, not the original report coordinates.
    cells = defaultdict(lambda: [0,0,0])
    for row in rows:
        if not row.get('latitude') or not row.get('longitude'):
            continue
        x,y,n = float(row['longitude']),float(row['latitude']),int(row['n'])
        if not ((-122.53 < x < -122.35 and 37.7 < y < 37.82)
                or (-74.03 < x < -73.93 and 40.67 < y < 40.8)):
            continue
        cell = cells[round(x*2100),round(y*2780)]
        cell[0] += x*n
        cell[1] += y*n
        cell[2] += n
    return sorted([round(x/n,5),round(y/n,5),n] for x,y,n in cells.values() if n >= 3)


def bikes():
    stations = {s['id']:(float(s['lon']),float(s['lat'])) for s in data('sensors',ny,'6up2-gnw8')
                if s.get('lon') and s.get('lat') and -74.03 <= float(s['lon']) <= -73.93
                and 40.67 <= float(s['lat']) <= 40.8}
    bins = defaultdict(lambda: [[0,0] for _ in range(48)])
    for row in data('nyRide',ny,'ct66-47at',
            select='sensor_id, date_extract_dow(timestamp) as dow,date_extract_hh(timestamp) as hour, direction,sum(counts) as bikes,count(*) as samples',
            where="travelmode='bike' AND timestamp >= '2026-09-01' AND timestamp < '2026-10-01' AND granularity='PT15M'",
            group='sensor_id,date_extract_dow(timestamp),date_extract_hh(timestamp),direction',limit=50000):
        site = row['sensor_id']
        if site not in stations:
            continue
        # Dataset timestamps use EST. The September sample is in daylight
        # saving time in New York, so advance the day at the last hour.
        hour = int(row['hour'])+1
        weekend = (int(row['dow'])+hour//24)%7 in (0,6)
        slot = bins[site][weekend*24+hour%24]
        slot[0] += int(row['bikes'])
        slot[1] += int(row['samples'])
    profiles = {}
    for site,counts in sorted(bins.items()):
        if sum(n for n,_ in counts) < 2500:
            continue
        profile = [round(n/(8 if i>=24 else 22)) if samples >= (8 if i>=24 else 22)*4 else -1
                   for i,(n,samples) in enumerate(counts)]
        # Some counters appear under both display and reporting IDs.
        if profile.count(-1)<24:
            profiles.setdefault(tuple(profile),stations[site])
    return [[round(x,6),round(y,6),*profile] for profile,(x,y) in profiles.items()]


sf = clusters(data('sfCrash','data.sf.gov','ubvf-ztfx',
        select='tb_longitude as longitude,tb_latitude as latitude,count(*) as n',
        where="accident_year='2025'",group='tb_longitude,tb_latitude',limit=50000))
nyc = clusters(data('nyCrash',ny,'h9gi-nx95',
        select='longitude,latitude,count(*) as n',
        where="crash_date >= '2025-01-01' AND crash_date < '2026-01-01' AND longitude BETWEEN -74.03 AND -73.93 AND latitude BETWEEN 40.67 AND 40.8",
        group='longitude,latitude',limit=50000))
out = {'SanFrancisco':sf,'NewYork':nyc,'bikes':bikes()}
print({k:len(v) for k,v in out.items()})
Path('apps/web/src/island/region/mobility-counts.json').write_text(json.dumps(out,separators=(',',':'))+'\n')
