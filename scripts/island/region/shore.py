# Copyright 2026 XTE Industries LLC
# SPDX-License-Identifier: FSL-1.1-MIT
"""Derive Ocean Beach profiles in the Bay map's metre coordinates.

Download OceanBeach_shorelines_YYYY.zip for 2004 through 2021 from
https://doi.org/10.5066/P13CAWLM (Hoover et al., USGS, CC0).
Python 3.13 with numpy==2.5.5 pyproj==3.8.0 pyshp==3.2.0
python -B scripts/island/region/shore.py /path/to/archives
"""
import io
import json
import sys
import zipfile
from collections import defaultdict
from pathlib import Path

import numpy as np
import pyproj
import shapefile

from coordinates import project

# Stay between the northern headland and the southern highway revetment.
north, south, step = 2520, 7400, 20
to_degrees = pyproj.Transformer.from_crs(26910, 4326, always_xy=True)


def crossings(shape, date, contour, rows):
    x, z = project(*to_degrees.transform(*np.asarray(shape.points).T))
    bins = np.floor(z / step).astype(int)
    # Count a vertex shared by two segments only once. Never connect
    # separate polylines across a gap in the original survey.
    cuts = bins[1:] != bins[:-1]
    cuts[np.asarray(shape.parts[1:], dtype=int) - 1] = False
    for i in np.flatnonzero(cuts):
        lo, hi = sorted((bins[i], bins[i + 1]))
        for j in range(lo + 1, hi + 1):
            y = j * step
            if north <= y <= south:
                f = (y - z[i]) / (z[i + 1] - z[i])
                rows[y][date][contour].append(x[i] + f * (x[i + 1] - x[i]))


def survey(cache):
    rows = defaultdict(lambda: defaultdict(lambda: defaultdict(list)))
    for year in range(2004, 2022):
        with zipfile.ZipFile(cache / f"OceanBeach_shorelines_{year}.zip") as archive:
            for name in archive.namelist():
                if not name.endswith(".shp"):
                    continue
                date, contour, _ = name.split("/")
                if contour.upper() not in ("MSL", "MHW"):
                    continue
                if b"NAD_1983_UTM_Zone_10N" not in archive.read(name[:-4] + ".prj"):
                    raise ValueError(name)
                with shapefile.Reader(shp=io.BytesIO(archive.read(name))) as reader:
                    for shape in reader.iterShapes():
                        crossings(shape, date, contour.upper(), rows)

    # Pair before taking the median. A single level can shift by tens
    # of metres from season to season as the beach gains or loses sand.
    profiles = []
    for z in range(north, south + 1, step):
        pairs = [(r["MSL"][0], r["MHW"][0] - r["MSL"][0])
                 for r in rows[z].values()
                 if len(r["MSL"]) == len(r["MHW"]) == 1 and r["MSL"][0] < r["MHW"][0]]
        if len(pairs) < 150:
            raise ValueError(f"Incomplete section at {z} m")
        x, width = np.median(pairs, axis=0)
        profiles.append([round(float(x), 2), round(float(width), 2)])
    return {"north": north, "step": step, "profiles": profiles}


if __name__ == "__main__":
    out = Path(__file__).resolve().parents[3] / "apps/web/src/island/region/ocean-beach.json"
    out.write_text(json.dumps(survey(Path(sys.argv[1])), separators=(",", ":")) + "\n")
