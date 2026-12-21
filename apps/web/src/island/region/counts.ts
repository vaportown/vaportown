// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {inverse} from "./coordinates";
import locations from "./counts.json";
import type {Position} from "./places";

type Count=Position & {perMinute:number};

// NYC DOT, Bi-Annual Pedestrian Counts, September 2026. A screenline
// may count both sidewalks. A zero denotes a missing observation.
// https://data.cityofnewyork.us/Transportation/Bi-Annual-Pedestrian-Counts/cqsj-cfgu
// https://www.nyc.gov/html/dot/downloads/pdf/bi-annual-ped-count-readme.pdf
// Regenerate counts.json with scripts/island/region/counts.mjs.
const nyc=locations as [number,number,number,number,number][];
function rates(field:2|3|4,minutes:number){
  const result:Count[]=[];
  for(const row of nyc)if(row[field]>0)
    result.push({lon:row[0],lat:row[1],perMinute:row[field]/minutes});
  return result;
}
const morning=rates(2,120),evening=rates(3,180),saturday=rates(4,120);

// SF uses simulated rates. Coordinates are the centroids of shared
// TIGER/Line nodes from roads-v1.bin. The five activity bands approximate
// relative weekday crossing intensity at the 14 junctions monitored in
// the San Francisco County Transportation Authority's 2025 CMP (A3-1).
// https://www.sfcta.org/reports/congestion-management-program-2025
const quiet=1.5,light=4,steady=8,busy=15,crowded=28;
const early:Count[]=[],late:Count[]=[];
function junction(x:number,z:number,am:number,pm=am){
  const point=inverse(x,z);
  early.push({...point,perMinute:am});
  late.push({...point,perMinute:pm});
}
junction(-759,263.25,busy,crowded); // Stockton and Broadway
junction(-209.75,1002.25,crowded); // Montgomery and Bush
junction(-1254.5,1806.5,steady); // Leavenworth and Eddy
junction(-630.75,2248.75,light,steady); // Sixth and Howard
junction(-6371,2143,steady); // Park Presidio and Geary
junction(-1565,3355,quiet); // South Van Ness and 13th
junction(960.5,3673.5,steady,crowded); // Third and 16th
junction(-663.75,3797.75,steady); // Potrero and 16th
junction(-1733,3879,crowded); // Mission and 16th
junction(-4560,6037,light); // Portola and Woodside
junction(1064,6357,quiet); // Third and Evans
junction(792,7321,light); // Third and Palou
junction(-6634,8765,steady); // 19th and Holloway
junction(-3733,9118,quiet); // Geneva and Alemany

// Select a city only near a survey area. The street renderer applies
// the much shorter influence distance of each individual count.
function area(p:Position){
  const nearby=(q:Position)=>((q.lon-p.lon)*85)**2+((q.lat-p.lat)*111)**2<=2.5**2;
  if(p.lat>=37.70 && p.lat<=37.82 && p.lon>=-122.53 && p.lon<=-122.36 && early.some(nearby))return "sf";
  if(p.lat>=40.49 && p.lat<=40.92 && p.lon>=-74.26 && p.lon<=-73.7 && morning.some(nearby))return "nyc";
  return "";
}
const none:Count[]=[];
export function surveyCounts(p:Position,hour:number,weekday:number):Count[]{
  if(!Number.isInteger(weekday) || weekday<1 || weekday>6 || !Number.isFinite(hour))return none;
  const city=area(p);
  if(weekday===6)return city==="nyc" && hour>=12 && hour<14?saturday:none;
  if(city==="sf")return hour>=7 && hour<9?early:hour>=16.5 && hour<18.5?late:none;
  if(city==="nyc")return hour>=7 && hour<9?morning:hour>=16 && hour<19?evening:none;
  return none;
}

export function surveySource(p:Position):string{
  switch(area(p)){
    case "sf":return "SF estimates · SFCTA 2025 · Weekdays 7–9 am, 4:30–6:30 pm";
    case "nyc":return "NYC DOT Sep 2026 · Weekdays 7–9 am, 4–7 pm · Sat noon–2 pm";
    default:return "";
  }
}
