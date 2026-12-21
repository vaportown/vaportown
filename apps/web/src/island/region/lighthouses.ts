// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";
import type {Building,BuildingsSource} from "./buildings";
import {project} from "./coordinates";
import {signal,stations,type Station} from "./light-stations";
import {Blocks,type Point} from "./mesh";
import type {WorldMap} from "./stream";
import type {TerrainSource} from "./terrain";

const baySites=stations.filter(s=>s.lon< -122).map(s=>project(s.lon,s.lat));
export function bayLantern(h:Building){
  return h.maxX-h.minX<8 && h.maxZ-h.minZ<8 &&
    baySites.some(p=>(h.x-p.x)**2+(h.z-p.z)**2<3.5**2);
}

const iron=0x253034,stone=0x998c79,white=0xefe7d6;
// One skirt per tier, sharing the terrain and chart coordinate system.
// Leave the lantern open between mullions for correct occlusion at night.
function tower(b:Blocks,x:number,z:number,ground:number,roof:number,station?:Station){
  const style=station?.style??"round",short=style==="house";
  const high=Math.max(roof+3,station?.focal??(roof>ground?roof+5:ground+16),ground+5);
  const base=Math.max(ground,high-(station?.rise??16));
  const sides=short||style==="square"?4:style==="octagon"?8:16;
  function skirt(y:number,h:number,r:number,s:number,color:number,n=sides){
    const at=(i:number,v:number,radius:number):Point=>{
      const a=(i+.5)*2*Math.PI/n;
      return [x+radius*Math.sin(a),v,z+radius*Math.cos(a)];
    };
    for(let i=0;i<n;i++)b.quad(at(i,y,r),at(i+1,y,r),at(i+1,y+h,s),at(i,y+h,s),color);
  }
  const radius=short?5:style==="square"?4:high-base<12?2.35:3.6;
  const upper=short?4.9:style==="square"?3.5:2.05;
  const wall=style==="granite"?0x998c80:style==="iron"?0x954333:style==="square"?0xd8bb89:white;
  const bottom=Math.max(-3,ground-4);
  if(style==="square"){
    // A raised masonry bastion steps up from the fort's lower roof.
    const width=radius*2.45;
    b.box(x,bottom,z,width,base-bottom-.5,width,0xb2936b);
    b.box(x,base-.5,z,width+.44,.5,width+.44,0xd6bf96);
    for(const side of [-1,1]){
      b.box(x,base,z+side*(width/2-.1),width,.63,.31,0xd6bf96);
      b.box(x+side*(width/2-.1),base,z,.31,.63,width,0xd6bf96);
      for(const j of [-1,0,1])b.box(x+j*2.5,base-3.1,z+side*width/2,.48,1.53,.16,iron);
    }
  }else{
    skirt(bottom,base-bottom,radius+Math.min(10,(base-bottom)*.45),radius+.3,stone);
    skirt(base,.15,radius+.3,radius,stone);
  }
  skirt(base,high-base-2,radius,upper,wall);
  for(let h=1.7;h<high-base-3.4;h+=4.2){
    const depth=(radius+(upper-radius)*h/(high-base-2))*Math.cos(Math.PI/sides);
    for(const side of [-1,1]){
      b.box(x,base+h,z+side*depth,.65,1.33,.24,iron);
      b.box(x,base+h-.14,z+side*depth,.91,.16,.38,stone);
    }
  }
  skirt(high-2,.32,upper+.05,2.58,iron);
  skirt(high-1.68,.09,2.58,.02,iron,16);
  skirt(high-1.59,.81,1.31,1.31,iron,12);
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6,u=Math.sin(a),v=Math.cos(a);
    b.box(x+2.28*u,high-1.62,z+2.28*v,.065,.94,.065,iron);
    b.box(x+1.13*u,high-.81,z+1.13*v,.053,1.65,.053,iron);
  }
  skirt(high-.74,.08,2.3,2.3,iron,12);
  skirt(high-.85,.09,1.4,.01,iron,12);
  skirt(high+.78,.13,1.53,1.53,iron,12);
  skirt(high+.91,.85,1.53,.03,iron,12);
  b.box(x,high+1.7,z,.12,.65,.12,iron);
  return high;
}

