// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";
import { Blocks, frame, masonry } from "./mesh";
import { build, foot, frontage, rectangle } from "./architecture";
import { density, district, town, hash, type Style } from "./districts";
import { street } from "./streets";
import { gardens } from "./gardens";
import { buildLocal, ecology, localStyle } from "./vernacular";
import type { WorldMap } from "./stream";
import { Offices } from "./sites";
import type { BuildingsSource as Buildings, Building } from "./buildings";
import type { Road, RoadsSource as Roads } from "./roads";
import type { TerrainSource as Terrain } from "./terrain";

const side=224;
const cell=(x:number)=>Math.floor(x/side);
const key=(i:number,j:number)=>i*2048+j;
const owns=(i:number,j:number,x:number,z:number)=>cell(x)===i && cell(z)===j;
export interface Lot { home:Building; style:Style; y:number; road:Road|undefined }

function parcels(roads:Road[],terrain:Terrain,offices:Offices,seed:number,world?:WorldMap) {
  const result:Lot[]=[];
  const used=new Map<number,{x:number;z:number;radius:number}[]>();
  for(const r of roads) {
    if (r.bridge || (r.kind!=="street" && r.kind!=="arterial")) continue;
    const dx=r.x2-r.x1,dz=r.z2-r.z1,len=Math.hypot(dx,dz);
    if (len<23) continue;
    const mx=(r.x1+r.x2)/2,mz=(r.z1+r.z2)/2;
    if(world) {
      // In sparsely mapped residential districts, build infill only where
      // the survey contains no footprints in the surrounding block.
      if(!r.name || r.kind!=="street" || world.buildings.query(mx-100,mz-100,mx+100,mz+100).length) continue;
    }else if (district(mx,mz)) continue;
    const place=world?{style:"apartment" as const}:town(mx,mz);
    if(!place) continue;
    const weight=world?.72:density(mx,mz);
    const core=weight>.85 && place.style==="highrise";
    const pitch=core?34:weight>.74?17:22;
    const count=Math.floor((len-8)/pitch);
    for(let a=0;a<count;a++) for(const s of [-1,1]) {
      const t=(a+.5)/count, u=dx/len*s,v=dz/len*s;
      const set=r.width/2+(core?19:11.5);
      const x=r.x1+dx*t-v*set, z=r.z1+dz*t+u*set;
      const chance=hash(x,z,seed);
      if(chance>weight*1.8 || offices.sites.some(o=>Math.abs(o.home.x-x)<(o.apple?248:54) && Math.abs(o.home.z-z)<(o.apple?248:54))) continue;
      const y=terrain.height(x,z),back=terrain.height(x-v*8,z+u*8);
      if(world?.isWater(x,z) || y<.6 || back<.6 || Math.abs(back-y)>3.5) continue;
      const radius=core?14:7.1;
      if(roads.some(line=>{
        if (line===r || line.kind==="path" || line.kind==="service") return false;
        const margin=line.width/2+radius;
        if(line.x1>x+margin || line.x2<x-margin || Math.min(line.z1,line.z2)>z+margin || Math.max(line.z1,line.z2)<z-margin) return false;
        const p=foot(line,x,z);
        return (p.x-x)**2+(p.z-z)**2<margin**2;
      })) continue;
      const col=Math.floor(x/30),row=Math.floor(z/30);
      let overlap=false;
      for(let i=col-1;i<=col+1;i++) for(let j=row-1;j<=row+1;j++)
        if(used.get(key(i,j))?.some(p=>(p.x-x)**2+(p.z-z)**2<(radius+p.radius)**2)) overlap=true;
      if(overlap) continue;
      const bucket=key(col,row);
      if(!used.has(bucket)) used.set(bucket,[]);
      used.get(bucket)!.push({x,z,radius});
      const style=core?"highrise":weight<.62 || place.style==="highrise"?"cottage":place.style;
      const h=core?15+Math.floor(27*chance**2)*3.3:style==="apartment"||style==="loft"?
        8+Math.floor(chance*4)*3.1:4.6+Math.floor(chance*3)*2.8;
      const id=-10000-Math.floor(hash(x,z,93)*2**43);
      result.push({home:rectangle(id,x,z,core?20:8+chance*3,core?22:11+chance*2,h,u,v),style,y,road:r});
    }
  }
  return result;
}

