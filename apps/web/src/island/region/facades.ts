// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { distanceSquared, type Building } from "./buildings";
import { hash, type Style } from "./districts";

// Only the footprint under the sample can block a window. Index nearby
// structures once per tile. Keep work bounded for very long outlines.
export class Neighbors {
  private readonly cells=new Map<number,Building[]>();
  constructor(footprints:readonly Building[]){
    for(const b of footprints){
      const l=Math.floor(b.minX/16),r=Math.floor(b.maxX/16);
      const t=Math.floor(b.minZ/16),s=Math.floor(b.maxZ/16);
      if((r-l+1)*(s-t+1)>256)continue;
      for(let x=l;x<=r;x++) for(let z=t;z<=s;z++){
        const k=x*32768+z,cell=this.cells.get(k);
        if(cell)cell.push(b);else this.cells.set(k,[b]);
      }
    }
  }
  occupied(owner:number,x:number,z:number) {
    const cell=this.cells.get(Math.floor(x/16)*32768+Math.floor(z/16));
    if(cell) for(const b of cell) {
      if(b.id===owner || x<b.minX || x>b.maxX || z<b.minZ || z>b.maxZ)continue;
      if(distanceSquared(b,x,z)===0)return true;
    }
    return false;
  }
}

// The first seven finishes describe glazed walls. Codes 8 and 9 are
// opaque masonry and brick. Keep the decision independent of zoom,
// street tile arrival, and the current map origin.
export function elevation(style:Style,owner:number,index:number,width:number,shared:boolean,
  courtyard:boolean,finish:number) {
  const roll=hash(owner%65536,Math.floor(owner/65536),472);
  const side=hash(owner%65536,Math.floor(owner/65536),473+index);
  const blank=style==="loft" || (style==="apartment" && roll<.33)?9:8;
  if(shared || width<1.55)return blank;
  if(courtyard)return side<.45?11:1;
  if(style==="highrise"){
    if(side<.075)return 11;
    if(roll<.18)return 13;
    return finish || 3+Math.floor(roll*4);
  }
  if(style==="loft"){
    if(side<.22)return blank;
    if(roll<.38)return 10;
    return side<.58?12:14;
  }
  if(index!==0 && side<.16)return blank;
  if(side<.28)return 11;
  if(style==="apartment")return roll<.23?13:roll<.52?15:2;
  if(style==="stucco")return roll<.36?14:roll<.62?15:1;
  if(style==="cottage" || style==="victorian")return 15;
  return finish || 1;
}
