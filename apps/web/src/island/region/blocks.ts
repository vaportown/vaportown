// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";
import { Blocks, masonry } from "./mesh";
import { build } from "./architecture";
import { district, type Style } from "./districts";
import { street } from "./streets";
import { RoadNetwork } from "./road-surface";
import { gardens } from "./gardens";
import { buildLocal, ecology, localStyle } from "./vernacular";
import type { WorldMap } from "./stream";
import { Offices } from "./sites";
import { distanceSquared, type BuildingsSource as Buildings, type Building } from "./buildings";
import type { Road, RoadsSource as Roads } from "./roads";
import type { TerrainSource as Terrain } from "./terrain";

const side=224;
const cell=(x:number)=>Math.floor(x/side);
const key=(i:number,j:number)=>i*2048+j;
const owns=(i:number,j:number,x:number,z:number)=>cell(x)===i && cell(z)===j;
export interface Lot { home:Building; style:Style; y:number; road:Road|undefined }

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
  private tile(i:number,j:number,detail:number) {
    const x=i*side,z=j*side,k=key(i,j),terrain=this.terrain;
    const old=this.tiles.get(k);
    const b=new Blocks(),signs=new T.Group();
    const roads=this.roads.query(x-48,z-48,x+side+48,z+side+48);
    const lots:Lot[]=[];
    const footprints=this.buildings.query(x-6,z-6,x+side+6,z+side+6);
    for (const h of footprints) {
      if(!owns(i,j,h.x,h.z) || this.offices.omit.has(h.id)) continue;
      const y=terrain.height(h.x,h.z);
      if(y<=0 && h.height<5) continue;
      const p=this.world?.position(h.x,h.z);
      const style=p?localStyle(p.lon,p.lat,h):this.offices.boards.has(h.id)?"highrise":district(h.x,h.z)?.style??"loft";
      lots.push({home:h,style,y:Math.max(.7,y),road:detail?this.roads.nearest(h.x,h.z,47):undefined});
    }
    for(const s of this.offices.sites) if(s.special && owns(i,j,s.home.x,s.home.z))
      lots.push({home:s.home,style:"highrise",y:s.ground,road:s.road});
    for(const lot of lots) {
      const {home}=lot;
      const special=home.id<0 && home.id>-10000 ? this.offices.sites[-1000-home.id] : undefined;
      if(special) this.offices.emit(b,special,detail);
      else if(detail || home.height>2.6) this.emit(b,lot,detail);
    }
    const sites=this.offices.sites.filter(s=>Math.abs(s.x-x-side/2)<side && Math.abs(s.z-z-side/2)<side);
    const clear=(x:number,z:number)=>!this.world?.isWater(x,z) &&
      !footprints.some(h=>x>h.minX-1 && x<h.maxX+1 && z>h.minZ-1 && z<h.maxZ+1 && distanceSquared(h,x,z)<1) &&
      !sites.some(s=>{
      const dx=x-s.x,dz=z-s.z,depth=dx*s.nx+dz*s.nz;
      return depth>=-2 && depth<30 && Math.abs(dx*s.nz-dz*s.nx)<12;
    });
    const apple=this.offices.sites.find(s=>s.apple);
    const gardenLots=lots.filter(l=>l.home.id!==apple?.id);
    const center=this.world?.position(x+side/2,z+side/2);
    const biome=center && ecology(center.lon,center.lat);
    gardens(b,x,z,side,terrain,gardenLots,roads,detail,(x,z)=>clear(x,z) &&
      (!apple || Math.abs(Math.hypot(x-apple.home.x,z-apple.home.z)-205)>35),this.seed,biome,this.world?.landUse);
    const network=new RoadNetwork(roads,this.roads,[x-48,z-48,x+side+48,z+side+48]);
    for (const road of roads) {
      if(!owns(i,j,(road.x1+road.x2)/2,(road.z1+road.z2)/2)) continue;
      if (apple && Math.hypot((road.x1+road.x2)/2-apple.home.x,(road.z1+road.z2)/2-apple.home.z)<232) continue;
      street(b,road,terrain,detail,signs,this.roads,clear,network,biome);
    }
    const mesh=new T.Mesh(b.geometry(),this.material);
    mesh.castShadow=mesh.receiveShadow=true;
    if(old) dispose(old);
    this.add(mesh,signs);
    this.tiles.set(k,{mesh,signs,detail,lots});
  }
  update(x:number,z:number,range:number) {
    this.offices.update(x,z,range);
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
