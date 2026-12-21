// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { City } from "./blocks";
import { distanceSquared } from "./buildings";
import { inverse } from "./coordinates";
import { district, hash } from "./districts";
import cells from "./fauna-cells.json";
import type { Position } from "./places";
import { humidTropics } from "./vernacular";

type Bird = "westernGull" | "herringGull" | "brownPelican" | "littleEgret";
type Resident = "groundSquirrel" | "graySquirrel" | "crestedAnole" | "raccoon" | "raccoonDog" | "redFox";
interface Community {
  day?: Resident;
  night?: Resident;
  shore?: Bird;
}

// These are local examples of species presence. The small neighbourhoods
// below limit extrapolation. Neither their extents nor the spawn weights
// describe surveyed population densities or actual animal positions.
const communities:Community[]=[
  // https://www.nps.gov/alca/learn/nature/waterbirds.htm
  // https://www.nps.gov/prsf/learn/nature/raccoon.htm
  // https://baynature.org/magazine/winter2008/lord-of-the-burrows/
  {day:"groundSquirrel",night:"raccoon",shore:"westernGull"},
  // https://www.nyc.gov/site/wildlifenyc/animals/eastern-gray-squirrels.page
  // https://www.nyc.gov/site/wildlifenyc/animals/raccoons.page
  // https://nycbirdalliance.org/our-work/conservation/birds-of-ny-harbor/get-to-know-the-harbor-herons
  {day:"graySquirrel",night:"raccoon",shore:"herringGull"},
  // https://estuario.org/en/especies/
  // https://www.anoleannals.org/2012/06/18/field-work-in-puerto-rico-and-a-first-lizard-bite/
  {day:"crestedAnole",shore:"brownPelican"},
  // https://english.shanghai.gov.cn/en-Latest-WhatsNew/20260413/024fc523ab89400ca2a71098136622a1.html
  // https://touch.shio.gov.cn/jsp/jrsh_detail.jsp?id=722
  {night:"raccoonDog",shore:"littleEgret"},
  // https://www.tokyo-zoo.net/en/topics/news/ino/784_28204_2023-09-26.html
  {night:"raccoonDog"},
  // https://www.royalparks.org.uk/visit/parks/brompton-cemetery/wildlife
  {night:"redFox"},
];

export function community({lon,lat}:Position):Community|undefined {
  if(lon>=-122.57 && lon<=-121.85 && lat>=37.29 && lat<=38.06) return communities[0];
  if(lon>=-74.26 && lon<=-73.69 && lat>=40.5 && lat<=40.93) return communities[1];
  if(lon>=-66.21 && lon<=-65.96 && lat>=18.34 && lat<=18.48) return communities[2];
  if(lon>=121.22 && lon<=121.79 && lat>=30.96 && lat<=31.5) return communities[3];
  if(lon>=139.52 && lon<=139.9 && lat>=35.53 && lat<=35.83) return communities[4];
  if(lon>=-.42 && lon<=.13 && lat>=51.38 && lat<=51.65) return communities[5];
  return;
}
// GBIF CC0 observations aggregated by scripts/island/region/fauna.mjs.
// An occupied cell is a coarse range constraint, not a sighting on this
// patch. The tile must independently supply the relevant habitat.
type Wild=keyof typeof cells;
const records=new Map<number,Set<Wild>>();
for(const species of Object.keys(cells) as Wild[])for(const id of cells[species]){
  let local=records.get(id);
  if(!local)records.set(id,local=new Set());
  local.add(species);
}
function localRecords({lon,lat}:Position){
  if(!(lon>=-180 && lon<180 && lat>-90 && lat<=90))return;
  return records.get(Math.floor((lon+180)*32/45)+256*Math.floor((90-lat)*32/45));
}

export const habitatAt=(p:Position)=>!!(community(p) || localRecords(p));
export type Animal=Bird|Resident|Wild;
export const winged=(kind:Animal)=>kind==="morpho" || kind==="longwing" || kind==="paintedLady";
export const reptile=(kind:Animal)=>kind==="shadeAnole" || kind==="crestedAnole";

// Grazers take a small share of suitable patches. Butterflies use the
// sunny openings. Coquís call after dark where the anoles fed by day.
function wild(p:Position,cover:string,seed:number,night:boolean):Wild|undefined {
  const seen=localRecords(p);
  if(!seen)return;
  const forest=cover==="forest",open=cover==="meadow" || cover==="scrub";
  if(forest && humidTropics(p.lon,p.lat)){
    if(p.lon>=-67.4 && p.lon<=-65.5 && p.lat>=17.8 && p.lat<=18.6){
      if(night && seen.has("coqui"))return "coqui";
      if(!night && seed<.36 && seen.has("shadeAnole"))return "shadeAnole";
    }
    if(!night && seed<.17 && seen.has("agouti"))return "agouti";
    if(!night && seed<.47 && seen.has("morpho"))return "morpho";
    if(!night && seen.has("longwing"))return "longwing";
  }
  if(cover==="wetland" && seed<.2 && seen.has("capybara"))return "capybara";
  if((open || forest) && seed<(night?.064:.13)){
    if(seen.has("muleDeer"))return "muleDeer";
    if(seen.has("roeDeer"))return "roeDeer";
    if(seen.has("chital"))return "chital";
    if(open && seen.has("kangaroo"))return "kangaroo";
    if(!night && open && seen.has("impala"))return "impala";
  }
  if(!night && (open || cover==="heath") && seen.has("paintedLady"))return "paintedLady";
  return;
}
export interface Trail {
  x:number; z:number; u:number; v:number; seed:number;
  radius:number; water:boolean; kind:Animal;
}

