// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";
import { deckHeight } from "./landmarks";
import { parseSchedule,type Bus,type Timetable } from "./transit-schedule";
import {VehicleLights,headlight,stoplight} from "./vehicle-lights";
import type { TerrainSource } from "./terrain";

const limit=48;
// Compact destination sign. Each digit is a row of three LED bits.
const glyphs:Record<string,string>={
  0:"75557",1:"26227",2:"71747",3:"71717",4:"55711",5:"74717",6:"74757",7:"71111",8:"75757",9:"75717",
  A:"25755",B:"65656",F:"74644",K:"55655",L:"44447",N:"67755",O:"75557",R:"65655",S:"74717",
  T:"72222",U:"55557",X:"55255",
};
const red=0xd34336, ivory=0xe9e7e0, rubber=0x20252b, glass=0x273c49;
function batch(geometry:T.BufferGeometry,count:number,lit=false){
  const m=new T.InstancedMesh(geometry,lit?new T.MeshBasicMaterial():new T.MeshLambertMaterial(),count);
  m.count=0;
  m.frustumCulled=false;
  m.receiveShadow=m.castShadow=true;
  m.instanceMatrix.setUsage(T.DynamicDrawUsage);
  m.setColorAt(0,new T.Color());
  m.instanceColor!.setUsage(T.DynamicDrawUsage);
  return m;
}

async function schedule(signal:AbortSignal){
  const response=await fetch("/world-data/transit-sf-v1.bin",{signal,redirect:"error",credentials:"omit"});
  if(!response.ok || !response.body)throw Error("Transit schedule unavailable");
  const reader=response.body.pipeThrough(new DecompressionStream("gzip")).getReader();
  const decoder=new TextDecoder("utf-8",{fatal:true});
  let bytes=0,data="";
  for(;;){
    const {value,done}=await reader.read();
    if(done)break;
    bytes+=value.length;
    if(bytes>6000000 || signal.aborted){await reader.cancel();throw Error("Incomplete transit schedule");}
    data+=decoder.decode(value,{stream:true});
  }
  return parseSchedule(data+decoder.decode());
}

export class Transit extends T.Group {
  private body=batch(new T.BoxGeometry(),limit*48);
  private wheels=batch(new T.CylinderGeometry(.5,.5,1,12).rotateX(Math.PI/2),limit*8);
  private lamps=batch(new T.BoxGeometry(),limit*66,true);
  readonly lights=new VehicleLights(limit);
  private dummy=new T.Object3D();
  private color=new T.Color();
  private table?:Timetable;
  private request:AbortController|undefined;
  private retry=0;
  private previous=NaN;
  private elapsed=0;
  private time=0;
  busCount=0;
  description="";
  deck?:(x:number,z:number)=>number|undefined;

  constructor(private terrain:TerrainSource){
    super();
    this.lamps.castShadow=false;
    this.lamps.add(this.lights);
    this.add(this.body,this.wheels,this.lamps);
  }

  stop(){
    this.request?.abort();
    this.request=undefined;
    this.body.count=this.wheels.count=this.lamps.count=this.busCount=0;
    this.lights.begin();
    this.visible=false;
    this.previous=NaN;
    this.description="";
  }

  private load(){
    if(this.request || Date.now()<this.retry)return;
    const ctl=this.request=new AbortController();
    const timer=setTimeout(()=>ctl.abort(),20000);
    this.description="Loading San Francisco bus schedules…";
    return schedule(ctl.signal).then(table=>{
      if(!ctl.signal.aborted && this.request===ctl)this.table=table;
    }).catch(()=>{
      if(this.request===ctl){
        this.retry=Date.now()+60000;
        this.description="Bus schedule unavailable";
      }
    }).finally(()=>{
      clearTimeout(timer);
      if(this.request===ctl)this.request=undefined;
    });
  }

