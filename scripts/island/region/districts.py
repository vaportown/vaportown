# Copyright 2026 XTE Industries LLC
# SPDX-License-Identifier: FSL-1.1-MIT
"""python3 scripts/island/region/districts.py sf-neighborhoods.geojson
DataSF Analysis Neighborhoods, j2bu-swwd, exported as GeoJSON.
https://data.sfgov.org/resource/j2bu-swwd.geojson
"""
import json
import sys
from pathlib import Path
from coordinates import project

def simplify(points):
    # Ramer-Douglas-Peucker, two metres for local style selection.
    if len(points) < 3:
        return points
    x,z = points[0]
    u,v = points[-1][0]-x,points[-1][1]-z
    def distance(p):
        a,b = p[0]-x,p[1]-z
        t = max(0,min(1,(a*u+b*v)/max(1,u*u+v*v)))
        return (a-t*u)**2+(b-t*v)**2
    error,i = max((distance(p),i) for i,p in enumerate(points))
    if error <= 4:
        return [points[0], points[-1]]
    return simplify(points[:i+1])[:-1]+simplify(points[i:])

def outline(ring):
    points = [tuple(map(round,project(x,z))) for x,z,*_ in ring]
    reduced = simplify(points)[:-1]
    return [value for p in reduced for value in p] if len(reduced)>=3 else []

with open(sys.argv[1]) as src:
    rows = json.load(src)["features"]
result = {}
for f in rows:
    polys = f["geometry"]["coordinates"]
    if f["geometry"]["type"] == "Polygon":
        polys = [polys]
    result[f["properties"]["nhood"]] = [p for poly in polys for ring in poly if (p:=outline(ring))]
assert len(result) == 41
Path("apps/web/src/island/region/boundaries.json").write_text(json.dumps(result, sort_keys=True, separators=(',',':'))+'\n')
