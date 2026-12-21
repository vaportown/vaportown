// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// NYC DOT Bi-Annual Pedestrian Counts, September 2026. Rebuild with
//   node scripts/island/region/counts.mjs [download.json]
// https://data.cityofnewyork.us/Transportation/Bi-Annual-Pedestrian-Counts/cqsj-cfgu
// https://www.nyc.gov/html/dot/downloads/pdf/bi-annual-ped-count-readme.pdf
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";

const fields=["sept26_am","sept26_pm","sept26_md"];
const url="https://data.cityofnewyork.us/resource/cqsj-cfgu.json?$select=loc,the_geom,"+fields.join(",");
const source=process.argv[2]?JSON.parse(readFileSync(process.argv[2],"utf8")):
  await (await fetch(url,{signal:AbortSignal.timeout(30000),redirect:"error"})).json();
assert.ok(Array.isArray(source) && source.length===114);
const rows=source.sort((a,b)=>Number(a.loc)-Number(b.loc)).map((site,i)=>{
  assert.equal(site.loc,String(i+1));
  assert.equal(site.the_geom.type,"Point");
  const [lon,lat]=site.the_geom.coordinates;
  assert.ok(lon>=-74.26 && lon<=-73.7 && lat>=40.49 && lat<=40.92);
  // Per DOT a zero denotes an unobserved period. Preserve the location
  // so that its array index plus one is always the DOT location ID.
  return [+lon.toFixed(6),+lat.toFixed(6),...fields.map(key=>{
    const raw=site[key]??"0";
    assert.match(raw,/^\d{1,6}$/);
    return Number(raw);
  })];
});
assert.equal(new Set(rows.map(([lon,lat])=>[lon,lat].join(","))).size,rows.length);
for(let i=2;i<5;i++)assert.ok(rows.filter(row=>row[i]>0).length>=113);
writeFileSync(new URL("../../../apps/web/src/island/region/counts.json",import.meta.url),
  "[\n"+rows.map(row=>JSON.stringify(row)).join(",\n")+"\n]\n");
