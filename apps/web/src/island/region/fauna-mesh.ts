// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";
import type { City } from "./blocks";
import { community, forage, locationAt, patch, patchSize, wet, type Trail } from "./fauna";

const {sin,cos}=Math;
const charcoal=0x211e20, cream=0xf0e9d5;
const budget=768;

// All the nearby animals share one vertex stream and a single draw.
// Parts use metres in a body frame with X forward, Y up, and Z lateral.
export class Wildlife extends T.InstancedMesh<T.SphereGeometry,T.MeshLambertMaterial> {
  private readonly model=new T.Matrix4();
  private readonly partTransform=new T.Matrix4();
  private readonly bodyScale=new T.Vector3();
  private readonly color=new T.Color();
  private readonly sites=new Map<number,Trail|null>();
  private column=NaN;
  private row=NaN;
  private dark=false;
  constructor(){
    super(new T.SphereGeometry(1,8,6),new T.MeshLambertMaterial(),budget);
    this.frustumCulled=false;
    this.castShadow=this.receiveShadow=true;
    this.count=0;
    this.setColorAt(0,this.color);
    this.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.instanceColor!.setUsage(T.DynamicDrawUsage);
  }

  reset(){
    this.column=NaN;
    this.sites.clear();
  }

  update(city:City,x:number,z:number,range:number,time:number,seed:number,night:number,tide:number,storm:number){
    this.count=0;
    this.visible=false;
    if(range>315 || storm>.76 || !Number.isFinite(x+z+range+time+night+tide) ||
      !city.buildings || !city.roads || !community(locationAt(city,x,z)))return;
    const column=Math.round(x/patchSize),row=Math.round(z/patchSize),dark=night>.5;
    if(!city.pending && (!city.world || city.world.ready) &&
       (column!==this.column || row!==this.row || dark!==this.dark)){
      if(dark!==this.dark)this.reset();
      const next=new Map<number,Trail|null>();
      for(let i=column-3;i<=column+3;i++)for(let j=row-3;j<=row+3;j++){
        const id=i*16384+j;
        const last=this.sites.get(id);
        next.set(id,last!==undefined?last:patch(city,i,j,seed,dark)??null);
      }
      this.sites.clear();
      for(const [id,t] of next)this.sites.set(id,t);
      this.column=column;
      this.row=row;
      this.dark=dark;
    }
    if(dark!==this.dark)return;
    for(const t of this.sites.values()){
      if(!t || this.count>budget-32)continue;
      const d=Math.hypot(t.x-x,t.z-z);
      if(d>Math.min(115,1.6*range+29) || (t.kind==="crestedAnole" && d>55))continue;
      const p=forage(t,time);
      let level=city.terrain.height(p.x,p.z);
      if(!Number.isFinite(level) || t.water!==wet(city,p.x,p.z) || (!city.world && !t.water && level<=tide+.04))continue;
      if(t.water){
        if(!city.world)level=tide;
        else if(city.world.isSea(p.x,p.z))level+=tide;
        level+=.02*sin(3*time+t.seed*19);
      }
      this.model.makeRotationY(-p.angle).setPosition(p.x,level,p.z);
      const look=sin(time*1.8+t.seed*13);
      if(t.kind==="littleEgret" || t.water)this.bird(t,look,p.stride,p.pace);
      else if(t.kind==="crestedAnole")this.lizard(look,p.stride,p.pace);
      else this.mammal(t,look,p.stride,p.pace);
    }
    this.visible=this.count>0;
    if(this.visible)for(const attr of [this.instanceMatrix,this.instanceColor!]){
      attr.clearUpdateRanges();
      attr.addUpdateRange(0,this.count*attr.itemSize);
      attr.needsUpdate=true;
    }
  }

  private part(rgb:number,x:number,y:number,z:number,rx:number,ry:number,rz:number,a=0){
    const c=cos(a),s=sin(a);
    this.partTransform.set(c*rx,-s*ry,0,x,s*rx,c*ry,0,y,0,0,rz,z,0,0,0,1).premultiply(this.model);
    this.setMatrixAt(this.count,this.partTransform);
    this.setColorAt(this.count++,this.color.setHex(rgb));
  }

