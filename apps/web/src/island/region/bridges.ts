// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";
import { type Road, type RoadsSource } from "./roads";
import { type TerrainSource } from "./terrain";
import { type Building } from "./buildings";
import { alignmentMeters, beam } from "./landmarks";
import { Blocks, masonry } from "./mesh";

export interface Crossing {
  mesh:T.Mesh<T.BufferGeometry,T.Material>;
  suppress:(r:Road)=>boolean;
  height:(x:number,z:number)=>number|undefined;
  omit?:(home:Building)=>boolean;
}

// Published navigation clearances in feet and bridge types from BATA:
// https://mtc.ca.gov/operations/programs-projects/bridges
// TIGER supplies the horizontal geometry including the two Richmond forks.
// Profiles, channel stations, and pier spacing are visual estimates.
const surveys=[
  {name:"Dumbarton Bridge",x:26200,z:31200,r:3200,feet:85,channel:.38},
  {name:"San Mateo Bridge",x:17100,z:22700,r:5400,feet:135,channel:.24},
  {name:"Richmond-San Rafael Bridge",x:-3300,z:-15200,r:5200,feet:185,channel:.5},
  {name:"Carquinez Bridge",x:15200,z:-29000,r:1250,feet:148,channel:.56},
  {name:"Benicia-Martinez Bridge",x:24300,z:-26500,r:1500,feet:138,channel:.51},
];
type Station={x:number;z:number};
const linear=(a:number,b:number,t:number)=>a+(b-a)*Math.max(0,Math.min(1,t));
const key=(x:number,z:number)=>x*4*1048576+z*4;

// End each chain at an abutment or fork. A degree-three junction in
// Richmond is two approach ramps meeting one double-deck span.
function routes(roads:Road[],north:boolean){
  type Node=Station & {links:Node[]};
  const nodes=new Map<number,Node>();
  function node(x:number,z:number){
    const k=key(x,z);
    let p=nodes.get(k);
    if(!p)nodes.set(k,p={x,z,links:[]});
    return p;
  }
  for(const r of roads){
    const p=node(r.x1,r.z1),q=node(r.x2,r.z2);
    if(p!==q){p.links.push(q);q.links.push(p);}
  }
  const lines:Node[][]=[];
  for(const a of nodes.values())if(a.links.length!==2)for(const b of a.links){
    let p=a,q=b;
    const points=[a,b];
    while(q.links.length===2 && points.length<=roads.length){
      const next=q.links[q.links[0]===p?1:0]!;
      points.push(next);
      p=q;q=next;
    }
    if(north?q.z<a.z:q.x>a.x)lines.push(points);
  }
  return lines;
}

