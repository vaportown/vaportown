// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { Building } from "./buildings";
import { hash, type Style } from "./districts";
import { frame, type Blocks } from "./mesh";

// Use a secondary patch beside a central courtyard or inside an L-shaped
// wing. Check distance to every wall, including the holes, before placing
// any fixtures. Bound the search on very detailed survey footprints.
function patch(home:Building,radius:number) {
  let {x,z}=home;
  if(radius>=4.4 || home.outline.length>96 || (home.holes?.length??0)>6 ||
    Math.min(home.maxX-home.minX,home.maxZ-home.minZ)<9)return {x,z,radius};
  const rings=[home.outline,...(home.holes??[])];
  for(let i=1;i<6;i++)for(let j=1;j<6;j++){
    if(i!==3 && j!==3 && i!==j && i+j!==6)continue;
    const a=home.minX+(home.maxX-home.minX)*i/6,c=home.minZ+(home.maxZ-home.minZ)*j/6;
    let inside=false,limit=Infinity;
    for(const ring of rings)for(let k=0;k<ring.length;k+=2){
      const next=(k+2)%ring.length;
      const px=ring[k]!,pz=ring[k+1]!,dx=ring[next]!-px,dz=ring[next+1]!-pz;
      if((pz>c)!==(pz+dz>c) && a<px+(c-pz)*dx/dz)inside=!inside;
      const t=Math.max(0,Math.min(1,((a-px)*dx+(c-pz)*dz)/(dx*dx+dz*dz||1)));
      limit=Math.min(limit,(a-px-t*dx)**2+(c-pz-t*dz)**2);
    }
    if(inside && limit>radius*radius){x=a;z=c;radius=Math.sqrt(limit);}
  }
  return {x,z,radius};
}

