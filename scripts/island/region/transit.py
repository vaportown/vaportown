# Copyright 2026 XTE Industries LLC
# SPDX-License-Identifier: FSL-1.1-MIT
"""python3 scripts/island/region/transit.py <cache> [--download]

Use the October 2026 Caltrans Cal-ITP open schedule for the 511 SF feed.
The statewide CSVs are large. Stream only once and keep SF rows on disk.
DataSF's routes and stops retain higher precision than the schedule CSV.
"""
import base64
import csv
from collections import defaultdict
from datetime import date, timedelta
import gzip
import json
import math
from pathlib import Path
import re
import sys
from urllib.request import urlopen

from coordinates import project

cache = Path(sys.argv[1])
source = "https://data.ca.gov/@caltrans/cal-itp-gtfs-ingest-pipeline-dataset"
prefix = base64.b64encode(b"https://api.511.org/transit/datafeeds?operator_id=SF") + b","


def download():
    cache.mkdir(exist_ok=True, parents=True)
    with urlopen(source, timeout=60) as page:
        links = re.findall(r'href="(https://publish\.data\.ca\.gov/[^"\s?#]+/download/[^"/\s?#]+\.csv)"',
                           page.read().decode())
    for name in ["routes", "feed_info", "calendar", "calendar_dates", "trips", "stop_times"]:
        path = cache / (name + ".csv")
        url = next(u for u in links if u.endswith("/" + path.name))
        with urlopen(url, timeout=120) as f, path.with_suffix(".part").open("wb") as out:
            out.write(f.readline())
            for line in f:
                if line.startswith(prefix):
                    out.write(line)
        path.with_suffix(".part").replace(path)
    for key in ["9exe-acju", "i28k-bkz6"]:
        with urlopen(f"https://data.sf.gov/resource/{key}.json?$limit=10000", timeout=60) as f:
            (cache / (key + ".json")).write_bytes(f.read())


def rows(name):
    with (cache / (name + ".csv")).open(newline="") as f:
        yield from csv.DictReader(f)


def locations(key):
    return json.loads((cache / (key + ".json")).read_text())


def point(coords):
    x, z = project(*coords)
    return round(x*10), round(z*10)


def compile_schedule():
    info, = rows("feed_info")
    start = date.fromisoformat(info["feed_start_date"])
    end = date.fromisoformat(info["feed_end_date"])
    service = {}
    for r in rows("calendar"):
        day = date.fromisoformat(r["start_date"])
        while day <= date.fromisoformat(r["end_date"]):
            if r[("monday","tuesday","wednesday","thursday","friday","saturday","sunday")[day.weekday()]] == "1":
                service[day] = r["service_id"]
            day += timedelta(days=1)
    for r in rows("calendar_dates"):
        day = date.fromisoformat(r["date"])
        if r["exception_type"] == "1":
            service[day] = r["service_id"]
        elif service.get(day) == r["service_id"]:
            del service[day]
    ids = sorted(set(service.values()))
    days = [ids.index(service[start+timedelta(days=n)]) for n in range((end-start).days+1)]
    buses = {r["route_id"] for r in rows("routes") if r["route_type"] == "3"}
    routes, paths = {}, []
    for r in locations("9exe-acju"):
        label = r["route_name"]
        if label not in buses:
            continue
        points, previous, distance = [], None, 0
        for coords in r["shape"]["coordinates"][0]:
            p = point(coords)
            if previous == p:
                continue
            if previous:
                distance += math.dist(previous, p)
            points.extend((*p, round(distance)))
            previous = p
        routes[label, int(r["direction"] == "I")] = len(paths)
        paths.append([label, points])
    # In 511's SF feed the stop number includes an agency prefix.
    stops = {10000+int(s["stopid"]): point(s["shape"]["coordinates"]) for s in locations("i28k-bkz6")}
    trips = {}
    for r in rows("trips"):
        path = routes.get((r["route_id"], int(r["direction_id"])))
        if path is not None and r["service_id"] in ids:
            trips[r["trip_id"]] = (path, ids.index(r["service_id"]))
    times = defaultdict(list)
    for r in rows("stop_times"):
        if r["trip_id"] in trips:
            times[r["trip_id"]].append((int(r["stop_sequence"]), int(r["stop_id"]),
                                         int(r["arrival_sec"]), int(r["departure_sec"])))

    # Project each stop onto its route in order. Reject detours and short
    # turns that cannot be placed on the available full-length geometry.
    snapped = {}

    def snap(path, stop, minimum):
        key = path, stop, minimum
        if key in snapped:
            return snapped[key]
        x, z = stops[stop]
        line = paths[path][1]
        best, station = 450**2, None
        for i in range(3, len(line), 3):
            a, b, s, c, d, t = line[i-3:i+3]
            if t <= minimum:
                continue
            u, v = c-a, d-b
            k = max(0, min(1, ((x-a)*u+(z-b)*v)/(u*u+v*v)))
            dist = (x-a-k*u)**2 + (z-b-k*v)**2
            m = round(s+k*(t-s))
            if dist < best and m > minimum:
                best, station = dist, m
        snapped[key] = station
        return station

    patterns, departures = {}, [[] for _ in ids]
    for trip, (path, calendar) in sorted(trips.items()):
        calls = sorted(times[trip])
        if len(calls) < 3:
            continue
        zero = calls[0][2]
        stops_at, last, prev = [], -1, zero
        for i, (seq, stop, arrival, departure) in enumerate(calls):
            if stop not in stops or seq != i+1 or departure < arrival or arrival < prev:
                break
            m = snap(path, stop, last)
            if m is None or (i and (m-last) > (arrival-prev)*235):
                break
            stops_at.extend((m, arrival-zero, departure-zero))
            last, prev = m, departure
        else:
            key = (path, *stops_at)
            idx = patterns.setdefault(key, len(patterns))
            departures[calendar].append((zero, idx))
    labels = {paths[p[0]][0] for p in patterns}
    print(start, end, len(patterns), sorted(labels), [len(t) for t in departures])
    if len(labels) < 30 or min(map(len, departures)) < 2600:
        raise ValueError("Incomplete service")
    payload = dict(start=start.isoformat(), days=days, paths=paths, profiles=list(patterns),
                   departures=[[n for pair in sorted(items) for n in pair] for items in departures])
    encoded = json.dumps(payload, separators=(",", ":")).encode()
    print("Decoded bytes", len(encoded))
    if len(encoded) > 6000000:
        raise ValueError("Schedule too large")
    with gzip.GzipFile("apps/web/public/world-data/transit-sf-v1.bin", "wb", mtime=0) as f:
        f.write(encoded)


if __name__ == "__main__":
    if "--download" in sys.argv:
        download()
    compile_schedule()
