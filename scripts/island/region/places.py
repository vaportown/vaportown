# Copyright 2026 XTE Industries LLC
# SPDX-License-Identifier: FSL-1.1-MIT
"""Build the offline place index from https://download.geonames.org/export/dump/cities5000.zip.
GeoNames, CC BY 4.0. Pass the downloaded archive as the first argument.
"""
import gzip
import sys
import zipfile
from pathlib import Path

with zipfile.ZipFile(sys.argv[1]) as archive:
    records = archive.read("cities5000.txt").decode("utf-8").splitlines()

def place(fields):
    _, name, latin, _, lat, lon, _, _, country = fields[:9]
    return (int(fields[14]), "\t".join((name, latin if name != latin else "", country, lat, lon)))

rows = sorted((place(record.split("\t")) for record in records), reverse=True)
data = "\n".join(row for _, row in rows).encode()
target = Path("apps/web/public/world-data/places-v1.bin")
target.write_bytes(gzip.compress(data, compresslevel=9, mtime=0))
print(len(rows), "places,", target.stat().st_size, "bytes")
