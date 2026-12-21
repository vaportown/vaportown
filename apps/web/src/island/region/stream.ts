// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Lidar, lidarProvider, lidarZoom } from "./lidar";
import { shoreFraction } from "./shoreline";
import { tangent } from "./coordinates";
import { wrap, type Position } from "./places";
import { overviewTile, surfaces, vectorTile } from "./vectors";
import type { Relief } from "./relief";
import { distanceSquared, type Building, type BuildingsSource } from "./buildings";
import type { Road, RoadsSource } from "./roads";
import {Mobility,nearPaths} from "./mobility";
import type {Clock} from "./local-time";
import { Neighborhoods } from "./neighborhoods";
import type { Venue } from "./venues";
import { foot } from "./architecture";

const rad=Math.PI/180;
const pixel=256;
const cell=(x:number)=>Math.floor(x/pixel);
const key=(i:number,j:number)=>i*8192+j;
type Extent={minX:number;minZ:number;maxX:number;maxZ:number};
type Vector=Awaited<ReturnType<typeof vectorTile>>;
type Address={zoom:number;x:number;y:number;id:string;vector:boolean;wide?:boolean;optional?:boolean;survey?:Lidar;dist:number};
export const mercator=(lat:number)=>.5-Math.asinh(Math.tan(Math.max(-85.05112878,Math.min(85.05112878,lat))*rad))/(2*Math.PI);

// Request only the visible neighborhood. Clip rows at the poles, and wrap
// columns at the date line before computing the cache key.
export function tilesAt(p:Position,zoom:number,radius:number,vector:boolean) {
  if(Math.abs(p.lat)>85.05112878) return [];
  const n=2**zoom, u=n*(.5+wrap(p.lon)/360),v=n*mercator(p.lat);
  const span=Math.min(1.45,radius*n/(40075017*Math.cos(p.lat*rad)));
  const list:Address[]=[];
  for(let i=Math.floor(u-span);i<=Math.floor(u+span);i++)
    for(let y=Math.max(0,Math.floor(v-span));y<=Math.min(n-1,Math.floor(v+span));y++){
      const x=(i+n)%n;
      list.push({zoom,x,y,vector,id:[zoom,x,y].join("/"),dist:Math.hypot(i+.5-u,y+.5-v)});
    }
  return list.sort((a,b)=>a.dist-b.dist);
}

class Index<A> {
  private buckets=new Map<number,A[]>();
  private ids=new Set<number>();
  clear(){this.buckets.clear();this.ids.clear();}
  add(item:A,b:Extent,id?:number){
    if(id!==undefined){
      if(this.ids.has(id)) return;
      this.ids.add(id);
    }
    if(cell(b.maxX)-cell(b.minX)>32 || cell(b.maxZ)-cell(b.minZ)>32) return;
    for(let i=cell(b.minX);i<=cell(b.maxX);i++) for(let j=cell(b.minZ);j<=cell(b.maxZ);j++){
      const k=key(i,j),bucket=this.buckets.get(k);
      if(bucket) bucket.push(item);else this.buckets.set(k,[item]);
    }
  }
  has(x:number,z:number){return this.buckets.has(key(cell(x),cell(z)));}
  query(left:number,top:number,right:number,bottom:number){
    const out=new Set<A>();
    if(!(right>=left && bottom>=top && right-left<=20000 && bottom-top<=20000))return [];
    for(let i=cell(left);i<=cell(right);i++) for(let j=cell(top);j<=cell(bottom);j++)
      for(const item of this.buckets.get(key(i,j))??[]) out.add(item);
    return [...out];
  }
}

