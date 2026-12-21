// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import survey from "./ocean-beach.json";

// USGS 2004–2021, https://doi.org/10.5066/P13CAWLM. Each 20 m station
// records median MSL easting and median same-day distance from MSL to
// MHW. scripts/island/region/shore.py excludes ambiguous intersections.
// Both original levels use NAVD88. World tides are offsets from local MSL.
export const beachRise=1.619-.975;
const {north,step,profiles}=survey;
const south=north+(profiles.length-1)*step;
const smooth=(v:number)=>{
  const t=Math.min(1,Math.max(0,v));
  return t*t*(3-2*t);
};

export function oceanBeachProfile(z:number){
  if(!(z>=north && z<=south))return;
  const row=(z-north)/step,i=Math.min(Math.floor(row),profiles.length-2),f=row-i;
  const a=profiles[i]!,b=profiles[i+1]!;
  const x=a[0]!+f*(b[0]!-a[0]!);
  const width=a[1]!+f*(b[1]!-a[1]!);
  // The wide northern berm narrows towards the highway to the south.
  // Finish blending before the roads and outside the old water mask.
  const berm=95-28*smooth((z-3450)/520)-19*smooth((z-4750)/480);
  return {x,width,berm};
}

export function oceanBeachHeight(x:number,z:number,h:number){
  if(!(x>=-10150 && x<=-9400))return h;
  const section=oceanBeachProfile(z);
  if(!section)return h;
  const d=x-section.x;
  if(d<=-120 || d>=section.berm)return h;
  // Linear between measured contours, extrapolated to meet the ocean
  // floor and blended into the terrain above the spring tide line.
  const y=Math.max(-3,beachRise*d/section.width);
  const edge=Math.min((z-north)/120,(south-z)/120,(d+120)/20,
    (section.berm-d)/Math.min(30,section.berm-section.width-8));
  return h+smooth(edge)*(y-h);
}

// Approximate public beach fronts along the local 10 m water mask,
// in Bay map metres. Sand lies to the right, water to the left.
export const strands=[
  {x:-2155,z:-732,a:-2085,c:-744,width:18,kind:"cove"},
  {x:-2085,z:-744,a:-2010,c:-786,width:16,kind:"cove"},
  {x:-5190,z:-620,a:-4960,c:-655,width:23,kind:"field"},
] as const;
// Fade the sand over the upper beach. The terrain join occurs well
// before the end of the broad, dry berm below Golden Gate Park.
export function sandCover(x:number,z:number,h:number){
  if(x< -9400){
    const p=oceanBeachProfile(z);
    if(!p)return 0;
    const d=x-p.x;
    const back=62+118*smooth((z-2520)/230)-68*smooth((z-3830)/240)
      -45*smooth((z-4570)/940)-16*smooth((z-6920)/420);
    return smooth(Math.min((back-d)/Math.min(36,back*.41),(d+76)/16,
      (z-north)/100,(south-z)/100,(8-h)/2));
  }
  if(z< -810 || z> -580)return 0;
  let weight=0;
  for(const s of strands){
    const dx=s.a-s.x,dz=s.c-s.z,len=Math.hypot(dx,dz);
    const a=((x-s.x)*dx+(z-s.z)*dz)/len;
    const d=(dx*(z-s.z)-dz*(x-s.x))/len;
    weight=Math.max(weight,smooth(Math.min((a+4)/7,(len-a+4)/7,(d+9)/5,(s.width-d)/5,(6-h)/2)));
  }
  return weight;
}

export function baySand(x:number,z:number){
  return sandCover(x,z,0)>0;
}
