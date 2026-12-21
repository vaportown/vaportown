// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";
import { offices } from "../office-directory";
import { brand, logo, paintSign } from "../company-art";
import { project } from "./coordinates";
import { campuses } from "./campuses";
import { frontage, foot, rectangle, build } from "./architecture";
import { Blocks, frame } from "./mesh";
import type { TerrainSource as Terrain } from "./terrain";
import { distanceSquared, type BuildingsSource as Buildings } from "./buildings";
import type { RoadsSource as Roads } from "./roads";

export const directory = [...offices,...campuses].map(o => ({
  ...o, ...project(o.lon,o.lat), title:o.name+("status" in o && o.status!=="observed" ? " · "+o.status:""),
}));
export type Office = typeof directory[number];
export type Site = ReturnType<typeof locate>;
function locate(o:Office,buildings:Buildings,roads:Roads,terrain:Terrain) {
  const sf="status" in o || o.name==="Yahoo";
  const surveyed=sf ? buildings.nearest(o.x,o.z,30) : undefined;
  const road=roads.nearest(o.x,o.z,250);
  const yaw=road?Math.atan2(road.z2-road.z1,road.x2-road.x1):0;
  const apple=o.name==="Apple";
  const tower=o.name==="Salesforce";
  const h=tower?326:o.name==="Perplexity"?245:sf && o.name==="Meta"?183:
    o.name==="Databricks"?168:apple?18:surveyed?.height??(sf?35:o.area==="San Jose"?62:19);
  const special=tower || apple || !surveyed || h!==surveyed.height;
  const depth=apple?455:tower?62:sf?29:52;
  // A geocoded entrance can lie at the curb. Keep the entire footprint
  // behind the frontage road, even on downtown's rotated street grid.
  const curb=road && foot(road,o.x,o.z);
  const cross=curb?(o.z-curb.z)*Math.cos(yaw)-(o.x-curb.x)*Math.sin(yaw):0;
  const setback=road && !apple ? (cross<0?-1:1)*Math.max(0,depth/2+road.width/2+2-Math.abs(cross)):0;
  const home=special ? rectangle(-1000-directory.indexOf(o),o.x-Math.sin(yaw)*setback,o.z+Math.cos(yaw)*setback,
    apple?455:tower?62:sf?35:75,depth,h,Math.cos(yaw),Math.sin(yaw)):surveyed;
  const f=frontage(home,road);
  const width=Math.min(20,Math.max(3.2,f.width*.82));
  const ground=terrain.height(home.x,home.z), y=ground+home.height;
  // Attach to the midpoint of a flat quadrant of the tapered tower.
  const nx=apple?0:f.v,nz=apple?1:-f.u;
  const x=apple?o.x:f.x,z=apple?o.z+232:f.z;
  return {o,home,id:home.id,special,surveyed,road,apple,tower,width,x,z,ground,y,nx,nz,yaw};
}

// Check a fan of rays from the physical sign to the opposite sidewalk.
// A setback or courtyard can face another wing of the very same building.
export function approach(s:Site,buildings:Buildings,omit:Set<number>) {
  const yaw=Math.atan2(s.nx,s.nz);
  const nearby=buildings.query(s.x-35,s.z-35,s.x+35,s.z+35)
    .filter(b=>!omit.has(b.id) && b.height>3);
  let best=0,angle=yaw;
  for(const turn of [0,.23,-.23,.5,-.5,.8,-.8]) {
    const theta=yaw+turn;
    for(let d=2;d<=28;d+=.7) {
      const x=s.x+Math.sin(theta)*d,z=s.z+Math.cos(theta)*d;
      if(nearby.some(b=>distanceSquared(b,x,z)<.25)) break;
      const score=d*Math.cos(turn);
      if(score>best){best=score;angle=theta;}
    }
  }
  return {angle,range:Math.min(23,Math.max(14,best-2))};
}

function tower(b:Blocks,s:Site) {
  const {x,z}=s.home;
  const foot=s.ground;
  const levels=[0,23,112,202,258,292,311,324,326], radii=[31,31,30,28,26,24,21,17,14];
  const point=(level:number,j:number):[number,number,number]=>{
    const t=j*Math.PI/16;
    const r=radii[level]!/(Math.cos(t)**4+Math.sin(t)**4)**.25;
    return [x+r*Math.cos(t+s.yaw),foot+levels[level]!,z+r*Math.sin(t+s.yaw)];
  };
  for(let i=0;i<levels.length-1;i++) for(let j=0;j<32;j++) {
    b.quad(point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1),
      i<5?0x92b5ca:0xe2e3dc,3,i<5?Math.round((levels[i+1]!-levels[i]!)/4):0,levels[i]!/4);
    if(i===7) b.triangle(point(8,j),[x,s.y,z],point(8,j+1),0xd2d8de);
  }
}
function ring(b:Blocks,s:Site) {
  const {x,z}=s.home;
  for(let j=0;j<120;j++){
    const a=j*Math.PI/60,u=Math.cos(a),v=Math.sin(a);
    const {box}=frame(b,x-v*205,s.ground,z+u*205,u,v);
    box(0,-2,0,11.1,19,54,0x829ba3,true);
    for(let i=0;i<=4;i++) box(0,i*4.25,0,12.3,.44,59,0xede6d4);
    box(0,17.46,0,10.6,.5,45,0x2c445b);
  }
}

