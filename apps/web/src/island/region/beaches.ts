// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";
import { oceanBeachProfile, strands } from "./beach-sites";
import { hash } from "./districts";
import { Blocks,frame } from "./mesh";
import { bayTraffic } from "./maritime";
import { MarineModels,type MarineKind } from "./marine-models";
import type { WorldMap } from "./stream";
import type { TerrainSource } from "./terrain";
import type { RoadsSource } from "./roads";
import type { BuildingsSource } from "./buildings";

const {cos,sin,hypot}=Math;
type Shore=Pick<WorldMap,"landUse"|"isSea"|"position">;
type Site={x:number;z:number;u:number;v:number;id:number;kind:string;depth:number};
type Point={x:number;z:number};
const move=(s:Site,a:number,d:number)=>({x:s.x+a*s.u+d*s.v,z:s.z+a*s.v-d*s.u});
const roll=(id:number)=>hash(id,572,317);

// Anchor recreation to a persistent stretch of shoreline. The waterward
// axis is +d. Locate mean water first so tidal motion never re-rolls a site.
export function beachSites(t:TerrainSource,world:Shore|undefined,x:number,z:number){
  const sites:Site[]=[];
  if(!(Math.abs(x)<1e8 && Math.abs(z)<1e8))return sites;
  if(!world){
    for(const [index,s] of strands.entries()){
      const len=hypot(s.a-s.x,s.c-s.z),u=(s.a-s.x)/len,v=(s.c-s.z)/len;
      for(let a=6;a<len-4;a+=11) {
        const id=index*10000+a;
        const site={kind:s.kind,x:s.x+u*a,z:s.z+v*a,u,v,id,depth:0};
        if(hypot(site.x-x,site.z-z)>460)continue;
        let d=-12;
        while(d<14 && t.height(site.x+d*v,site.z-d*u)>.05)d++;
        if(d===-12 || d===14)continue;
        const depth=6+roll(id+1)*(s.width-7);
        sites.push({...site,...move(site,0,d),depth});
      }
    }
    if(x< -8900){
      // Stay on the same numbered transect as the viewer pans. Keep
      // picnics landward of the high-water contour and off the dunes.
      for(let k=Math.floor((z-460)/11);k*11<=z+460;k++){
        const id=30000+k,row=k*11+6*roll(id)-3,p=oceanBeachProfile(row);
        if(!p || hypot(p.x-x,row-z)>460 || Math.abs(t.height(p.x,row))>.1)continue;
        const depth=p.width+11+roll(id+1)**1.6*(Math.min(54,p.berm)-p.width-14);
        sites.push({kind:"surf",x:p.x,z:row,u:0,v:-1,id,depth});
      }
    }
    return sites;
  }
  // Search only when an observed sand cell is present. The salt-water
  // mask excludes deserts, sand traps, reservoirs, and inland quarries.
  const left=Math.floor(x/16),north=Math.floor(z/16);
  for(let i=left-17;i<=left+17;i++)for(let j=north-17;j<=north+17;j++){
    const px=i*16+3+10*hash(i,j,51),pz=j*16+3+10*hash(i,j,29);
    if(world.landUse(px,pz)!=="sand")continue;
    let depth=43,u=0,v=0;
    for(let k=0;k<12;k++){
      const a=cos(k*Math.PI/6),b=sin(k*Math.PI/6);
      for(let d=3;d<depth;d+=3)if(world.isSea(px+d*b,pz-d*a)){
        depth=d;u=a;v=b;break;
      }
    }
    if(depth<6 || depth>42)continue;
    const site={x:px+v*depth,z:pz-u*depth,u,v,depth,id:Math.floor(hash(i,j,723)*1e7),kind:"coast"};
    if(!world.isSea(site.x+v*10,site.z-u*10))continue;
    sites.push(site);
  }
  return sites;
}

const colors=[0xe55440,0x19a9ad,0xf5ad29,0x477ab1,0xf88773,0x5daa6a];
const linen=0xfff1c9, cane=0xa36941;

