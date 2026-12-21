// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {stations} from "./light-stations";

export type Position = {lon:number;lat:number};
export type Destination = Position & {name:string;area:string;range?:number};
type Entry = Destination & {key:string};

// Frame a walkable, recognizable district instead of an administrative centroid.
export const highlights: Destination[] = [
  {name:"Shanghai",area:"Lujiazui · China",lat:31.235,lon:121.502,range:1870},
  {name:"New York",area:"Midtown Manhattan · United States",lat:40.75345,lon:-73.9837,range:1570},
  {name:"San Juan",area:"Old San Juan · Puerto Rico",lat:18.46543,lon:-66.1167,range:310},
  {name:"Isla Verde Beach",area:"Carolina · Puerto Rico",lat:18.44485,lon:-66.018,range:93},
  {name:"Tokyo",area:"Shinjuku · Japan",lat:35.6913,lon:139.695,range:870},
  {name:"Rio de Janeiro",area:"Copacabana · Brazil",lat:-22.9718,lon:-43.185,range:1180},
  {name:"Cairo",area:"Downtown · Egypt",lat:30.0485,lon:31.2408,range:590},
  {name:"Paris",area:"Île de la Cité · France",lat:48.8548,lon:2.347,range:720},
  {name:"Cape Town",area:"City Bowl · South Africa",lat:-33.9225,lon:18.4208,range:820},
  {name:"Sydney",area:"Circular Quay · Australia",lat:-33.862,lon:151.21,range:880},
  {name:"Reykjavík",area:"Iceland",lat:64.1456,lon:-21.9293,range:400},
  {name:"Brooklyn Bridge",area:"New York · United States",lat:40.70569,lon:-73.99634,range:1280},
  {name:"Manhattan Bridge",area:"New York · United States",lat:40.70696,lon:-73.99046,range:1290},
  {name:"Eiffel Tower",area:"Paris · France",lat:48.85826,lon:2.2945,range:935},
  {name:"Oriental Pearl Tower",area:"Shanghai · China",lat:31.241937,lon:121.495166,range:1280},
  {name:"Melbourne",area:"Bourke Street · Australia",lat:-37.81367,lon:144.9648,range:184},
  {name:"El Yunque",area:"Luquillo Mountains · Puerto Rico",lat:18.3034,lon:-65.7871,range:174},
  {name:"Yosemite Valley",area:"Cook’s Meadow · United States",lat:37.7429,lon:-119.5925,range:230},
  {name:"Everest",area:"Himalayas",lat:27.9881,lon:86.925,range:8300},
  ...stations.map(({name,area,lat,lon})=>({name,area,lat,lon,range:135})),
  {name:"South Pole",area:"Antarctica",lat:-90,lon:0,range:22000},
];

export const wrap=(degrees:number)=>((degrees+180)%360+360)%360-180;
export const coordinates=({lat,lon}:Position)=>lat.toFixed(4)+", "+lon.toFixed(4);
export function parsePoint(value:string): Position | undefined {
  const m=/^([+-]?(?:\d{1,3}(?:\.\d+)?|\.\d+))(?:\s*,\s*|\s+)([+-]?(?:\d{1,3}(?:\.\d+)?|\.\d+))$/.exec(value.trim());
  if(!m) return;
  const lat=Number(m[1]),lon=Number(m[2]);
  if(Math.abs(lat)<=90 && Math.abs(lon)<=180) return {lat,lon};
}
export const fold=(s:string)=>s.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().trim();
const names=new Intl.DisplayNames(["en"],{type:"region"});
export class Gazetteer {
  entries: Entry[]=[];
  private request?:Promise<void>|undefined;
  surprise():Destination {
    const pool=this.entries.length?this.entries:highlights;
    if(pool.length===1) return pool[0]!;
    // Draw just enough bits to index the pool. Discard the unused values
    // so every place has the same probability, even for a partial list.
    const mask=0xffffffff >>> Math.clz32(pool.length-1);
    const word=new Uint32Array(1);
    let i:number;
    do { i=crypto.getRandomValues(word)[0]! & mask; } while(i>=pool.length);
    return pool[i]!;
  }
  load() {
    return this.request??=this.read().catch(error=>{this.request=undefined;throw error;});
  }
  private async read() {
    const r=await fetch("/world-data/places-v1.bin");
    if(!r.ok || !r.body) throw new Error("Place index unavailable");
    const raw=await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).text();
    const byCode=new Map<string,string>();
    const entries:Entry[]=[];
    for(const row of raw.split("\n")){
      const [name,latin,code,lat,lon]=row.split("\t");
      if(!name || !code || !/^[A-Z]{2}$/.test(code) || !lat || !lon) continue;
      const p=parsePoint(lat+","+lon);
      if(!p) continue;
      if(!byCode.has(code)) byCode.set(code,names.of(code)??code);
      const area=byCode.get(code)!;
      entries.push({...p,name,area,key:fold(name+" "+latin+" "+area+" "+code)});
    }
    if(!entries.length) throw new Error("Invalid place index");
    this.entries=entries;
  }
  find(query:string):Destination[]{
    const q=fold(query), matches:Destination[]=[];
    if(!q) return highlights;
    const p=parsePoint(q);
    if(p) return [{...p,name:coordinates(p),area:"Coordinates"}];
    const words=q.split(/[ ,]+/).filter(Boolean);
    for(const h of highlights) if(words.every(w=>fold(h.name+" "+h.area).includes(w))) matches.push(h);
    const others:Entry[]=[];
    for(const e of this.entries){
      if(words.every(w=>e.key.includes(w))) {
        const list=e.key.startsWith(words[0]!)?matches:others;
        if(list.length<32) list.push(e);
        if(matches.length>=32) break;
      }
    }
    return matches.concat(others).slice(0,32);
  }
  nearby(p:Position) {
    const x=Math.cos(p.lat*Math.PI/180);
    let distance=.27**2, result:Entry|undefined;
    for(const e of this.entries){
      const dz=e.lat-p.lat;
      if(dz*dz>=distance) continue;
      const d=dz*dz+(x*wrap(e.lon-p.lon))**2;
      if(d<distance){distance=d;result=e;}
    }
    return result;
  }
}