// Use the same connected lines for ground shading and planting exclusions.
function channels(ctx:CanvasRenderingContext2D,data:Vector,scale:number,ink:string,
  at:(x:number,z:number)=>{x:number;y:number}){
  ctx.strokeStyle=ink;
  ctx.lineCap=ctx.lineJoin="round";
  for(const {points,width} of data.waterways){
    ctx.lineWidth=width*scale;
    ctx.beginPath();
    for(let k=0;k<points.length;k+=2){
      const {x,y}=at(points[k]!,points[k+1]!);
      if(!k)ctx.moveTo(x,y);else ctx.lineTo(x,y);
    }
    ctx.stroke();
  }
}

// Rasterize the actual shorelines once per tile. Inland lakes stay at the
// surrounding terrain height instead of cutting ravines down to sea level.
function shoreline(data:Vector, tile:Address, origin:ReturnType<typeof tangent>) {
  if(!data.water.length && !data.land.length && !data.waterways.length) return;
  const n=2**tile.zoom, dim=512;
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=dim;
  const ctx=canvas.getContext("2d",{willReadFrequently:true})!;
  // Water gets the last draw and a separate channel. A park surrounding
  // a lake must never override the shoreline or seed trees in the lake.
  function at(east:number,south:number){
    const p=origin.inverse(east,south);
    const x=dim*(.5+wrap(p.lon-((tile.x+.5)/n-.5)*360)*n/360);
    return {x,y:dim*(mercator(p.lat)*n-tile.y)};
  }
  function draw(polygon:number[][],ink:string){
    ctx.fillStyle=ink;
    ctx.beginPath();
    for(const ring of polygon){
      for(let k=0;k<ring.length;k+=2){
        const {x,y}=at(ring[k]!,ring[k+1]!);
        if(!k) ctx.moveTo(x,y);else ctx.lineTo(x,y);
      }
      ctx.closePath();
    }
    ctx.fill("evenodd");
  }
  for(const {surface,rings} of data.land) draw(rings,"rgb("+(surfaces.indexOf(surface)+1)*16+",0,0)");
  if(data.waterways.length){
    const lat=Math.atan(Math.sinh(Math.PI*(1-2*(tile.y+.5)/n)));
    channels(ctx,data,dim*n/(40075017*Math.cos(lat)),"cyan",at);
  }
  for(const polygon of data.water)draw(polygon,data.pools.has(polygon)?"magenta":data.sea.has(polygon)?"blue":"cyan");
  const bytes=ctx.getImageData(0,0,dim,dim).data;
  const mask=new Uint8Array(dim*dim);
  for(let i=0;i<mask.length;i++) if(bytes[4*i+3]!>=128)
    mask[i]=bytes[4*i+2]!>127?(bytes[4*i+1]!>127?254:bytes[4*i]!>127?253:255):Math.round(bytes[4*i]!/16);
  return mask;
}

// This texture supplies both ground color and water coverage. Use a
// shade of water at the edge, since bilinear samples mix both colors.
// Only water has a blue component greater than its red component.
export const surfaceColors={
  grass:"#719146",pitch:"#69864a",forest:"#33562d",paved:"#787670",
  meadow:"#94ae51",scrub:"#728341",wetland:"#688453",mangrove:"#3f6637",
  heath:"#958159",rock:"#ab9986",ice:"#ebebe5",
  vineyard:"#787f34",orchard:"#7a943e",
  sand:"#e4d5ab",farm:"#a4a15c",water:"#226b84",
} as const;

