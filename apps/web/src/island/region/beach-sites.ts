// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Approximate public beach fronts along the local 10 m water mask,
// in Bay map metres. Each strip points from the first to last station.
// Sand lies to the right of that line, water to the left.
export const strands=[
  {x:-2155,z:-732,a:-2085,c:-744,width:18,kind:"cove"},
  {x:-2085,z:-744,a:-2010,c:-786,width:16,kind:"cove"},
  {x:-5190,z:-620,a:-4960,c:-655,width:23,kind:"field"},
  {x:-9965,z:3570,a:-9965,c:2950,width:58,kind:"surf"},
  {x:-9720,z:5510,a:-9865,c:4420,width:53,kind:"surf"},
] as const;
export function baySand(x:number,z:number){
  for(const s of strands){
    const dx=s.a-s.x,dz=s.c-s.z,t=((x-s.x)*dx+(z-s.z)*dz)/(dx*dx+dz*dz);
    if(t<0 || t>1)continue;
    const d=(dx*(z-s.z)-dz*(x-s.x))/Math.hypot(dx,dz);
    if(d>=-9 && d<s.width)return true;
  }
  return false;
}