function sign(s:Site) {
  const canvas=document.createElement("canvas");
  canvas.width=768;canvas.height=160;
  const ctx=canvas.getContext("2d")!, texture=new T.CanvasTexture(canvas);
  texture.anisotropy=4;
  texture.colorSpace=T.SRGBColorSpace;
  paintSign(ctx,s.o.name,s.o.title);
  void logo(s.o.name).then(img=>{
    if(img){paintSign(ctx,s.o.name,s.o.title,img);texture.needsUpdate=true;}
  });
  const face=new T.MeshBasicMaterial({map:texture});
  const group=new T.Group(),trim=new T.MeshLambertMaterial({color:brand(s.o.name)});
  const slab=(x:number,y:number,z:number,w:number,h:number,d:number)=>{
    const m=new T.Mesh(new T.BoxGeometry(w,h,d),trim);
    m.position.set(x,y,z);group.add(m);
  };
  const board=(y:number,w:number,offset:number)=>{
    const h=w*80/384;
    slab(0,y,offset-.14,w+.22,h+.22,.24);
    const front=new T.Mesh(new T.PlaneGeometry(w,h),face);
    front.position.set(0,y,offset);group.add(front);
  };
  const w=Math.min(s.width,11),offset=s.apple?2.95:1.64;
  board(4.5,w,offset);
  const canopy=4.5-w*.106-.16;
  slab(0,canopy,0,w+.3,.22,offset*2);
  // Vertical brand fins and glazing tie the sign to the entrance.
  const pane=new T.MeshLambertMaterial({color:0x314351});
  const entry=Math.min(5,w*.86);
  for(const side of [-1,1]){
    const door=new T.Mesh(new T.BoxGeometry(entry/2-.11,canopy,.16),pane);
    door.position.set(side*entry/4,canopy/2,offset-.6);
    group.add(door);
    slab(side*entry*.5,canopy/2,offset-.55,.18,canopy,.4);
    slab(side*.15,1.25,offset-.46,.07,.75,.09);
  }
  if (!s.apple && !s.tower) {
    const top=s.home.height, rw=Math.min(s.width,18);
    const y=top+rw*.108+.45;
    board(y,rw,-1.2);
    for(const i of [-1,1]) slab(i*rw*.33,top+.05,-1.38,.23,1.5,.3);
  } else if(s.tower) {
    board(284,18,-5.1);
    slab(0,281.8,-7.4,18.4,.35,4);
  }
  group.rotation.y=Math.atan2(s.nx,s.nz);
  group.position.set(s.x,s.ground,s.z);
  return group;
}

export class Offices extends T.Group {
  readonly sites: Site[]=[];
  readonly omit=new Set<number>([687]);
  readonly boards=new Map<number,T.Group>();
  constructor(buildings:Buildings,roads:Roads,terrain:Terrain,bay=true) {
    super();
    if(!bay){this.omit.clear();return;}
    for (const o of directory) {
      const s=locate(o,buildings,roads,terrain);
      this.sites.push(s);
      if(s.surveyed && s.special) this.omit.add(s.surveyed.id);
      const {x,z}=s.home;
      if(s.special && !s.apple) for(const b of buildings.query(x-38,z-38,x+38,z+38))
        if (distanceSquared(b,x,z)<(s.tower?30:14)**2 && b.height<80) this.omit.add(b.id);
      const placard=sign(s);
      this.boards.set(s.id,placard);
      this.add(placard);
    }
    for(const s of this.sites) if(!s.special) this.omit.delete(s.id);
  }
  emit(b:Blocks,s:Site,detail:number) {
    if(s.tower) tower(b,s);
    else if(s.apple) ring(b,s);
    else build(b,s.home,s.ground,"highrise",detail,s.road);
  }
  update(x:number,z:number,range:number,missing:Set<number>) {
    for(const s of this.sites) {
      this.boards.get(s.id)!.visible=!missing.has(s.id) && range<1800 && Math.hypot(x-s.x,z-s.z)<900;
    }
  }
}
