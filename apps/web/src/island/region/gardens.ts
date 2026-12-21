// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { hash } from "./districts";
import type { Blocks, Point } from "./mesh";
import type { TerrainSource as Terrain } from "./terrain";
import type { Lot } from "./blocks";
import type { Road } from "./roads";
import { foot } from "./architecture";
import { tree } from "./botany";

// A smooth field across tile boundaries leaves glades between stands. Sample
// separate scales for density and species so neighbouring trees can be related
// without making every large tree a copy of its nearest neighbour.
function patch(x:number,z:number,scale:number,seed:number) {
  x/=scale;z/=scale;
  const i=Math.floor(x),j=Math.floor(z);
  const a=x-i,b=z-j,u=a*a*(3-2*a),v=b*b*(3-2*b);
  return ((1-u)*hash(i,j,seed)+u*hash(i+1,j,seed))*(1-v)
    +((1-u)*hash(i,j+1,seed)+u*hash(i+1,j+1,seed))*v;
}

export function streetTree(b:Blocks,[x,y,z]:Point,seed:number,detail:number,biome?:string) {
  const k=hash(x,z,43);
  tree(b,[x,y,z],5.4+seed*3.4,detail,biome,k,seed*Math.PI*2,true);
}

// Tufts of undergrowth at the edge of clearings. Each blade folds along
// its midrib. Anchor it below the ground to cover small changes of grade.
function tuft(b:Blocks,x:number,y:number,z:number,size:number,dry:boolean) {
  const root:Point=[x,y-.14,z];
  b.leaves=true;
  for(let i=0;i<7;i++){
    const a=size+i*2.4, u=Math.cos(a),v=Math.sin(a);
    const length=size*(.56+i*.088),lift=size*(1.1-i*.11);
    const tip:Point=[x+u*length,y+lift,z+v*length];
    const mid:Point=[x+u*length*.4,y+lift*.73,z+v*length*.4];
    const edge:Point=[mid[0]-v*.18*size,mid[1]-.1*size,mid[2]+u*.18*size];
    b.triangle(root,edge,mid,dry?0x57644b:0x466632);
    b.triangle(mid,edge,tip,dry?0x8d9a72:0x779442);
  }
  b.leaves=false;
}

export function gardens(b:Blocks,x:number,z:number,side:number,terrain:Terrain,
  lots:Lot[],roads:Road[],detail:number,clear:(x:number,z:number)=>boolean,seed:number,biome?:string,
  landUse?:(x:number,z:number)=>string|undefined) {
  if(biome==="polar") return;
  const dry=biome==="arid", mild=biome==="temperate";
  const limit=biome==="boreal"?1850:3550;
  const base=dry?.057:biome==="tropical"?.55:biome==="boreal"?.48:mild?.36:.31;
  // One jittered planting grid at every distance. A change in mesh detail
  // must never move a trunk, change its mature height, or replace its species.
  const n=11;
  for(let i=0;i<n;i++) for(let j=0;j<n;j++){
    const u=x+side*(i+.12+.76*hash(x+i,z+j,seed))/n;
    const v=z+side*(j+.12+.76*hash(x+i,z+j,seed+17))/n;
    const y=terrain.height(u,v);
    if(y<(biome?.8:1.6) || y>=limit) continue;
    // Keep the sightline across the eastern lawn to the Painted Ladies.
    if(!biome && u< -2898 && u> -2980 && Math.abs(v-2638)<35) continue;
    const cover=landUse?.(u,v);
    if(cover==="paved" || cover==="sand" || cover==="farm" || cover==="pitch") continue;
    const park=!biome && (Math.hypot(u+2990,v-2635)<85 ||
      (u< -4900 && u> -9900 && Math.abs(v-3420)<420));
    const forest=cover==="forest";
    const moisture=patch(u,v,78,seed+33);
    const density=forest?.88:park?.49:cover==="grass"?.19:base;
    const scale=Math.min(1,(limit-y)/420);
    const p=(density+(moisture-.5)*(dry&&!forest&&!park?.26:1.18))*scale;
    const draw=hash(u,v,5);
    const shrub=draw>p;
    if(shrub && (detail!==2 || draw>p+.19)) continue;
    if(!clear(u,v)) continue;
    if(lots.some(({home:h})=>u>h.minX-3 && u<h.maxX+3 && v>h.minZ-3 && v<h.maxZ+3)) continue;
    if(roads.some(r=>{
      const w=r.width/2+3;
      if(u<r.x1-w || u>r.x2+w || v<Math.min(r.z1,r.z2)-w || v>Math.max(r.z1,r.z2)+w) return false;
      const p=foot(r,u,v);
      return (u-p.x)**2+(v-p.z)**2<w*w;
    })) continue;
    // A stem on a precipitous cut would emerge sideways or hang in space.
    if(Math.abs(terrain.height(u+3,v)-y)>2.6 || Math.abs(terrain.height(u,v+3)-y)>2.6) continue;
    const size=hash(u,v,91);
    if(shrub){
      tuft(b,u,y,v,.48+size*.63,dry);
      continue;
    }
    const height=(5.7+size*6.8+moisture*3.2)*(forest?1.39:park?1.13:1)*(.55+.45*scale);
    const family=patch(u,v,59,seed+102);
    const k=hash(u,v,seed+773);
    // Keep the small, sheltered trees under dense forest canopies at
    // middle detail. A full stand then costs less than 121 close crowns.
    const level=forest && size<.36 ? Math.min(1,detail) : detail;
    tree(b,[u,y,v],height,level,biome,k<.37?family:hash(u,v,seed+84),k*Math.PI*2);
  }
}