// Reserve the central aisle for visitors. Beds, seating, shade and rails
// fit within a square whose corners stay inside the roof's inscribed disk.
export function rooftop(b:Blocks,home:Building,y:number,style:Style,detail:number,radius:number,
  axis:{u:number;v:number},trim:number,region:string){
  if(home.height<4 || home.height>125 || home.parts?.length)return false;
  const roll=(salt:number)=>hash(home.id%65536,Math.floor(home.id/65536),salt);
  const kind=roll(303);
  const industrial=style==="loft" && home.height<20;
  const dry=region==="ochre", cold=region==="timber";
  if(kind>(style==="highrise"?.32:industrial?.79:cold?.48:.76))return false;
  const plot=patch(home,radius);
  if(plot.radius<4.4)return false;
  const {x,z}=plot, {u,v}=axis;
  const r=Math.min(8.4,plot.radius*.65);
  const {box,at}=frame(b,x,y,z,u,v);
  for(const a of [-1,0,1])for(const d of [-1,0,1]){
    const [px,,pz]=at(a*r,0,d*r);
    if(b.occupied(home.id,px,pz))return false;
  }
  const glass=0x78a3a9,steel=0x39494a;
  if((industrial && kind<.51) || (cold && kind<.26)){
    // Northlights on workshops and glazed ridges in cooler districts.
    const count=industrial?3:2, span=2*r/count;
    const height=Math.min(1.95,span*.47);
    for(let i=0;i<count;i++){
      const left=-r+i*span,right=left+span,peak=left+(industrial?.15:.5)*span;
      for(const end of [-r,r]){
        b.triangle(at(left,0,end),at(peak,height,end),at(right,0,end),steel);
      }
      for(const edge of [left,right]){
        b.quad(at(edge,0,-r),at(edge,0,r),at(peak,height,r),at(peak,height,-r),
          edge===left?glass:industrial?0x85929a:0x466273);
        if(detail)for(const d of [-r*.55,0,r*.55]) {
          b.quad(at(edge,.022,d),at(edge,.022,d+.085),at(peak,height+.022,d+.085),
            at(peak,height+.022,d),trim);
        }
      }
      if(detail)box(peak,height-.06,0,.16,.16,r*2,steel);
    }
    return true;
  }
  const planted=kind<(dry?.18:.34);
  const deck=planted?0x6f844a:roll(307)<.53?0xa67652:0xceb399;
  const rail=roll(311)<.53?0x455450:trim;
  const canopy=roll(319)<.59;
  const accent=roll(321)<.5?0xc76d4a:0x4d9799;
  const span=Math.min(.97,r*.24);
  const choice=roll(309);
  const leaves=choice<.33?0x627f3c:choice<.66?0x415e37:0x4b7754;
  const wood=0x83563b;
  if(!detail){
    b.quad(at(-r,.1,-r),at(r,.1,-r),at(r,.1,r),at(-r,.1,r),deck);
    for(const side of [-1,1]){
      const p=(a:number,d:number)=>at(side*(r-a),.68,d*r);
      b.quad(p(.06,-.91),p(span,-.91),p(span,.91),p(.06,.91),leaves);
    }
    return true;
  }
  box(0,0,0,2*r,.1,2*r,deck);
  const aisle=Math.min(2.6,r-span-.34);
  b.terraces.push({x,z,y:y+.1,u,v,radius:aisle,seed:home.id});
  for(const side of [-1,1]){
    // Low masonry parapets and an elevated handrail enclose the deck.
    box(0,.1,side*r,2*r+.12,.51,.12,rail);
    box(0,1.08,side*r,2*r+.12,.08,.1,steel);
    for(const end of [-1,1])box(end*r,.1,side*r,.1,1,.1,steel);
    const bed=side*(r-span*.5);
    box(bed,.1,0,span,.56,2*r,wood);
    box(bed,.66,0,span*.93,.43,1.98*r,leaves);
    if(detail===2){
      for(let i=0;i<6;i++){
        const d=(i-2.5)*r*.315,high=1.16+roll(331+i+side*19)*.64;
        const p=(a:number,h:number,e:number)=>at(bed+a*span,h,d+e*r);
        const leaf=i%2?0x8eac54:0x618c47;
        b.leaves=true;
        for(const end of [-1,1]){
          b.triangle(p(end*.47,1,-.16),p(end*.47,1,.16),p(0,high,0),leaf);
          b.triangle(p(-.48,1,end*.16),p(.48,1,end*.16),p(0,high,0),i%3?leaves:0xb3b65c);
        }
        b.leaves=false;
      }
    }
  }
  const edge=r-span*.5-.08;
  if(planted){
    // Raised food beds with an open central promenade.
    for(const end of [-1,1]){
      const width=(r-span)*1.63;
      box(0,.1,end*edge,width,.31,span,wood);
      for(const j of [-1,1])box(0,.41,end*edge+j*span*.215,width*.91,.29,.31*span,
        j>0?0x91af59:0x526b42);
    }
  }else{
    // Bench and low table on one side, two loungers facing the view.
    box(0,.14,edge,2.26,.39,.58,wood);
    box(0,.52,edge+.22,2.26,.48,.12,accent);
    box(0,.1,-edge,.14,.73,.14,steel);
    box(0,.83,-edge,1.34,.09,.68,trim);
    for(const side of [-1,1])box(side*1.05,.1,-edge,.42,.46,.42,accent);
  }
  if(canopy){
    const height=2.54,width=Math.min(2.54,r-span-.15),depth=Math.min(1.15,r*.36);
    for(const side of [-1,1]){
      box(side*width,.1,r-depth,.12,height,.12,steel);
      box(side*width,height,r-depth,.13,.14,2*depth,wood);
    }
    const slats=planted?6:1;
    for(let i=0;i<slats;i++)box(0,height+.14,r-(i+.5)*2*depth/slats,width*2+.15,.09,
      depth*(planted?1.13:1.98)/slats,planted?wood:accent);
  }
  return true;
}