function glow(){
  const pixels=new Uint8Array(64*64*4);
  for(let i=0;i<4096;i++){
    const d=Math.hypot((i%64)-31.5,Math.floor(i/64)-31.5)/32;
    pixels.set([255,255,255,Math.round(255*Math.min(1,1.8*Math.exp(-d*d*74)+.52*Math.max(0,1-d)**3))],i*4);
  }
  const t=new T.DataTexture(pixels,64,64);
  t.magFilter=t.minFilter=T.LinearFilter;
  t.needsUpdate=true;
  return t;
}
const lens=glow();
type Chart=Pick<WorldMap,"projection"|"position"|"lighthouses"|"revision">;
export class Lighthouses extends T.Group {
  private readonly towers=new T.Mesh(new T.BufferGeometry(),new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
  private readonly lamps=new Map<Station,T.Sprite>();
  private readonly sites:{x:number;z:number;top:number}[]=[];
  private revision=-1;
  private x=Infinity;
  private z=Infinity;
  constructor(private terrain:TerrainSource,private buildings:Pick<BuildingsSource,"nearest">,private chart:Chart){
    super();
    this.towers.castShadow=this.towers.receiveShadow=true;
    this.add(this.towers);
  }
  clearance(x:number,z:number,margin:number){
    let floor=0;
    for(const site of this.sites){
      const d=Math.hypot(x-site.x,z-site.z);
      if(d<margin+6)floor=Math.max(floor,site.top*(1-T.MathUtils.smoothstep(d,6,margin+6)));
    }
    return floor;
  }
  prepare(x:number,z:number){
    if(this.revision===this.chart.revision && (x-this.x)**2+(z-this.z)**2<=500**2)return;
    this.x=x;this.z=z;this.revision=this.chart.revision;
    const p=this.chart.position(x,z),b=new Blocks();
    const used=this.sites;
    used.length=0;
    for(const lamp of this.lamps.values())lamp.visible=false;
    const place=(a:number,c:number,s?:Station)=>{
      if(!Number.isFinite(a+c) || (a-x)**2+(c-z)**2>6000**2 || used.some(u=>(u.x-a)**2+(u.z-c)**2<45**2))return;
      const ground=this.terrain.height(a,c);
      if(!Number.isFinite(ground) || (!s && ground< -2))return;
      const lot=this.buildings.nearest(a,c,0);
      const roof=lot && !(s && s.lon< -122 && bayLantern(lot))?
        Math.max(ground,this.terrain.height(lot.x,lot.z)+lot.height):ground;
      if(!Number.isFinite(roof))return;
      const y=tower(b,a,c,ground,roof,s);
      used.push({x:a,z:c,top:y+2.35});
      if(!s)return;
      let lamp=this.lamps.get(s);
      if(!lamp){
        lamp=new T.Sprite(new T.SpriteMaterial({map:lens,color:s.red?0xff1809:0xfff2d2,
          transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
        this.lamps.set(s,lamp);
        this.add(lamp);
      }
      lamp.position.set(a,y,c);
      lamp.visible=true;
    };
    for(const s of stations){
      if(Math.abs(s.lat-p.lat)>.1 || Math.abs(s.lon-p.lon)>.17)continue;
      const q=this.chart.projection(s.lon,s.lat);
      place(q.x,q.z,s);
    }
    // A mapped landmark alone does not establish an active signal.
    for(const v of this.chart.lighthouses){
      if(used.length>=32)break;
      place(v.x,v.z);
    }
    this.towers.geometry.dispose();
    this.towers.geometry=b.geometry();
    this.towers.visible=used.length>0;
  }
  update(x:number,z:number,range:number,night:number,elapsed:number,eye:T.Vector3){
    this.visible=range<6500;
    if(!this.visible)return;
    this.prepare(x,z);
    for(const [s,lamp] of this.lamps){
      if(!lamp.visible)continue;
      const p=lamp.position,d=p.distanceTo(eye);
      const angle=Math.atan2(p.x-eye.x,eye.z-p.z)*180/Math.PI;
      lamp.material.opacity=night*signal(s,elapsed,angle)*(1-T.MathUtils.smoothstep(d,3800,5400));
      lamp.material.visible=lamp.material.opacity>.001;
      lamp.scale.setScalar(Math.max(8,Math.min(90,d*.048)));
    }
  }
}