export class WorldMap {
  readonly survey=new Lidar();
  private readonly regional=new Lidar();
  surveyCredit(lon:number,lat:number){
    return this.survey.credit(lon,lat) || this.regional.credit(lon,lat);
  }
  private origin=tangent(0,0);
  private streets=new Index<Road>();
  private overview=new Map<string,Awaited<ReturnType<typeof overviewTile>>>();
  readonly district=new Neighborhoods();
  readonly mobility=new Mobility();
  private venues=new Index<Venue>();
  readonly lighthouses:Venue[]=[];
  private lots=new Index<Building>();
  private vectors=new Map<number,{mask:Uint8Array|undefined;data:Vector}>();
  private inflight=new Map<string,AbortController>();
  private failed=new Map<string,number>();
  private wanted:Address[]=[];
  private plan="";
  private dirty=false;
  private lastChange=0;
  private deadline=0;
  private generation=0;
  chartSpan=0;
  chartVersion=0;
  private surface=0;
  private strand=0;
  readonly landUse=(x:number,z:number)=>{
    this.height(x,z);
    return surfaces[this.surface-1];
  };
  private lastX=NaN;
  private lastZ=NaN;
  private alt=0;
  revision=0;
  // The Bay has a fixed survey projection and local terrain. It only
  // uses detail tiles for places, materials, land cover, and directions.
  constructor(private relief?:Relief){if(!relief)this.origin=tangent(-122.4,37.8);}
  get projection(){return this.origin.project;}
  paths(x:number,z:number,radius:number,clock:Clock){
    const local=this.mobility.paths(x,z,radius,clock);
    if(local.length)return local;
    return nearPaths(Array.from(this.vectors.values()).flatMap(v=>v.data.paths),x,z,radius,clock);
  }
  parks(x:number,z:number,radius:number){
    const local=this.district.nearby(x,z,radius);
    if(!local.length)for(const {data} of this.vectors.values())for(const p of data.parks)
      if((p.x-x)**2+(p.z-z)**2<=radius**2)local.push(p);
    return local;
  }
  nearby(x:number,z:number,radius:number,search=false){
    const local=this.venues.query(x-radius,z-radius,x+radius,z+radius)
      .filter(v=>(search||!v.feature) && (v.x-x)**2+(v.z-z)**2<=radius**2)
      .map(v=>v.name && !v.feature?this.district.schedule(v):v);
    for(const p of this.district.nearby(x,z,radius)){
      const kind=p.kind.replaceAll("_"," ");
      local.push({x:p.x,z:p.z,kind,use:"park",name:p.name||kind[0]!.toUpperCase()+kind.slice(1)});
    }
    return local;
  }
  get pending(){return this.district.pending||this.mobility.pending||this.wanted.some(t=>!t.optional && !t.wide && !this.loaded(t)&&!this.failed.has(t.id));}
  get incomplete(){return this.district.failed||this.mobility.failed||this.wanted.some(t=>!t.optional&&this.failed.has(t.id));}
  get ready(){return this.wanted.filter(t=>t.vector && !t.wide).every(t=>this.loaded(t));}
  retry(){this.district.retry();this.mobility.retry();this.failed.clear();this.plan="";}
  position(x:number,z:number){
    const p=this.origin.inverse(x,z);
    p.lon=wrap(p.lon);
    return p;
  }
  stop(){
    this.generation++;
    this.survey.discard();this.regional.discard();
    this.district.stop();this.mobility.stop();
    this.inflight.forEach(c=>c.abort());
    this.inflight.clear();
    this.wanted=[];
    this.plan="";
  }
  focus(p:Position){
    this.stop();
    this.origin=tangent(p.lon,p.lat);
    this.district.clear();this.mobility.clear();
    this.vectors.clear();
    this.overview.clear();
    this.chartVersion++;
    this.failed.clear();
    this.streets.clear();
    this.lots.clear();
    this.venues.clear();
    this.lighthouses.length=0;
    this.lastX=NaN;
    this.revision++;
  }
  drawWater(context:CanvasRenderingContext2D,west:number,north:number,span:number,wide=false){
    const k=context.canvas.width/span;
    context.setTransform(k,0,0,k,-west*k,-north*k);
    context.clearRect(west,north,span,span);
    if(!wide) for(const {data} of this.vectors.values()) for(const {rings,surface} of data.land){
      context.fillStyle=surfaceColors[surface];
      context.beginPath();
      for(const ring of rings){
        context.moveTo(ring[0]!,ring[1]!);
        for(let i=2;i<ring.length;i+=2) context.lineTo(ring[i]!,ring[i+1]!);
        context.closePath();
      }
      context.fill("evenodd");
    }
    if(!wide)for(const {data} of this.vectors.values())
      channels(context,data,1,surfaceColors.water,(x,z)=>({x,y:z}));
    const tiles:Iterable<{water:number[][][];pools?:Vector["pools"];sea?:Vector["sea"]}>=
      wide?this.overview.values():Array.from(this.vectors.values(),entry=>entry.data);
    for(const data of tiles) for(const polygon of data.water){
      const pool=data.pools?.has(polygon);
      // The Bay's sea and surveyed bathymetry have their own moving
      // surface. Painting the ocean twice would leave a second shore.
      if(!this.relief && data.sea?.has(polygon))continue;
      context.fillStyle=wide?"blue":pool?"#30ccdf":surfaceColors.water;
      context.beginPath();
      for(const ring of polygon){
        context.moveTo(ring[0]!,ring[1]!);
        for(let i=2;i<ring.length;i+=2) context.lineTo(ring[i]!,ring[i+1]!);
        context.closePath();
      }
      if(pool){
        context.lineJoin="round";
        context.lineWidth=1.16;
        context.strokeStyle="#e1d5bd";
        context.stroke();
      }
      context.fill("evenodd");
    }
    if(!wide)return;
    context.strokeStyle="red";
    for(const level of [false,true]){
      context.lineWidth=Math.max(level?17:6,(level?1.55:.75)/k);
      context.beginPath();
      for(const tile of this.overview.values()) for(const r of tile.roads){
        if((r.kind==="arterial"||r.kind==="motorway")!==level)continue;
        context.moveTo(r.x1,r.z1);context.lineTo(r.x2,r.z2);
      }
      context.stroke();
    }
  }
  isPool(x:number,z:number){this.height(x,z);return this.surface===253;}
  isWater(x:number,z:number){this.height(x,z);return this.surface>=253;}
  isSea(x:number,z:number){this.height(x,z);return this.surface===255;}
  private loaded(t:Address){
    if(t.survey)return t.survey.has(t.x,t.y);
    if(t.wide)return this.overview.has(t.id);
    return t.vector ? this.vectors.has(t.x*16384+t.y):this.relief!.has(t.zoom,t.x,t.y);
  }
  private async load(t:Address,controller:AbortController){
    const generation=this.generation;
    try{
      const {signal}=controller;
      if(t.wide){
        const data=await overviewTile(t.zoom,t.x,t.y,this.origin.project,signal);
        if(signal.aborted)return;
        this.overview.set(t.id,data);
        this.chartVersion++;
        return;
      }else if(t.survey){
        await t.survey.load(t.x,t.y,signal);
        return;
      }else if(t.vector){
        const data=await vectorTile(t.zoom,t.x,t.y,this.origin.project,signal);
        if(signal.aborted) return;
        this.vectors.set(t.x*16384+t.y,{data,mask:shoreline(data,t,this.origin)});
        if(this.vectors.size>20){
          const needed=new Set(this.wanted.filter(t=>t.vector && !t.wide).map(t=>t.x*16384+t.y));
          for(const id of this.vectors.keys()) if(!needed.has(id)){this.vectors.delete(id);break;}
          this.streets.clear();
          this.lots.clear();
          this.venues.clear();
          this.lighthouses.length=0;
          for(const entry of this.vectors.values()) this.insert(entry.data);
        }else this.insert(data);
      }else await this.relief!.load(t.zoom,t.x,t.y,signal);
      if(signal.aborted) return;
      this.lastX=NaN;
      this.failed.delete(t.id);
      this.dirty=true;
      this.lastChange=performance.now();
    }catch{
      if(generation===this.generation && this.inflight.get(t.id)===controller)
        this.failed.set(t.id,performance.now()+60000);
    }finally{
      if(this.inflight.get(t.id)===controller) this.inflight.delete(t.id);
    }
  }
  get chartReady(){return this.wanted.every(t=>!t.wide||this.loaded(t));}
  private insert(data:Vector){
    for(const v of data.venues){
      this.venues.add(v,{minX:v.x,maxX:v.x,minZ:v.z,maxZ:v.z});
      if(v.kind==="lighthouse" && !v.inside)this.lighthouses.push(v);
    }
    for(const b of data.buildings) this.lots.add(b,b,b.id);
    for(const r of data.roads) this.streets.add(r,{minX:r.x1,maxX:r.x2,minZ:Math.min(r.z1,r.z2),maxZ:Math.max(r.z1,r.z2)});
  }
  update(x:number,z:number,range:number){
    const now=performance.now();
    const zoom=range<4200?12:range<18000?10:range<60000?8:6;
    const close=range<850, near=range<1800, step=close?65:near?180:300;
    const plan=[Math.round(x/step),Math.round(z/step),zoom,near,close].join("/");
    if(this.plan!==plan){
      this.plan=plan;
      const p=this.position(x,z);
      if(range<4200)for(const layer of [this.district,this.mobility])layer.update(p,this.origin.project,()=>{
        this.dirty=true;
        this.lastChange=performance.now();
      });
      const height=this.relief?tilesAt(p,zoom,Math.max(2450,range*1.3),false):[];
      const detail=range<4200?tilesAt(p,14,this.relief?1970:1100,true):[];
      const wideZoom=Math.max(6,zoom-1);
      this.chartSpan=zoom===12?16384:zoom===10?65536:zoom===8?262144:524288;
      const wide=!this.relief?[]:tilesAt(p,wideZoom,this.chartSpan*.45,true)
        .map(t=>({...t,wide:true,id:"chart/"+t.id}));
      // The highest Terrarium level is a mixed-source global fallback.
      // One-metre surveys cover a smaller area and never block navigation.
      const fine=this.relief && near?tilesAt(p,15,420,false).slice(0,9)
        .map(t=>({...t,optional:true})):[];
      const local=near?lidarProvider(p.lon,p.lat):undefined;
      const provider=close?local:undefined;
      const japan=local==="gsi";
      const changed=near && this.regional.select(japan?"gsi5":"");
      if((close && this.survey.select(provider??"")) || changed){
        this.lastX=NaN;
        this.dirty=true;
      }
      const scans=provider?tilesAt(p,lidarZoom(provider),145,false).slice(0,9)
        .map(t=>({...t,id:provider+"/"+t.id,survey:this.survey,optional:true})):[];
      const japan5=japan?fine.map(t=>({...t,id:"gsi5/"+t.id,survey:this.regional})):[];
      this.wanted=[...height.slice(0,1),...detail,...height.slice(1),...fine,...japan5,...scans,...wide];
      for(const id of this.overview.keys()) if(!wide.some(t=>t.id===id)){
        this.overview.delete(id);
        this.chartVersion++;
      }
      for(const [id,c] of this.inflight) if(!this.wanted.some(t=>t.id===id)){
        this.inflight.delete(id);c.abort();
      }
      for(const id of this.failed.keys()) if(!this.wanted.some(t=>t.id===id)) this.failed.delete(id);
      this.deadline=now+120;
    }
    let surveying=0;
    for(const t of this.wanted)if(t.survey && this.inflight.has(t.id))surveying++;
    if(now>=this.deadline) for(const t of this.wanted){
      if(this.inflight.size>=4) break;
      if(t.survey && surveying>=2)continue;
      if(this.loaded(t) || this.inflight.has(t.id) || now<(this.failed.get(t.id)??0)) continue;
      this.failed.delete(t.id);
      const c=new AbortController();
      this.inflight.set(t.id,c);
      if(t.survey)surveying++;
      const timer=setTimeout(()=>c.abort(),12000);
      void this.load(t,c).finally(()=>clearTimeout(timer));
    }
    // Commit the neighbourhood together. A late survey must not update
    // collisions a frame before it updates roads, buildings, and the ground.
    const regionalUpdate=!surveying && this.regional.publish();
    if(!surveying && (this.survey.publish() || regionalUpdate)){
      this.lastX=NaN;
      this.dirty=true;
      this.lastChange=0;
    }
    if(this.dirty && (!this.pending || now-this.lastChange>180)){
      this.dirty=false;
      this.revision++;
    }
  }
  readonly buildings:BuildingsSource={
    query:(l,t,r,b)=>this.lots.query(l,t,r,b).filter(h=>h.minX<=r&&h.maxX>=l&&h.minZ<=b&&h.maxZ>=t),
    nearest:(x,z,r=45)=>{
      let near:Building|undefined,best=r*r;
      for(const h of this.buildings.query(x-r,z-r,x+r,z+r)){
        const d=distanceSquared(h,x,z);
        if(d<=best){best=d;near=h;}
      }
      return near;
    }
  };
  readonly roads:RoadsSource={
    query:(l,t,r,b)=>this.streets.query(l,t,r,b).filter(q=>{
      if(q.x1>r||q.x2<l||Math.min(q.z1,q.z2)>b||Math.max(q.z1,q.z2)<t) return false;
      if(q.x1===q.x2) return true;
      const slope=(q.z2-q.z1)/(q.x2-q.x1);
      const a=q.z1+Math.max(0,l-q.x1)*slope,c=q.z2+Math.min(0,r-q.x2)*slope;
      return Math.min(a,c)<=b+.001&&Math.max(a,c)>=t-.001;
    }),
    nearest:(x,z,r=100)=>{
      let near:Road|undefined,best=r*r;
      for(const q of this.roads.query(x-r,z-r,x+r,z+r)){
        const p=foot(q,x,z),d=(p.x-x)**2+(p.z-z)**2;
        if(d<=best){best=d;near=q;}
      }
      return near;
    }
  };
  height(x:number,z:number){
    if(x===this.lastX && z===this.lastZ) return this.alt;
    this.lastX=x;this.lastZ=z;
    const {lon,lat}=this.position(x,z);
    let h=this.relief?.height(lon,lat)??0;
    const u=(lon/360+.5)*16384,v=mercator(lat)*16384;
    const i=Math.floor(u),j=Math.floor(v);
    const entry=this.vectors.get(i*16384+j);
    const a=Math.floor((u-i)*512),b=Math.floor((v-j)*512),offset=b*512+a;
    const mask=entry?.mask;
    this.surface=mask?.[offset]??0;
    const dry=this.surface<253 && (entry || h>0);
    if(this.regional.active && dry)h=this.regional.sample(lon,lat,h);
    this.strand=0;
    if(mask && this.relief && surfaces[this.surface-1]==="sand" && h<9){
      const t=shoreFraction(this.vectors,mask,i,j,(u-i)*512,(v-j)*512,lat,this.surface);
      if(t<1){
        // Meet the sea at 4 cm. Feather into inland dunes and leave
        // actual survey relief intact as its tile blends into view.
        this.strand=Math.min(1,4*(1-t))*Math.min(1,(9-h)/3);
        const f=1-(1-t)*(1-t*t)*Math.min(1,(9-h)/3);
        const base=.04+(Math.max(1,h)-.04)*f;
        const y=this.survey.active?this.survey.sample(lon,lat,base):base;
        return this.alt=Math.max(.04+.96*f,y);
      }
    }
    if(this.relief && this.survey.active && dry)
      h=Math.max(1,this.survey.sample(lon,lat,h));
    return this.alt=entry?(this.surface===255?.04:this.surface===254?Math.max(.2,h-.24):Math.max(1,h)):h;
  }
  cover(x:number,z:number){
    this.height(x,z);
    if(this.surface===255)return -1;
    if(surfaces[this.surface-1]==="sand")return 2+this.strand;
    return this.lots.has(x,z)?.78:this.streets.has(x,z)?.24:0;
  }
}