interface Tile { mesh:T.Mesh; signs:T.Group; detail:number; lots:Lot[] }
function dispose(tile:Tile) {
  tile.mesh.removeFromParent();
  tile.mesh.geometry.dispose();
  tile.signs.traverse(obj=>{
    if(obj instanceof T.Mesh) {
      obj.geometry.dispose();
      obj.material.map?.dispose();
      obj.material.dispose();
    }
  });
  tile.signs.removeFromParent();
}

export class City extends T.Group {
  private material=masonry();
  private tiles=new Map<number,Tile>();
  private jobs:{i:number;j:number;detail:number;distance:number}[]=[];
  private plan="";
  readonly missing=new Set<number>();
  readonly retrofits=new Set<number>();
  readonly offices:Offices;
  constructor(readonly terrain:Terrain,readonly buildings:Buildings,readonly roads:Roads,private seed:number,readonly world?:WorldMap) {
    super();
    this.offices=new Offices(buildings,roads,terrain,!world);
    this.add(this.offices);
  }
  get pending() {return this.jobs.length+(this.world?.pending?1:0);}
  refresh(clear=false) {
    this.plan="";
    this.jobs=[];
    if(clear) {
      for(const tile of this.tiles.values()) dispose(tile);
      this.tiles.clear();
    }else for(const tile of this.tiles.values()) tile.detail=-1;
  }
  emit(b:Blocks,lot:Lot,detail:number){
    const {home,style,y,road}=lot;
    if(this.world) {
      const {lon,lat}=this.world.position(home.x,home.z);
      buildLocal(b,home,y,style,detail,road,lon,lat);
    }else build(b,home,y,style,detail,road);
  }
  nearby(x:number,z:number,radius:number) {
    const lots:Lot[]=[];
    for (const tile of this.tiles.values()) for(const lot of tile.lots)
      if(Math.hypot(lot.home.x-x,lot.home.z-z)<radius) lots.push(lot);
    return lots;
  }
  invalidate(ids:Set<number>) {
    for (const [k,t] of this.tiles) if(t.lots.some(l=>ids.has(l.home.id))) {
      const i=Math.round(k/2048), j=k-i*2048;
      this.tile(i,j,t.detail,t.lots);
    }
  }
  private tile(i:number,j:number,detail:number,cached?:Lot[]) {
    const x=i*side,z=j*side,k=key(i,j),terrain=this.terrain;
    const old=this.tiles.get(k);
    const b=new Blocks(),signs=new T.Group();
    const roads=this.roads.query(x-48,z-48,x+side+48,z+side+48);
    const lots:Lot[]=cached??[];
    if(!cached){
      for (const h of this.buildings.query(x,z,x+side,z+side)) {
        if(!owns(i,j,h.x,h.z) || this.offices.omit.has(h.id)) continue;
        const y=terrain.height(h.x,h.z);
        if(y<=0 && h.height<5) continue;
        const p=this.world?.position(h.x,h.z);
        const style=p?localStyle(p.lon,p.lat,h):this.offices.boards.has(h.id)?"highrise":district(h.x,h.z)?.style??"loft";
        lots.push({home:h,style,y:Math.max(.7,y),road:detail?this.roads.nearest(h.x,h.z,47):undefined});
      }
      if (!lots.length || (!this.world && !district(x+side/2,z+side/2)))
        for(const l of parcels(roads,terrain,this.offices,this.seed,this.world)) if(owns(i,j,l.home.x,l.home.z)) lots.push(l);
      for(const s of this.offices.sites) if(s.special && owns(i,j,s.home.x,s.home.z))
        lots.push({home:s.home,style:"highrise",y:s.ground,road:s.road});
    }
    for(const lot of lots) {
      const {home,y,road}=lot;
      if(this.missing.has(home.id)) continue;
      const special=home.id<0 && home.id>-10000 ? this.offices.sites[-1000-home.id] : undefined;
      if(special) this.offices.emit(b,special,detail);
      else if(detail || home.height>2.6) this.emit(b,lot,detail);
      if(this.retrofits.has(home.id) && !special) {
        const f=frontage(home,road), w=f.width;
        if(w<3) continue;
        const {box,at}=frame(b,f.x,y,f.z,f.u,f.v);
        const h=home.height*.77;
        // External steel end frames mark the sites that the crews hardened.
        for(const s of [-1,1]) {
          box(s*(w/2-.22),-.35,.22,.23,h+.35,.42,0x35555d);
          box(s*(w/2-.22),-.35,.24,.36,1.2,.63,0xebaa56);
          const span=Math.min(1.3,w*.27);
          for(let top=h;top>2;top-=6) {
            const x=s*(w/2-.22);
            b.quad(at(x,top-1.9,.41),at(x,top-1.6,.41),
              at(x-span*s,top,.41),at(x-(span+.22)*s,top,.41),0xd8974a);
          }
        }
        box(0,h,.19,w,.3,.55,0x35555d);
      }
    }
    const sites=this.offices.sites.filter(s=>Math.abs(s.x-x-side/2)<side && Math.abs(s.z-z-side/2)<side);
    const clear=(x:number,z:number)=>!this.world?.isWater(x,z) && !sites.some(s=>{
      const dx=x-s.x,dz=z-s.z,depth=dx*s.nx+dz*s.nz;
      return depth>=-2 && depth<30 && Math.abs(dx*s.nz-dz*s.nx)<12;
    });
    const apple=this.offices.sites.find(s=>s.apple);
    const gardenLots=lots.filter(l=>l.home.id!==apple?.id);
    const center=this.world?.position(x+side/2,z+side/2);
    gardens(b,x,z,side,terrain,gardenLots,roads,detail,(x,z)=>clear(x,z) &&
      (!apple || Math.abs(Math.hypot(x-apple.home.x,z-apple.home.z)-205)>35),this.seed,center && ecology(center.lon,center.lat));
    for (const road of roads) {
      if(!owns(i,j,(road.x1+road.x2)/2,(road.z1+road.z2)/2)) continue;
      if (apple && Math.hypot((road.x1+road.x2)/2-apple.home.x,(road.z1+road.z2)/2-apple.home.z)<232) continue;
      street(b,road,terrain,detail,signs,this.roads,clear);
    }
    const mesh=new T.Mesh(b.geometry(),this.material);
    mesh.castShadow=mesh.receiveShadow=true;
    if(old) dispose(old);
    this.add(mesh,signs);
    this.tiles.set(k,{mesh,signs,detail,lots});
  }
  update(x:number,z:number,range:number) {
    this.offices.update(x,z,range,this.missing);
    const a=cell(x),b=cell(z);
    const radius=range<4000 ? (range>900 ? 9 : 7) : 0;
    const detail=range<650?2:range<1250?1:0;
    const plan=[a,b,radius,detail].join("/");
    const arriving=!this.tiles.has(key(a,b));
    if(plan!==this.plan) {
      this.plan=plan;
      const keep=new Set<number>();
      this.jobs=[];
      if(radius) for(let i=a-radius;i<=a+radius;i++) for(let j=b-radius;j<=b+radius;j++) {
        const distance=Math.hypot(i-a,j-b);
        if(distance>radius+.4) continue;
        const d=distance<=1.5?detail:distance<2.5?Math.min(1,detail):0;
        keep.add(key(i,j));
        if(this.tiles.get(key(i,j))?.detail!==d) this.jobs.push({i,j,detail:d,distance});
      }
      this.jobs.sort((a,b)=>a.distance-b.distance);
      for (const [k,t] of this.tiles) if(!keep.has(k)) {dispose(t);this.tiles.delete(k);}
    }
    const end=performance.now()+7;
    for(let count=0;this.jobs.length && count<10 && (count<(arriving?9:1) || performance.now()<end);count++){
      const job=this.jobs.shift()!;
      this.tile(job.i,job.j,job.detail);
    }
  }
}