export function bayCrossings(roads:RoadsSource,terrain:TerrainSource){
  const crossings:Crossing[]=[];
  for(const {name,x,z,r,feet,channel} of surveys){
    const links=roads.query(x-r,z-r,x+r,z+r).filter(link=>link.bridge&&link.name===name);
    const lines=routes(links,feet===148||feet===138);
    // Keep ordinary road rendering if the source is incomplete.
    if(!lines.length||lines.reduce((sum,line)=>sum+line.length-1,0)!==links.length)continue;
    const b=new Blocks();
    const profiles:Array<Crossing["height"]>=[];
    for(const line of lines){
      const start=line[0]!,end=line[line.length-1]!;
      const length=line.slice(1).reduce((s,p,i)=>s+Math.hypot(p.x-line[i]!.x,p.z-line[i]!.z),0);
      const stacked=start.links.length===3 && end.links.length===3;
      const suspension=feet===148&&start.x<15310;
      const truss=stacked || feet===148&&!suspension || feet===138&&start.x<24850;
      const width=stacked?10:feet===185?8:feet===148||feet===138?8.5:6.15;
      const depth=stacked?10:truss?4.4:3;
      const pier=0xb4b1a5,iron=truss?0x72847f:0x899398;
      const base=(p:typeof start)=>p.links.length===3?26:Math.max(1,terrain.height(p.x,p.z))+.21;
      const a=base(start),c=base(end),peak=feet*.3048+depth+1.4;
      const center=length*channel;
      const channels=stacked?[length*.28,length*.72]:[center];
      const reach=feet===135?1430:feet===85?900:stacked?1090:length*.58;
      function grade(s:number){
        const distance=Math.min(...channels.map(k=>Math.abs(s-k)));
        const y=feet===185&&!stacked?26:linear(7,peak,1-(distance/reach)**1.5);
        const ramp=feet===185?1120:feet>=138?length*.49:250;
        // Preserve a tall shore landing even where the approach joins a hill.
        const h=feet>=138&&feet!==185?Math.max(y,peak):y;
        return linear(c,linear(a,h,s/ramp),(length-s)/ramp);
      }
      const {at,pose,height}=alignmentMeters(line,grade);
      profiles.push((x,z)=>height(x,z,width+.8));
      const point=(s:number,w:number,h=0)=>at(s,grade(s)+h,w);
      const count=Math.ceil(length/16);
      const gap=suspension?222:truss?157:feet===135?114:60;
      for(let i=0;i<count;i++){
        const s=i*length/count,t=(i+1)*length/count;
        const strip=(left:number,right:number,h:number,ink:number,end=t)=>
          b.quad(point(s,left,h),point(s,right,h),point(end,right,h),point(end,left,h),ink);
        strip(-width,width,0,0x52565a);
        strip(-width,width,-depth,0x525c5e);
        if(stacked)strip(-width,width,1-depth,0x474f53);
        for(const sign of [-1,1]){
          const w=sign*width;
          strip(.89*w,.917*w,.042,sign<0?0xf2c97b:0xeee8d7);
          strip(.295*w,.323*w,.042,0xe1dfd6,s+4.6);
          b.quad(point(s,w,.86),point(t,w,.86),point(t,w,-1),point(s,w,-1),pier);
          b.quad(point(s,w,.86),point(t,w,.86),point(t,w-sign*.38,.86),point(s,w-sign*.38,.86),0xdddacf);
          if(!stacked)b.quad(point(s,w,-1),point(t,w,-1),point(t,w,-depth),point(s,w,-depth),iron);
          if(truss){
            const trussHeight=(k:number)=>{
              let h=stacked?3:-1;
              for(const channel of channels)
                h=Math.max(h,linear(-1,stacked?47:36,1-Math.abs(Math.abs(k-channel)-gap)/245));
              return h;
            };
            const p=point(s,w,trussHeight(s)),q=point(t,w,trussHeight(t));
            beam(b,p,q,.96,iron);
            beam(b,point(s,w,-depth),point(t,w,-depth),1,iron);
            beam(b,i%2?p:point(s,w,-depth),i%2?point(t,w,-depth):q,.78,iron);
            if(p[1]>grade(s)+6)beam(b,p,point(s,-w,trussHeight(s)),.64,iron);
          }
        }
      }
      function support(s:number){
        const {x,z,u,v}=pose(s);
        const h=grade(s)-depth,bottom=Math.min(h-2,terrain.height(x,z)-3);
        b.box(x,h-1.6,z,3.6,1.7,2*width,pier,u,v);
        for(const d of [-.53,.53])b.box(...at(s,bottom,d*width),3.1,h-bottom-1.4,2.4,pier,u,v);
      }
      const spacing=truss?96:58;
      for(let s=38;s<length-20;s+=spacing)
        if(channels.every(k=>Math.abs(s-k)>gap+26))support(s);
      for(const k of channels)for(const d of [-gap,gap]){
        const s=k+d;
        if(s<=0||s>=length)continue;
        support(s);
        if(suspension){
          for(const edge of [-width,width])beam(b,point(s,edge,-depth),point(s,edge,87),4.1,pier);
          for(const h of [16,81])beam(b,point(s,-width,h),point(s,width,h),4,pier);
        }
      }
      if(suspension)for(const side of [-width,width]){
        const cable=(s:number)=>{
          const t=Math.abs(s-center)/gap;
          return point(s,side,t<=1?7+80*t*t:86*Math.max(0,2-t)**2);
        };
        for(let j=-40;j<40;j++){
          const s=center+gap*j/20;
          beam(b,cable(s),cable(s+gap/20),.78,iron);
          if(j!==-40)beam(b,point(s,side),cable(s),.26,iron);
        }
      }
    }
    const mesh=new T.Mesh(b.geometry(),masonry());
    mesh.castShadow=mesh.receiveShadow=true;
    crossings.push({mesh,suppress:road=>road.bridge&&road.name===name&&Math.abs(road.x1-x)<=r&&Math.abs(road.z1-z)<=r,
      height:(u,v)=>{
        if(Math.abs(u-x)>r||Math.abs(v-z)>r)return;
        for(const profile of profiles){
          const y=profile(u,v);
          if(y!==undefined)return y;
        }
      }});
  }
  return crossings;
}