  private draw(bus:Bus,near:boolean,sign:boolean){
    const {u,v,doors}=bus;
    let {x,z}=bus;
    // Route 25 crosses the separately rendered Bay Bridge. The landmark
    // query allows 17 m either side of the 12 m half-deck on the west
    // span. Ease the schedule line inward near the rail, leaving room
    // for the tyres even where the two surveys disagree.
    const bay=bus.label==="25" && deckHeight("Bay Bridge",x,z)!==undefined;
    if(bay){
      for(const side of [-1,1]){
        const supported=(d:number)=>deckHeight("Bay Bridge",x-v*side*d,z+u*side*d)!==undefined;
        if(supported(9))continue;
        let lo=0,hi=9;
        for(let i=0;i<8;i++){
          const mid=(lo+hi)/2;
          if(supported(mid))lo=mid;else hi=mid;
        }
        x+=v*side*(9-lo);z-=u*side*(9-lo);
        break;
      }
    }
    const height=(s:number)=>{
      const a=x+u*s,b=z+v*s;
      if(bay)return deckHeight("Bay Bridge",a,b);
      const deck=this.deck?.(a,b);
      if(deck!==undefined)return deck;
      const ground=this.terrain.height(a,b);
      return ground>0?Math.max(.7,ground)+.21:undefined;
    };
    const f=height(3.6),r=height(-3.6),middle=height(0);
    if(f===undefined || r===undefined || middle===undefined || !Number.isFinite(f+r+middle) ||
      Math.abs(f-r)>3 || Math.abs(middle-(f+r)/2)>.75)return false;
    const grade=(f-r)/7.2;
    const y=Math.max(middle,(f+r)/2),yaw=-Math.atan2(v,u),pitch=Math.atan(grade);
    const box=(s:number,h:number,d:number,length:number,tall:number,width:number,ink:number,mesh=this.body,intensity=1)=>{
      const m=this.dummy;
      m.position.set(x+u*s-v*d,y+h+grade*s,z+v*s+u*d);
      m.rotation.set(0,yaw,pitch,"YZX");
      m.scale.set(length,tall,width);
      m.updateMatrix();
      mesh.setMatrixAt(mesh.count,m.matrix);
      mesh.setColorAt(mesh.count++,this.color.setHex(ink).multiplyScalar(intensity));
    };
    box(0,.97,0,11.7,1.18,2.43,ivory);
    box(0,.58,0,11.73,.32,2.46,red);
    box(0,2.07,0,11.65,1.26,2.41,glass);
    box(0,2.82,0,11.72,.34,2.48,red);
    box(0,3.02,0,11.68,.14,2.44,ivory);
    box(-2.95,3.22,0,3.44,.32,1.92,0xabb2b2);
    box(1.37,3.16,0,1.45,.18,1.42,0xd3d3c5);
    box(5.876,2.76,0,.044,.38,2.15,rubber);
    if(sign){
      const text=bus.label.slice(0,4);
      for(let i=0;i<text.length;i++){
        const rows=glyphs[text[i]!];
        if(!rows)continue;
        for(let j=0;j<5;j++)for(let k=0;k<3;k++)if(Number(rows[j])&(4>>k))
          box(5.911,2.89-j*.064,(text.length-1-i*2)*.188+.09*(1-k),.015,.05,.075,0xf9b854,this.lamps);
      }
    }else box(5.917,2.78,0,.032,.112,1.29,0xf9b854,this.lamps);
    box(5.9,.55,0,.16,.26,2.46,rubber);
    for(const side of [-1,1]){
      for(const axle of [-3.6,3.6]){
        box(axle,.49,1.14*side,.99,.99,.25,rubber,this.wheels);
        if(near)box(axle,.49,1.27*side,.54,.54,.052,0xafaca3,this.wheels);
      }
      box(5.89,.91,.91*side,.09,.21,.39,0xfff0c5,this.lamps);
      const p=this.dummy.position;
      this.lights.glows.addLens(p.x+.07*u,p.y,p.z+.07*v,u,v,1.32,headlight,.89);
      box(-5.88,.94,1.06*side,.08,.34,.2,bus.braking?stoplight:0xcf2617,this.lamps,
        bus.braking?2.36:1-.61*this.lights.level);
      this.lights.glows.addLens(p.x-.07*u,p.y,p.z-.07*v,-u,-v,bus.braking?1.12:.65,
        stoplight,bus.braking?1.13:.5);
      if(near){
        box(5.43,2.45,side*1.36,.15,.34,.19,rubber);
        box(5.42,2.58,side*1.26,.11,.1,.36,rubber);
        for(let i=-5;i<=5;i+=1.68)box(i,2.09,1.211*side,.082,1.12,.047,rubber);
      }
    }
    if(this.lights.visible){
      this.lights.pools.paint(x,y,z,u,v,grade,0,5.98,15,.91,headlight,.29,height);
      if(bus.braking)this.lights.pools.paint(x,y,z,u,v,grade,0,-5.92,-2.45,1.06,stoplight,.22,height);
    }
    if(!near)return true;
    for(const x of [-3.84,-2.16])box(x,3.395,0,1.27,.046,1.47,0x657071);
    box(-5.875,1.93,0,.079,1.43,2.43,ivory);
    box(-5.928,1.75,0,.045,.64,1.82,0x4e5559);
    for(const s of [-1.35,4.94]){
      box(s,1.54,1.24,1.25,2.24,.07,rubber);
      for(const sign of [-1,1])box(s+sign*(doors?.5:.286),1.62,1.293,doors?.205:.492,1.85,.057,0x466473);
    }
    return true;
  }