export const wet=(city:City,x:number,z:number)=>city.world?.isWater(x,z)??city.terrain.height(x,z)<=0;
export const locationAt=(city:City,x:number,z:number)=>city.world?.position(x,z)??inverse(x,z);

// In the Bay the view can also start offline, before land cover arrives.
function habitat(city:City,x:number,z:number){
  const cover=(city.world??city.detailMap)?.landUse(x,z);
  if(cover || city.world)return cover;
  if(district(x,z)?.style==="park" || Math.hypot(x+3054,z-2625)<79)return "grass";
  return;
}

export function trail(city:City,x:number,z:number,seed:number,night:boolean):Trail|undefined {
  const p=locationAt(city,x,z),fauna=community(p);
  if(city.detailMap?.isPool?.(x,z))return;
  const water=wet(city,x,z);
  const cover=water?undefined:habitat(city,x,z);
  const kind=water?(night?undefined:fauna?.shore):
    fauna && (cover==="grass" || cover==="forest")?
      (night?fauna.night:fauna.shore==="littleEgret"?"littleEgret":fauna.day):
      cover && wild(p,cover,seed,night);
  if(!kind)return;
  if(water || kind==="littleEgret" || kind==="capybara"){
    if(water && kind==="littleEgret")return;
    // Keep resting birds in sheltered water close to a bank. Egrets
    // forage on the bank itself instead of swimming like the gulls.
    let near=false;
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4;
      const d=water?51:kind==="capybara"?32:13;
      if(wet(city,x+d*Math.cos(a),z+d*Math.sin(a))!==water){near=true;break;}
    }
    if(!near)return;
  }
  const small=reptile(kind) || kind==="coqui";
  const radius=kind==="littleEgret"?1.8:water?3.3:small?1.1:winged(kind)?2.7:night?6.8:3.6;
  const buffer=radius+1.3;
  const blocked=(lots:City["buildings"])=>lots.query(x-buffer,z-buffer,x+buffer,z+buffer)
    .some(b=>distanceSquared(b,x,z)<buffer*buffer);
  if(blocked(city.buildings) || (!city.world && city.detailMap && blocked(city.detailMap.buildings)))return;
  const margin=buffer+21;
  for(const r of city.roads.query(x-margin,z-margin,x+margin,z+margin)){
    const dx=r.x2-r.x1,dz=r.z2-r.z1;
    const t=Math.max(0,Math.min(1,((x-r.x1)*dx+(z-r.z1)*dz)/(dx*dx+dz*dz||1)));
    if((x-r.x1-t*dx)**2+(z-r.z1-t*dz)**2<(buffer+r.width/2+2)**2)return;
  }
  const y=city.terrain.height(x,z);
  if(!Number.isFinite(y) || (water?y>6:y<=.6))return;
  const maxSlope=small || winged(kind) ? .58 : .18;
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6,px=x+buffer*Math.cos(a),pz=z+buffer*Math.sin(a);
    if(water!==wet(city,px,pz) || (!water && habitat(city,px,pz)!==cover))return;
    const h=city.terrain.height(px,pz);
    if(!Number.isFinite(h) || Math.abs(h-y)>buffer*maxSlope)return;
  }
  const angle=hash(x,z,81)*Math.PI*2;
  return {x,z,seed,u:Math.cos(angle),v:Math.sin(angle),radius,water,kind};
}

// Integrate a periodic speed profile analytically, so freezing the clock
// or crossing a tile boundary preserves a pause, stride, and heading.
export function forage(t:Trail,time:number) {
  const small=reptile(t.kind) || t.kind==="coqui";
  const quick=small||t.kind==="graySquirrel"||t.kind==="groundSquirrel"||t.kind==="agouti";
  const fly=winged(t.kind),jump=t.kind==="kangaroo" || t.kind==="coqui";
  const beat=t.water?4:jump?22:quick?7:5;
  const rate=(t.water?.098:t.kind==="coqui"?.16:fly?.52:quick?.38:.142)*(.8+.4*t.seed);
  const clock=time*rate+t.seed*2*Math.PI;
  const a=clock-Math.sin(clock*beat)/beat*(t.water || fly ? .18 : 1);
  const pace=.5-.5*Math.cos(beat*clock);
  const c=Math.cos(a),s=Math.sin(a), bend=.48+.18*t.seed, radius=t.radius;
  const x=t.x+radius*(t.u*c-t.v*bend*s);
  const z=t.z+radius*(t.v*c+t.u*bend*s);
  return {x,z,angle:Math.atan2(-t.v*s+t.u*bend*c,-t.u*s-t.v*bend*c),pace,
    stride:a*Math.round(radius*(small?50:quick?13:8))};
}

export const patchSize=38;
export function patch(city:City,i:number,j:number,seed:number,night:boolean){
  const k=hash(i,j,seed+27);
  if(k>(night?.28:.74))return;
  // Keep the route entirely inside its own cell.
  for(let attempt=0;attempt<3;attempt++){
    const x=patchSize*i+18*(hash(i,j,seed+52+attempt)-.5);
    const z=patchSize*j+18*(hash(i,j,seed+33+attempt)-.5);
    const place=trail(city,x,z,k,night);
    if(place)return place;
  }
  return;
}