  private mammal(t:Trail,look:number,stride:number,pace:number){
    const tree=t.kind==="graySquirrel",squirrel=t.kind==="groundSquirrel" || tree;
    const fox=t.kind==="redFox",raccoon=t.kind==="raccoon";
    const coat=tree?0x827e71:squirrel?0x987455:fox?0xb95d27:raccoon?0x675f59:0x907456;
    const size=(squirrel?.44:fox?1.18:1)*(.91+.15*t.seed);
    this.model.scale(this.bodyScale.setScalar(size));
    const bound=pace*sin(stride),rise=(squirrel?.17:.26)+.025*pace*cos(2*stride);
    const alert=squirrel?(1-pace)*(.62+.3*look):0;
    const hx=.286-.098*alert,hy=rise+.064+.03*look+.2*alert;
    this.part(coat,0,rise+.084*alert,0,.263,.135,.126,.08+.8*alert);
    this.part(cream,.08,rise-.061+.085*alert,0,.17,.075,.091,.11+.8*alert);
    this.part(coat,hx,hy,0,.12,.112,.109);
    this.part(cream,hx+.094,hy-.02,0,.083,.052,.063,-.16);
    this.part(charcoal,hx+.169,hy-.017,0,.023,.021,.024);
    for(let side=-1;side<=1;side+=2){
      if(!fox && !squirrel)this.part(charcoal,hx+.055,hy,.069*side,.074,.046,.043);
      this.part(charcoal,hx+.092,hy+.022,.079*side,.021,.021,.019);
      this.part(fox?charcoal:coat,hx-.037,hy+.103,.064*side,.047,fox?.095:.054,.035,.26);
      for(let front=-1;front<=1;front+=2){
        const phase=squirrel?front:front*side;
        const lift=.066*Math.max(0,bound*phase)+(front>0?.19*alert:0);
        const h=(rise+.01-lift+(front>0?.17*alert:0))*.5;
        const dx=pace*cos(stride)*phase*.09;
        const knee=front*.154+dx*.44;
        this.part(front<0?coat:charcoal,knee,h+lift,side*.073,front<0?.08:.039,h+.01,.041,dx*3);
        this.part(charcoal,knee+dx*.45+.025,lift+.019,side*.073,.062,.026,.032);
      }
    }
    // Tail motion trails the stride. Tree squirrels curl the plume over
    // their backs, and raccoons have a ringed tail unlike a raccoon dog.
    let x=-.18,y=rise,z=0;
    for(let k=0;k<7;k++){
      const a=tree?1.1+.26*k+.17*look:squirrel?.19+.13*k+.16*look:-.39+.043*k+.06*look;
      const len=squirrel?.089:fox?.073:raccoon?.051:.032;
      const width=(squirrel?.083:fox?.09:.061)*(.75+.23*sin(.72*k));
      const ink=raccoon && k%2===0?charcoal:fox && k>4?cream:coat;
      this.part(ink,x,y,z,len*.7,width,width,-a);
      x-=len*cos(a);y+=len*sin(a);z+=.012*sin(stride*.3-.36*k);
    }
  }

  private lizard(look:number,stride:number,pace:number){
    const green=0x776644,sway=.006*pace*sin(stride);
    this.part(green,0,.023,sway,.042,.014,.014);
    this.part(green,.047,.036,.008*look,.024,.013,.012,.2);
    for(let side=-1;side<=1;side+=2){
      this.part(charcoal,.05,.039,.011*side+.008*look,.003,.003,.003);
      for(let leg=-1;leg<=1;leg+=2){
        const dx=.012*leg*side*pace*cos(stride);
        this.part(green,leg*.023+dx,.012,side*.021,.012,.011,.019);
      }
    }
    for(let i=0;i<8;i++){
      const w=.008-.00086*i;
      this.part(green,-.04-.017*i,.012,.016*sin(stride*.5+i*.47),.014,w,w);
    }
  }

  private bird(t:Trail,look:number,stride:number,pace:number){
    const egret=t.kind==="littleEgret",pelican=t.kind==="brownPelican";
    const plumage=pelican?0x715e55:egret?0xf8faf5:t.kind==="westernGull"?0x515c63:0x9da9ae;
    if(pelican)this.model.scale(this.bodyScale.setScalar(1.83));
    const base=egret?.346:.087;
    this.part(pelican?plumage:cream,0,base,0,.265,.121,.115);
    for(let s=-1;s<=1;s+=2){
      this.part(plumage,-.078,base+.042,s*.082,.207,.073,.048,-.2);
      if(egret){
        const step=pace*sin(stride)*s;
        this.part(charcoal,.035*step,.153,s*.042,.012,.159,.011,-.26*step);
        this.part(0xd2ab40,.064*step+.031,.018,s*.042,.047,.014,.018);
      }
    }
    // The egret folds its neck and reaches forward on a feeding strike.
    const reach=egret?Math.max(0,look)**9:0;
    const headX=.207+.17*reach,headY=base+(egret?.316-.36*reach:.141+.022*look);
    const ax=headX-.12,ay=headY-base;
    this.part(cream,(headX+.12)/2,base+ay/2,0,Math.hypot(ax,ay)*.55,.047,.048,Math.atan2(ay,ax));
    this.part(pelican?0xe6d4ac:cream,headX,headY,0,.083,.068,.067);
    for(let s=-1;s<=1;s+=2)this.part(charcoal,headX+.043,headY+.017,s*.052,.012,.012,.012);
    const bill=egret?.09:pelican?.116:.05;
    this.part(egret?charcoal:0xd7a140,headX+.06+bill,headY-.018-.044*reach,0,bill,egret?.011:.021,.019,-.14-.44*reach);
    if(pelican)this.part(0xbc8356,headX+.158,headY-.052,0,.108,.035,.031,-.05);
  }
}