  update(x:number,z:number,range:number,at:number,night=0,elapsed=at/1000){
    if(!(range<1450 && x> -14000 && x<8000 && z> -2900 && z<14800 && Number.isFinite(at+elapsed))){
      if(this.visible || this.request || this.description)this.stop();
      return;
    }
    if(!this.table)return this.load();
    this.visible=true;
    // The weather clock ticks twice per second. Interpolate from the
    // animation clock and resync on jumps, pauses and forecast changes.
    const dt=Math.max(0,elapsed-this.elapsed);
    const drift=at-(this.time+dt*1000);
    if(!Number.isFinite(this.previous) || Math.abs(at-this.previous)>60000 || (dt>0 && Math.abs(drift)>1250))this.time=at;
    else if(dt>0)this.time+=dt*1000+(at!==this.previous?drift*.18:0);
    this.previous=at;this.elapsed=elapsed;
    const nearby=this.table.around(x,z,Math.min(1000,range*1.3+100),this.time);
    const dist=(b:Bus)=>(b.x-x)**2+(b.z-z)**2;
    nearby.sort((a,b)=>dist(a)-dist(b));
    this.body.count=this.wheels.count=this.lamps.count=0;
    this.lights.begin(night);
    this.lamps.material.color.setScalar(.78+night*.84);
    const shown:Bus[]=[];
    for(const b of nearby){
      if(shown.length>=limit)break;
      if(shown.some(p=>Math.abs((p.x-b.x)*b.v-(p.z-b.z)*b.u)<2.48 &&
        Math.abs((p.x-b.x)*b.u+(p.z-b.z)*b.v)<11.95))continue;
      if(this.draw(b,range<360 && dist(b)<270**2,range<80 && dist(b)<90**2))shown.push(b);
    }
    this.busCount=shown.length;
    this.lights.finish();
    this.description="SF buses · "+(this.table.replay?"Sample week replay":"Schedule estimate")+
      " · "+this.table.first+" – "+this.table.end;
    for(const mesh of [this.body,this.wheels,this.lamps]){
      for(const attr of [mesh.instanceMatrix,mesh.instanceColor!]){
        attr.clearUpdateRanges();
        attr.addUpdateRange(0,mesh.count*attr.itemSize);
        attr.needsUpdate=true;
      }
    }
  }
}
