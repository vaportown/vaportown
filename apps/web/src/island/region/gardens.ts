// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { hash } from "./districts";
import type { Blocks, Point } from "./mesh";
import type { Terrain } from "./terrain";
import type { Lot } from "./blocks";
import type { Road } from "./roads";
import { foot } from "./architecture";

// Use one canopy for each distant tree. Nearer crowns resolve into
// overlapping branches with their own palette, without transparent leaves.
function tree(b:Blocks,x:number,y:number,z:number,h:number,detail:number,seed:number) {
  const cypress=seed<.31;
  const crown=(dx:number,dy:number,dz:number,w:number,rise:number,ink:number)=>{
    const at=(i:number,s:number,t:number):Point=>{
      const a=seed*5+Math.PI*.4*i;
      return [x+dx+Math.cos(a)*w*s,y+dy+t*rise,z+dz+Math.sin(a)*w*s];
    };
    let p=at(0,1,.22),q=at(0,.68,.73);
    for(let i=1;i<=5;i++) {
      const a=at(i,1,.22),c=at(i,.68,.73);
      b.triangle(at(0,0,0),p,a,ink);
      if(cypress) b.triangle(p,at(0,0,1),a,ink);
      else {
        b.quad(p,q,c,a,ink);
        b.triangle(q,at(0,0,1),c,ink);
      }
      p=a;q=c;
    }
  };
  b.box(x,y-.6,z,h*.045,h*.72,h*.045,0x635041);
  if(cypress) {
    crown(0,.21*h,0,h*.28,h*.79,0x295644);
    if(detail) crown(.05*h,.49*h,0,h*.21,h*.66,0x46704c);
  } else {
    const spring=seed>.965, leaf=spring ? 0xe4a7a5 : seed>.67?0x8b9c4c:0x4f7643;
    crown(0,h*.33,0,h*.4,h*.68,leaf);
    if(detail) {
      crown(h*.27,h*.37,-.11*h,h*.26,h*.46,spring?0xcc8186:0x63874a);
      crown(-h*.19,h*.42,h*.16,h*.27,h*.52,spring?0xf4c5ac:0x789754);
    }
  }
}

export function gardens(b:Blocks,x:number,z:number,side:number,terrain:Terrain,
  lots:Lot[],roads:Road[],detail:number,clear:(x:number,z:number)=>boolean,seed:number) {
  const n=detail?16:8;
  for(let i=0;i<n;i++) for(let j=0;j<n;j++){
    const u=x+side*(i+hash(x+i,z+j,seed))/n,v=z+side*(j+hash(x+i,z+j,17))/n;
    const y=terrain.height(u,v);
    if(y<1.6) continue;
    const angle=hash(u,v,5);
    const park=Math.hypot(u+2990,v-2635)<85 || (u< -4900 && u> -9900 && Math.abs(v-3420)<420);
    // The eastern lawn at Alamo Square leaves a view of the Steiner row.
    if(u< -2898 && u> -2980 && Math.abs(v-2638)<35) continue;
    if(!park && angle>(detail?.44:.24)) continue;
    if(!clear(u,v)) continue;
    if(lots.some(({home:h})=>u>h.minX-2 && u<h.maxX+2 && v>h.minZ-2 && v<h.maxZ+2)) continue;
    if(roads.some(r=>{
      const w=r.width/2+3;
      if(u<r.x1-w || u>r.x2+w || v<Math.min(r.z1,r.z2)-w || v>Math.max(r.z1,r.z2)+w) return false;
      const p=foot(r,u,v);
      return (u-p.x)**2+(v-p.z)**2<w*w;
    })) continue;
    const h=(park?7:3.6)+hash(u,v,91)*(park?8:5.6);
    tree(b,u,y,v,h,detail,hash(u,v,seed));
  }
}