function picnic(b:Blocks,s:Site,y:number) {
  const {id,u,v}=s,{x,z}=move(s,0,-s.depth);
  const {at,box}=frame(b,x,y,z,u,v);
  const stripe=colors[Math.floor(roll(id+2)*colors.length)]!;
  if(roll(id+3)<.73){
    const r=1.16+roll(id+4)*.45;
    box(-.7,-.38,0,.064,2.77,.064,cane);
    for(let i=0;i<12;i++){
      const edge=(a:number,h:number)=>at(-.7+r*cos(Math.PI*a/6),h,r*sin(Math.PI*a/6));
      const color=i%2?linen:stripe;
      b.triangle(at(-.7,2.44,0),edge(i,1.96),edge(i+1,1.96),color);
      b.quad(edge(i,1.96),edge(i+1,1.96),edge(i+1,1.83),edge(i,1.83),color);
    }
    box(-.7,2.42,0,.11,.09,.11,linen);
  }
  // Recliner with reclining back, stretched canvas, and a seated guest.
  const skin=[0xeeb282,0x95502e,0xb97750,0xf5cb9a][id%4]!;
  const seat=roll(id+10)<.73;
  const lift=seat?.32:.065;
  if(seat){
    for(const a of [.11,.77])for(const d of [-.45,.59])box(a,-.26,d,.06,.59,.06,cane);
    box(.44,.27,.18,.73,.05,1.39,linen);
  }
  const rise=seat?.55:.01;
  for(let i=0;i<5;i++){
    const a=.08+i*.142;
    const color=i%2?stripe:linen;
    b.quad(at(a,lift,-.5),at(a+.142,lift,-.5),at(a+.142,lift,.89),at(a,lift,.89),color);
    b.quad(at(a,lift,-.5),at(a+.142,lift,-.5),at(a+.142,lift+rise,-1.07),at(a,lift+rise,-1.07),color);
  }
  box(.44,lift+.1,-.21,.37,.2,.37,0x314354);
  for(const side of [-1,1]){
    const a=.44+side*.091;
    box(a,lift+.036,.355,.14,.137,.8,skin);
    box(a,lift+.063,.74,.12,.17,.11,skin);
    box(.44+side*.201,lift+.098,-.36,.09,.1,.52,skin);
  }
  box(.44,lift+.12,-.469,.34,.22,.315,stripe);
  box(.44,lift+.137+rise*.52,-.73,.36,.232+rise*.82,.29,stripe);
  box(.44,lift+.14+rise,-.93,.22,.248,.236,skin);
  box(.44,lift+.25+rise,-.95,.24,.082,.24,0x4b302a);
  if(roll(id+5)<.56){
    box(-.83,-.2,.65,.59,.53,.39,stripe);
    box(-.83,.33,.65,.63,.086,.43,linen);
  }
}

