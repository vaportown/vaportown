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
// fit within the roof's inscribed disk.
export function rooftop(b:Blocks,home:Building,y:number,style:Style,detail:number,radius:number,
  axis:{u:number;v:number},trim:number,region:string){
  if(home.height<4 || home.height>125 || home.parts?.length)return false;
  const roll=(salt:number)=>hash(home.id%65536,Math.floor(home.id/65536),salt);
  const kind=roll(303);
  const industrial=style==="loft" && home.height<20;
  const dry=region==="ochre", cold=region==="timber";
  if(kind>(style==="highrise"?.32:industrial?.79:cold?.48:.63))return false;
  const plot=patch(home,radius);
  if(plot.radius<4.4)return false;
  const {x,z}=plot, {u,v}=axis;
  const r=Math.min(8.4,plot.radius*.65);
  const workshop=(industrial && kind<.51) || (cold && kind<.26);
  // Run the promenade parallel to the longest wall. Vary the aspect while
  // keeping all four deck corners inside the surveyed clearance circle.
  const garden=kind<(dry?.18:.34);
  const cafe=!garden && roll(319)<(cold?.22:.46);
  const ratio=.67+.31*roll(310);
  const length=workshop?r:Math.min(9,plot.radius*.94/Math.hypot(1,ratio));
  const depth=workshop?r:length*ratio;
  const {box,at}=frame(b,x,y,z,u,v);
  for(const a of [-1,0,1])for(const d of [-1,0,1]){
    const [px,,pz]=at(a*length,0,d*depth);
    if(b.occupied(home.id,px,pz))return false;
  }
  const glass=0x78a3a9,steel=0x39494a;
  if(workshop){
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
  const span=Math.min(.97,depth*.28);
  const deck=garden?0xb27b50:cafe?0xe1bd93:0xc1865e;
  const accent=roll(321)<.4?0xd66447:roll(321)<.75?0x389c99:0xe7b047;
  const rail=roll(311)<.53?0x475d5c:trim;
  const wood=0x915639;
  const aisle=Math.min(2.6,length-1.75,depth-span-.38);
  if(detail){
    b.terraces.push({x,z,y:y+.1,u,v,radius:aisle,seed:home.id});
    for(const side of [-1,1]){
      // The long parapet returns between end walls, without overlapping
      // copings. Both rise above the level of the finished deck.
      box(side*(length-.06),.1,0,.12,1.06,depth*2,rail);
      box(0,.1,side*(depth-.06),length*2-.24,1.06,.12,rail);
      b.quad(at(side*length,0,-depth),at(side*length,0,depth),
        at(side*length,.1,depth),at(side*length,.1,-depth),wood);
      b.quad(at(-length,0,side*depth),at(length,0,side*depth),
        at(length,.1,side*depth),at(-length,.1,side*depth),wood);
    }
  }
  // Adjacent courses share one edge. Merge them at distance.
  const boards=detail===2?Math.min(16,Math.ceil(depth*3)):1;
  const board=(i:number)=>depth*(2*i/boards-1);
  for(let i=0;i<boards;i++){
    const stain=garden?0xc58c5b:cafe?0xf0cda7:0xcd9266;
    b.quad(at(-length,.1,board(i)),at(length,.1,board(i)),
      at(length,.1,board(i+1)),at(-length,.1,board(i+1)),i%2?stain:deck);
  }

  // One long border and a shorter group of pots keep views open on
  // sitting decks. Kitchen gardens use the full run for both beds.
  const choice=roll(309);
  const leaves=choice<.33?0x678e44:choice<.66?0x467448:0x438065;
  const blossom=roll(342)<.5?0xf39c78:0xf6cf70;
  const edge=depth-.18-span*.5;
  for(const side of [-1,1]){
    const short=!garden && side===1;
    const half=(length-.16)*(short?.42:1);
    const start=short?length-.16-half:0;
    const p=(a:number,h:number,d:number)=>at(start+a*half,h,side*edge+d*span);
    if(!detail){
      b.quad(p(-1,.11,-.5),p(1,.11,-.5),p(1,.11,.5),p(-1,.11,.5),leaves);
      continue;
    }
    box(start,.1,side*edge,2*half,.62,span,wood);
    b.leaves=true;
    box(start,.72,side*edge,1.98*half,.46,span*.94,leaves);
    if(detail===2){
      const count=Math.min(7,Math.ceil(half*1.7));
      for(let i=0;i<count;i++){
        const a=(2*i+1)/count-1,step=.99/count;
        const t=roll(355+i+side*12),high=1.36+t*.61;
        const tip=p(a,high,0);
        for(const end of [-1,1]){
          b.triangle(p(a-step,1.14,end*.44),p(a+step,1.14,end*.44),tip,i%2?0x92b853:0x69983b);
          b.triangle(p(a+end*step,1.14,-.44),p(a+end*step,1.14,.44),tip,leaves);
        }
        if(t>.72 && !garden){
          // Two upright petals root below the tip of the leaf cluster.
          b.leaves=false;
          for(const end of [-1,1]){
            b.triangle(p(a,high-.12,0),p(a+end*step*.41,high+.12,-.18),
              p(a+end*step*.41,high+.12,.18),blossom);
          }
          b.leaves=true;
        }
      }
    }
    b.leaves=false;
  }
  if(!detail)return true;
  const width=Math.min(2.45,depth-span-.39);
  if(garden){
    for(const end of [-1,1]){
      box(end*(length-.78),.1,0,1.06,.38,width*2,wood);
      for(const j of [-1,1])box(end*(length-.78)+j*.25,.48,0,.4,.41,width*1.91,
        j>0?0xa5be58:0x617e38);
    }
    if(roll(319)<.62){
      // A slatted arbour shades one bed. Posts flank the growing rows.
      const beam=width+.1;
      for(const side of [-1,1]){
        box(length-1.23,.1,side*beam,.13,2.31,.13,steel);
        box(length-1.23,2.41,side*beam,2.12,.14,.13,wood);
      }
      for(let i=0;i<6;i++){
        const a=length-.3-.37*i;
        b.quad(at(a,2.55,-beam-.1),at(a,2.55,beam+.1),
          at(a+.19,2.6,beam+.1),at(a+.19,2.6,-beam-.1),trim);
      }
    }
  }else{
    // Cedar bench with a coloured backrest facing a bistro table or two
    // chaise longues. The umbrella is high enough to walk underneath.
    box(-length+.51,.1,0,.62,.43,width*1.67,wood);
    box(-length+.27,.53,0,.13,.45,width*1.67,accent);
    if(cafe){
      const pole=length-1.29;
      box(pole,.1,0,.12,2.74,.12,steel);
      box(pole,.84,0,.88,.09,.94,trim);
      for(const side of [-1,1])box(pole,.1,side*.95,.43,.43,.45,accent);
      const rim=(i:number)=>at(pole+1.21*Math.cos(i*Math.PI/4),2.47,1.21*Math.sin(i*Math.PI/4));
      for(let i=0;i<8;i++)b.triangle(rim(i),rim(i+1),at(pole,2.83,0),i%2?0xfff1d2:accent);
    }else{
      for(const side of [-1,1]){
        const d=side*width*.46;
        box(length-.88,.1,d,1.32,.28,.66,wood);
        box(length-.88,.38,d,1.3,.13,.64,accent);
        box(length-.46,.51,d,.37,.16,.54,0xffe4bc);
      }
    }
  }
  return true;
}
