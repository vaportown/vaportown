// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Refresh from a downloaded NOAA station inventory (see tides.ts).
import {readFileSync,writeFileSync} from "node:fs";
const rows=JSON.parse(readFileSync(process.argv[2],"utf8")).stations
  .filter(s=>s.type==="R" && /^\d{7}$/.test(s.id) && Math.abs(s.lat)<=90 && Math.abs(s.lng)<=180)
  .map(s=>[s.id,s.name.trim().slice(0,95),+s.lat.toFixed(5),+s.lng.toFixed(5)])
  .sort(([a],[b])=>a.localeCompare(b));
if(!rows.length || new Set(rows.map(r=>r[0])).size!==rows.length)throw Error("Missing or duplicate reference stations");
writeFileSync("apps/web/src/island/region/tide-stations.json","[\n"+rows.map(r=>JSON.stringify(r)).join(",\n")+"\n]\n");