type Course={site:Site;kind:MarineKind;depth:number;radius:number;speed:number;width:number};
type Weather={rainAmount?:number;windSpeedMps?:number};
export class Waterfront extends T.Group {
  readonly models=new MarineModels(this,(x,z)=>this.wet({x,z}));
  private readonly fleet;
  private readonly shore=new T.Mesh(new T.BufferGeometry(),new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
  private courses:Course[]=[];
  private sites:Site[]=[];
  private last="";
  private cx=Infinity;
  private cz=Infinity;
  constructor(private terrain:TerrainSource,private roads:RoadsSource,private buildings:BuildingsSource,
    private world?:WorldMap){
    super();
    this.fleet=world?undefined:bayTraffic(terrain);
    this.shore.castShadow=this.shore.receiveShadow=true;
    this.add(this.shore);
  }
  private wet(p:Point){
    return this.world?this.world.isSea(p.x,p.z):this.terrain.height(p.x,p.z)<-1.9;
  }
  private course(site:Site,kind:MarineKind,depth:number,radius:number,width:number,speed:number){
    const r=kind==="swimmer"?2:kind==="kayak"?3:7;
    for(let a=-radius-r;a<=radius+r;a+=r)for(const d of [-width-r,0,width+r])
      if(!this.wet(move(site,a,d+depth)))return;
    this.courses.push({site,kind,depth,radius,width,speed});
  }
  private layout(x:number,z:number,activity:number,waterline:number){
    const b=new Blocks();
    this.sites=[];this.courses=[];
    const centers:Point[]=[];
    for(const site of beachSites(this.terrain,this.world,x,z)){
      const {id,kind}=site;
      if(roll(id+807)>activity)continue;
      const beach=move(site,0,-site.depth);
      const px=beach.x,pz=beach.z,y=this.terrain.height(px,pz);
      if(y>waterline && y<9 && !this.buildings.nearest(px,pz,2.4) && !this.roads.nearest(px,pz,4.1)
         && Math.abs(this.terrain.height(px+1,pz)-this.terrain.height(px-1,pz))<.32
         && Math.abs(this.terrain.height(px,pz+1)-this.terrain.height(px,pz-1))<.33)picnic(b,site,y);
      // Ocean Beach faces the Pacific. Keep its beachgoers ashore.
      if(kind==="surf" || centers.some(p=>hypot(p.x-site.x,p.z-site.z)<9))continue;
      centers.push(site);
      this.sites.push(site);
      if(roll(id+27)<.68)this.course(site,"swimmer",12+roll(id+219)*14,3.6,1.28,.68+roll(id+38)*.44);
      if((kind==="cove" || kind==="field") && !this.courses.some(c=>c.kind==="kayak"&&
        hypot(site.x-c.site.x,site.z-c.site.z)<92))this.course(site,"kayak",55,31,8,1.84);
    }
    // Non-motorized recreation only inside Aquatic Park Cove.
    // https://www.nps.gov/safr/planyourvisit/anchor-permits.htm
    if(!this.world){
      if(hypot(x+5130,z+845)<1500)this.course({x:-5130,z:-845,u:1,v:0,kind:"field",id:855,depth:0},
        "fishing",0,2,.8,.065);
    }else{
      // Isla Verde. Keep powered recreation well offshore of the beach.
      // https://www.discoverpuertorico.com/article/best-beaches-puerto-rico
      const p=this.world.projection(-66.018,18.4476);
      if(hypot(x-p.x,z-p.z)<1400 && Math.abs(this.world.position(x,z).lat-18.4476)<.02){
        this.course({...p,u:1,v:0,id:723,kind:"coast",depth:0},"jetski",0,91,40,8.5);
        this.course({...p,u:1,v:0,id:742,kind:"coast",depth:0},"fishing",102,3,1,.068);
      }
    }
    this.shore.geometry.dispose();
    this.shore.geometry=b.geometry();
    this.shore.visible=this.shore.geometry.getAttribute("position").count>0;
  }
  update(x:number,z:number,range:number,seconds:number,tide:number,night:number,weather:Weather|null|undefined,
    temperature:number|null,revision:number,eye?:Pick<T.Vector3,"x"|"y"|"z">){
    this.visible=range<20000;
    if(!this.visible)return;
    const models=this.models;
    models.begin(seconds,night,eye);
    if(this.fleet)for(const p of this.fleet.update(x,z,range,seconds,tide))
      models.add(p.kind,p.x,p.y,p.z,p.yaw,p.id,p.speed,p.moored);
    const rain=weather?.rainAmount??0,wind=weather?.windSpeedMps??0;
    const active=range<1150 && night<.44 && rain<.24 && wind<12 && (temperature??20)>6;
    if(active){
      const activity=(temperature??20)>21?.94:.59;
      // Keep blanket edges above the water, even during spring tides.
      const waterline=Math.max(.85,Math.ceil(tide*2)/2+.35);
      const key=[revision,activity,waterline].join("/");
      if(key!==this.last || hypot(x-this.cx,z-this.cz)>130){
        this.layout(x,z,activity,waterline);this.last=key;this.cx=x;this.cz=z;
      }
      const water=tide+(this.world?.04:0);
      this.shore.visible=this.shore.geometry.getAttribute("position").count>0;
      for(const c of this.courses){
        const {radius,width,speed,kind,site,depth}=c;
        const a=seconds*speed/radius+site.id*1.87;
        const p=move(site,radius*sin(a),depth+width*cos(a));
        const da=radius*cos(a),dd=-width*sin(a);
        const yaw=Math.atan2(site.u*da+site.v*dd,site.v*da-site.u*dd);
        if(this.wet(p))models.add(kind,p.x,water,p.z,yaw,site.id,speed*hypot(da,dd)/radius);
      }
      for(const s of this.sites)if(roll(s.id+9)<.68){
        // Find knee/waist depth as the tide moves. A streamed shore
        // records water extent only, so its depth is an estimate.
        let d=6,y=water-.76;
        if(!this.world){
          let lo=-7,hi=7;
          for(let i=0;i<7;i++){
            d=(lo+hi)/2;
            const p=move(s,0,d);
            y=this.terrain.height(p.x,p.z);
            if(y>water-.76)lo=d;else hi=d;
          }
          if(Math.abs(y-water+.76)>.17)continue;
        }
        const p=move(s,0,d);
        if(this.world && !this.wet(p))continue;
        models.add("wader",p.x,y,p.z,Math.atan2(s.v,-s.u)+.21*sin(seconds*.33+s.id),s.id,0);
      }
    }else this.shore.visible=false;
    models.end();
  }
}
