// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";
import { salesforceHeight, towerSite } from "./skyline";
import type { Lot } from "./blocks";
import type { Building } from "./buildings";

// One city at a time is visible. Reuse a half-megabyte texture across
// trips and leave the current texture in place while preparing the next.
// RG encodes absolute elevations every 25 cm, so hardware bilinear filtering
// interpolates the two components without quantizing mountaintop cities.
const size=512, pitch=3, span=size*pitch;
type RoofLot=Pick<Lot,"home"|"y">;
type Origin={lon:number;lat:number};
type District={
  pending:number;
  detailMap?:{revision:number}|undefined;
  world?:{revision:number; position(x:number,z:number):Origin}|undefined;
  nearby(x:number,z:number,radius:number):RoofLot[];
};
const buffer=new Uint8Array(size*size*2);
const surface=new T.DataTexture(buffer,size,size,T.RGFormat);
surface.minFilter=surface.magFilter=T.LinearFilter;
surface.needsUpdate=true;
export const roofUniforms={
  roofHeights:{value:surface},
  roofProjection:{value:new T.Vector3()},
  night:{value:0},
};

export class RoofGrid {
  readonly cells=new Uint8Array(size*size*2);
  private readonly intersections:number[]=[];
  constructor(public west:number,public north:number) {}
  draw(b:Building,base:number) {
    if(b.parts?.length) {
      for(const part of b.parts) this.draw(part,base+part.base);
      return;
    }
    const top=Math.min(65535,Math.round((base+(towerSite(b)?salesforceHeight:b.height))*4));
    const rings=[b.outline,...(b.holes??[])];
    const row=Math.max(0,Math.ceil((b.minZ-this.north)/pitch-.5));
    const end=Math.min(size,Math.ceil((b.maxZ-this.north)/pitch-.5));
    const cuts=this.intersections;
    for(let j=row;j<end;j++) {
      const z=this.north+(j+.5)*pitch;
      cuts.length=0;
      for(const p of rings) for(let i=0,k=p.length-2;i<p.length;k=i,i+=2) {
        const a=p[i+1]!,c=p[k+1]!;
        if((a>z)===(c>z)) continue;
        cuts.push(p[i]!+(p[k]!-p[i]!)*(z-a)/(c-a));
      }
      cuts.sort((a,b)=>a-b);
      for(let n=0;n+1<cuts.length;n+=2) {
        const start=Math.max(0,Math.ceil((cuts[n]!-this.west)/pitch-.5));
        const stop=Math.min(size,Math.ceil((cuts[n+1]!-this.west)/pitch-.5));
        for(let i=start;i<stop;i++) {
          const k=2*(j*size+i);
          if((this.cells[k]!*256+this.cells[k+1]!)>=top) continue;
          this.cells[k]=top>>>8;this.cells[k+1]=top&255;
        }
      }
    }
  }
}

let district:District|undefined, revision=-1, origin:Origin|undefined, dirty=true;
let work:{grid:RoofGrid; lots:RoofLot[]}|undefined;
const spare=new RoofGrid(0,0);

export function updateRoofMap(city:District,x:number,z:number,range:number,night=0) {
  roofUniforms.night.value=night;
  const proj=roofUniforms.roofProjection.value;
  if(range>=4000 || !Number.isFinite(x+z)) {
    proj.set(0,0,0);
    work=undefined;
    district=undefined;
    return;
  }
  const key=city.detailMap?.revision??city.world?.revision??0;
  if(city!==district || revision!==key) {
    // Incoming tiles change the revision as well as travel. Keep the
    // preceding map visible until replacement if coordinates still agree.
    const point=city.world?.position(0,0);
    if(city!==district || point?.lon!==origin?.lon || point?.lat!==origin?.lat)
      proj.set(0,0,0);
    work=undefined;
    dirty=true;
    origin=point;
    district=city;
    revision=key;
  }
  if(work && Math.max(Math.abs(x-spare.west-span/2),Math.abs(z-spare.north-span/2))>span/2)
    work=undefined;
  if(!work) {
    if(city.pending || (!dirty && Math.abs(x-proj.x)<144 && Math.abs(z-proj.y)<144)) return;
    // Snap to texel boundaries to avoid shimmering across refreshes.
    spare.west=Math.round(x/pitch)*pitch-span/2;
    spare.north=Math.round(z/pitch)*pitch-span/2;
    spare.cells.fill(0);
    work={grid:spare,lots:city.nearby(x,z,span*.78)};
  }
  const {grid,lots}=work;
  const deadline=performance.now()+1.5;
  while(lots.length) {
    const {home,y}=lots.pop()!;
    grid.draw(home,y);
    if(lots.length && lots.length%32===0 && performance.now()>deadline) return;
  }
  buffer.set(grid.cells);
  surface.needsUpdate=true;
  proj.set(grid.west+span/2,grid.north+span/2,1/span);
  dirty=false;
  work=undefined;
}
