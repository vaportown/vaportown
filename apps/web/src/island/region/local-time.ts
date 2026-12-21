// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import zoneAt from "@photostructure/tz-lookup";
import type {Position} from "./places";

export type Clock={hour:number;weekday:number;zone:string;time:string};
const days=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
let zone="", formatter:Intl.DateTimeFormat, stamp=-1, clock:Clock;
export function localClock({lon,lat}:Position,ms:number):Clock{
  const next=zoneAt(lat,lon),second=Math.floor(ms/1000);
  if(next!==zone){
    const options:Intl.DateTimeFormatOptions={hourCycle:"h23",weekday:"short",hour:"2-digit",minute:"2-digit",second:"2-digit"};
    // Older WebKit releases can lack recently introduced IANA names.
    try{formatter=new Intl.DateTimeFormat("en-US",{...options,timeZone:next});}
    catch{formatter=new Intl.DateTimeFormat("en-US",{...options,timeZone:"UTC"});}
    zone=next;
  }else if(second===stamp)return clock;
  const parts=Object.fromEntries(formatter.formatToParts(ms).map(p=>[p.type,p.value]));
  stamp=second;
  return clock={hour:+parts.hour!+(+parts.minute!+Number(parts.second)/60)/60,
    weekday:days.indexOf(parts.weekday!),zone:formatter.resolvedOptions().timeZone,time:parts.hour+":"+parts.minute};
}

// Ordinary weekly opening_hours only. Discard the entire rule if it
// contains dates, seasonal changes, holidays, or ambiguous exceptions.
// https://wiki.openstreetmap.org/wiki/Key:opening_hours
export type Hours=[number,number][];
const codes=["Su","Mo","Tu","We","Th","Fr","Sa"];
export function weekly(raw:string):Hours|undefined{
  if(raw==="24/7")return [[0,10080]];
  if(!raw || raw.length>128)return;
  const result:Hours=[];
  const used=new Set<number>();
  for(const rule of raw.split(";")){
    const m=/^(?:([A-Za-z,-]+)\s+)?(\d\d?:.*|off|closed)$/.exec(rule.trim());
    if(!m)return;
    const selected=new Set<number>();
    for(const part of (m[1]??"Mo-Su").split(",")){
      const range=part.split("-");
      const a=codes.indexOf(range[0]!),b=codes.indexOf(range[1]??range[0]!);
      if(range.length>2||a<0||b<0)return;
      for(let i=a;;i=(i+1)%7){selected.add(i);if(i===b)break;}
    }
    for(const i of selected){
      if(used.has(i))return;
      used.add(i);
      if(m[2]==="off"||m[2]==="closed")continue;
      for(const interval of m[2]!.split(",")){
        const v=/^(\d\d?):([0-5]\d)-(\d\d?):([0-5]\d)$/.exec(interval.trim());
        if(!v)return;
        const start=+v[1]!*60 + Number(v[2]),end=+v[3]!*60 + Number(v[4]);
        if(start>=1440 || end>1440 || end===start)return;
        result.push([i*1440+start,i*1440+end+(end<start?1440:0)]);
      }
    }
  }
  return result.length?result:undefined;
}

export function openAt(hours:Hours,{hour,weekday}:Pick<Clock,"hour"|"weekday">){
  const minute=weekday*1440+Math.floor(hour*60);
  return hours.some(([from,to])=>minute>=from&&minute<to || minute+10080>=from&&minute+10080<to);
}
