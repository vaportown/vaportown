// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { Building } from "./buildings";
import { roomCode } from "./room-lights";
import { beacon } from "./night-buildings";
import type { Blocks,Point } from "./mesh";

// The footprint survey predates the new Transbay district. Area 548
// records a three-metre structure at the tower site. Preserve the raw
// record in Buildings, and share the correction with camera and shading.
// https://pcparch.com/news/salesforce-tower-celebrates-its-grand-opening
const ft=.3048;
export function towerSite(h:Building) {
  return h.id===548 && Math.hypot(h.x-272.44,h.z-1132.88)<1 &&
    h.maxX-h.minX>81 && h.maxX-h.minX<85 && h.height===3;
}
export const salesforceHeight=1070*ft;

export function salesforce(b:Blocks,h:Building,base:number,detail:number) {
  // Rounded diamond plan with pearl sunshades and a louvred open crown.
  b.paint(h,0,roomCode(h,"highrise",true));
  const n=detail?48:24, top=920*ft;
  const outline=Array.from({length:n},(_,i)=>{
    const a=(i+.5)*2*Math.PI/n;
    const x=Math.cos(a),z=Math.sin(a);
    const k=1/Math.pow(Math.abs(x)**3.55+Math.abs(z)**3.55,1/3.55);
    return [(x-z)*k*Math.SQRT1_2,(x+z)*k*Math.SQRT1_2] as const;
  });
  function at(i:number,y:number,offset=0):Point{
    const [x,z]=outline[i%n]!;
    const scale=27.55-9.35*(Math.max(0,y)/salesforceHeight)**2.56+offset;
    return [h.x+x*scale,base+y,h.z+z*scale];
  }
  const silver=0xc2d7dc, trim=0xe0eee9, glass=0x54849e;
  function belt(y:number,height:number,off:number,color:number,floors=0){
    for(let i=0;i<n;i++){
      const p=at(i,y,off),q=at(i+1,y,off);
      const bays=floors?Math.max(1,Math.round(Math.hypot(q[0]-p[0],q[2]-p[2])/1.68)):0;
      const a=at(i,y+height,off),c=at(i+1,y+height,off);
      if(y>=top)b.crown(p,a,c,q,color,(y-top)/crown,(y+height-top)/crown);
      else b.quad(p,a,c,q,color,bays,floors,0,4,(i*11)%256);
    }
  }
  const crown=salesforceHeight-top;
  belt(-4,4,0,0x626a79);
  for(let floor=0;floor<60;floor+=5)belt(top*floor/60,top/12,0,glass,5);
  for(let floor=1;floor<=60;floor+=detail?1:2)belt(top*floor/60-.46,.46,.16,silver);
  for(let i=0;i<n;i++)b.triangle(at(i,top),at(i+1,top),[h.x,base+top,h.z],0x647b89);
  belt(top,crown*.64,-4,0x698799);
  // Ring vertices straddle the four axes. Anchor markers on the axes
  // themselves, so doubling the tessellation never moves a light.
  const offset=(27.55-9.35+.14)*Math.SQRT1_2;
  for(const dx of [-offset,offset])for(const dz of [-offset,offset])
    beacon(b,[h.x+dx,base+salesforceHeight,h.z+dz],h.id);
  for(let i=0;i<n;i++){
    const p=at(i,top),q=at(i,salesforceHeight);
    const rib=(p:Point):Point=>[p[0]+(p[2]-h.z)*.025,p[1],p[2]-(p[0]-h.x)*.025];
    b.quad(p,q,rib(q),rib(p),silver);
  }
  const rows=detail?25:13;
  for(let i=1;i<=rows;i++){
    const size=crown/rows*(.86-.35*i/rows);
    belt(top+i*crown/rows-size,size,.14,i%2?trim:silver);
  }
}
