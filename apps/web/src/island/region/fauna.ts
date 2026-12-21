// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { City } from "./blocks";
import { distanceSquared } from "./buildings";
import { inverse } from "./coordinates";
import { district, hash } from "./districts";
import type { Position } from "./places";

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
export type Animal=Bird|Resident;
export interface Trail {
  x:number; z:number; u:number; v:number; seed:number;
  radius:number; water:boolean; kind:Animal;
}

export const wet=(city:City,x:number,z:number)=>city.world?.isWater(x,z)??city.terrain.height(x,z)<=0;
export const locationAt=(city:City,x:number,z:number)=>city.world?.position(x,z)??inverse(x,z);

// The nearest patches in the regional terrain have surveyed elevations,
// streets and footprints, but lack global land-use tags.
function green(city:City,x:number,z:number){
  if(!city.world)return district(x,z)?.style==="park" || Math.hypot(x+3054,z-2625)<79;
  const cover=city.world.landUse(x,z);
  return cover==="grass" || cover==="forest";
}

export function trail(city:City,x:number,z:number,seed:number,night:boolean):Trail|undefined {
  const fauna=community(locationAt(city,x,z));
  if(!fauna)return;
  const water=wet(city,x,z);
  const kind=water?(night?undefined:fauna.shore):night?fauna.night:
    (fauna.shore==="littleEgret"?"littleEgret":fauna.day);
  if(!kind)return;
  if(water || kind==="littleEgret"){
    if(water && kind==="littleEgret")return;
    // Keep resting birds in sheltered water close to a bank. Egrets
    // forage on the bank itself instead of swimming like the gulls.
    let near=false;
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4;
      const d=water?51:13;
      if(wet(city,x+d*Math.cos(a),z+d*Math.sin(a))!==water){near=true;break;}
    }
    if(!near)return;
  }
  if(!water && !green(city,x,z))return;
  const radius=kind==="littleEgret"?1.8:water?3.3:kind==="crestedAnole"?1.1:night?6.8:3.6;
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
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6,px=x+buffer*Math.cos(a),pz=z+buffer*Math.sin(a);
    if(water!==wet(city,px,pz) || (!water && !green(city,px,pz)))return;
    const h=city.terrain.height(px,pz);
    if(!Number.isFinite(h) || Math.abs(h-y)>buffer*.18)return;
  }
  const angle=hash(x,z,81)*Math.PI*2;
  return {x,z,seed,u:Math.cos(angle),v:Math.sin(angle),radius,water,kind};
}

// Integrate a periodic speed profile analytically, so freezing the clock
// or crossing a tile boundary preserves a pause, stride, and heading.
export function forage(t:Trail,time:number) {
  const small=t.kind==="crestedAnole", quick=small||t.kind==="graySquirrel"||t.kind==="groundSquirrel";
  const beat=t.water?4:quick?7:5;
  const rate=(t.water?.098:quick?.38:.142)*(.8+.4*t.seed);
  const clock=time*rate+t.seed*2*Math.PI;
  const a=clock-Math.sin(clock*beat)/beat*(t.water?.18:1);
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
