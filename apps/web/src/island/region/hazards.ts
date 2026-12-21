// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import R from "@dimforge/rapier3d-compat";
import type { Lot } from "./blocks";
import { design, frontage } from "./architecture";
import { hash } from "./districts";
import type { LocalWeatherInput } from "@vaportown/seascape/local-weather";
import type { Incident } from "./response";

export type Hazard = Incident["kind"];
export const step = 1/60;
let init:Promise<void>|undefined;
export const physics = () => init ??= R.init().catch((error:unknown)=>{init=undefined;throw error;});
type Phase="standing"|"falling"|"clearing"|"building";

export function structure(lot:Lot,reinforced=false) {
  const {home,y,style,road}=lot, f=frontage(home,road);
  const {kind,wall}=design(home,style), h=home.height;
  const timber=kind==="victorian" || kind==="cottage";
  const w=f.span*.9,d=f.depth*.9;
  // Effective bulk density includes the voids between floors. Relative
  // capacities are game parameters. This is not a safety assessment.
  const density=timber?105:h>30?240:180;
  const strength=(reinforced?1.45:1)*(timber?.8:h>30?1.35:1)*(.72+.6*hash(home.x,home.z,73));
  return {id:home.id,x:f.cx,z:f.cz,y,h,w,d,wall,u:f.u,v:f.v,density,strength,timber,
    phase:"standing" as Phase,heat:0,progress:0,damage:0,sway:0,speed:0,age:0,impact:0,
    collider:0,parts:[] as {body:R.RigidBody;w:number;h:number;d:number}[]};
}
export type Structure=ReturnType<typeof structure>;

// One fixed-step physics world per active incident. Relative coordinates
// retain contact precision far from the projection origin.
export class Disaster implements Incident {
  readonly sites:Structure[];
  readonly world=new R.World({x:0,y:-9.81,z:0});
  private readonly queue=new R.EventQueue(true);
  private readonly standing=new Map<number,Structure>();
  readonly ground:number;
  readonly radius=155;
  water=-10;
  time=0;
  collapsed=0;
  cascades=0;
  rebuilt=0;
  impacts=0;
  readonly wind:number;
  private readonly wet:number;
  private readonly pairs:{a:Structure;b:Structure;transfer:number}[]=[];
  constructor(readonly kind:Hazard,readonly x:number,readonly z:number,
    readonly groundAt:(x:number,z:number)=>number,sites:Structure[],seed:number,weather?:LocalWeatherInput|null) {
    this.ground=groundAt(x,z);
    // Weather reports the bearing the air comes from. +z points south.
    this.wind=kind==="wildfire" && weather && weather.windSpeedMps>.3 ? (90+weather.windFromDeg)*Math.PI/180 : hash(x,z,seed)*Math.PI*2;
    this.wet=Math.max(weather?.rainAmount??0,weather?.snowAmount??0);
    const advection=weather?Math.min(.38,.035*weather.windSpeedMps):.3;
    this.sites=sites;
    this.world.timestep=step;
    const grid=64, span=640, heights=new Float32Array((grid+1)**2);
    for(let i=0;i<=grid;i++)for(let j=0;j<=grid;j++)
      heights[i*(grid+1)+j]=groundAt(x+(i/grid-.5)*span,z+(j/grid-.5)*span)-this.ground;
    this.world.createCollider(R.ColliderDesc.heightfield(grid,grid,heights,{x:span,y:1,z:span}));
    for(const a of sites){
      const shape=R.ColliderDesc.cuboid(a.w/2,a.h/2,a.d/2)
        .setTranslation(a.x-x,a.y+a.h/2-this.ground,a.z-z)
        .setRotation(this.rotation(a)).setFriction(.75);
      a.collider=this.world.createCollider(shape).handle;
      this.standing.set(a.collider,a);
      if(kind!=="wildfire") continue;
      const dist=Math.hypot(a.x-x,a.z-z);
      a.heat=dist<26 || a===sites[0]?1:0;
      for(const b of sites) {
        if(a===b) continue;
        const dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz);
        const gap=Math.max(0,d-.4*(Math.min(a.w,a.d)+Math.min(b.w,b.d)));
        if(gap>32) continue;
        const downwind=(dx*Math.cos(this.wind)+dz*Math.sin(this.wind))/Math.max(1,d);
        this.pairs.push({a,b,transfer:(.42+advection*downwind)*Math.exp(-.1*gap)*(1-.73*this.wet)});
      }
    }
  }
  private rotation(a:Structure) {
    const t=-Math.atan2(a.v,a.u)/2;
    return {x:0,y:Math.sin(t),z:0,w:Math.cos(t)};
  }
  // Release structural bays as independent massive sections. The tilt
  // and loss of lower support let gravity and the contact solver take over.
  private fail(a:Structure) {
    this.standing.delete(a.collider);
    this.world.removeCollider(this.world.getCollider(a.collider),true);
    this.collapsed++;
    if(a.impact>.05) this.cascades++;
    a.phase="falling";
    a.age=0;
    const rows=Math.min(8,Math.max(2,Math.ceil(a.h/6)));
    const cols=a.w>8?2:1, width=a.w/cols, height=a.h/rows;
    const direction=this.wind+hash(a.x,a.z,87)*1.2-.6;
    const dx=Math.cos(direction),dz=Math.sin(direction);
    for(let row=0;row<rows;row++) for(let col=0;col<cols;col++) {
      const offset=(col+.5)*width-a.w/2;
      const fall=row/rows, tilt=hash(a.x+row,a.z+col,12)-.5;
      const desc=R.RigidBodyDesc.dynamic()
        .setTranslation(a.x-this.x+a.u*offset,a.y-this.ground+(row+.5)*height,a.z-this.z+a.v*offset)
        .setRotation(this.rotation(a)).setCcdEnabled(true)
        .setAngvel({x:dz*.44,y:tilt*.25,z:-dx*.44})
        .setLinvel(dx*(.7+fall*5)+tilt,-1.1-.45*tilt,dz*(.7+fall*5)-tilt);
      const body=this.world.createRigidBody(desc);
      const w=width*.97,h=height*(row===0?.53:.95),d=a.d*.95;
      this.world.createCollider(R.ColliderDesc.cuboid(w/2,h/2,d/2)
        .setDensity(a.density).setFriction(.78).setRestitution(.06)
        .setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(15000),body);
      a.parts.push({body,w,h,d});
    }
  }
  private load(a:Structure) {
    const dist=Math.hypot(a.x-this.x,a.z-this.z);
    const attenuation=Math.max(0,1-dist/this.radius);
    const t=this.time;
    if(this.kind==="quake" && t<9) {
      // Damped first lateral mode driven by a band of ground frequencies.
      const omega=Math.min(26,2*Math.PI/(.12+.021*a.h));
      const acceleration=attenuation*Math.sin(Math.PI*t/9)*(
        8*Math.sin(4*t)+10*Math.sin(11*t)+7*Math.sin(24*t)+4*Math.cos(1.7*t));
      a.speed-=step*(acceleration+.14*omega*a.speed+omega*omega*a.sway);
      a.sway+=a.speed*step;
      const drift=Math.abs(a.sway)/a.h;
      a.damage+=step*Math.max(0,drift-.0018)*195/a.strength;
    } else if(this.kind==="flood") {
      // Integrated hydrostatic pressure per metre of wall, plus loss of
      // bearing capacity as saturated soil is scoured by the current.
      const depth=Math.max(0,this.water-a.y);
      const load=4905*depth*depth;
      const vulnerability=(a.timber?1:.7)*(1-.72*(1-attenuation))/(1+a.h*.012);
      a.damage+=step*(load/560000+.021*depth)*vulnerability/a.strength;
    } else if(this.kind==="wildfire") {
      a.heat=Math.max(0,Math.min(1,a.heat+step*(t>12?-.6:a.heat>.4?.3-.45*this.wet:-.014)));
      a.damage+=step*Math.max(0,a.heat-.34)*(a.timber?.58:.32)/a.strength;
    }
  }
  tick(work=1) {
    if(!Number.isFinite(work) || work<0) work=0;
    this.time+=step;
    if(this.kind==="flood") {
      const pulse=Math.min(1,this.time/5,(17-this.time)/7);
      this.water=pulse>0?this.ground-1.6+(6.6+this.wet)*pulse:-10;
    }
    if(this.time<12) for(const {a,b,transfer} of this.pairs) {
      if(a.heat>.5 && b.phase==="standing")
        b.heat+=step*transfer*a.heat*(b.timber?1:.62);
    }
    for(const a of this.sites) {
      a.age+=step;
      if(a.phase==="standing") {
        this.load(a);
        if(a.damage>=1) this.fail(a);
      } else {
        a.heat=Math.max(0,a.heat-step*.23);
        if(a.phase==="falling") a.progress=Math.min(1,a.age/Math.max(1,Math.sqrt(a.h/4.9)));
        if(a.phase==="falling" && a.age>5 && this.water<a.y+.5){
          a.phase="clearing";a.progress=0;
        } else if(a.phase==="clearing") {
          a.progress=Math.min(1,a.progress+step*work/5);
          if(a.progress>=1) {
            for(const p of a.parts) this.world.removeRigidBody(p.body);
            a.parts=[];
            a.phase="building";a.progress=0;
          }
        } else if(a.phase==="building" && a.progress<1) {
          a.progress=Math.min(1,a.progress+step*work/(5+Math.sqrt(a.h)*.65));
          if(a.progress===1) this.rebuilt++;
        }
      }
    }
    this.world.step(this.queue);
    this.queue.drainContactForceEvents(e=>{
      const site=this.standing.get(e.collider1())??this.standing.get(e.collider2());
      if(!site) return;
      const impulse=e.totalForceMagnitude()*step;
      const mass=site.w*site.d*site.h*site.density;
      // Ignore resting contact below a small velocity change.
      const damage=Math.max(0,impulse/mass-.022)/(.62*site.strength);
      if(damage>0){site.damage+=damage;site.impact+=damage;this.impacts++;}
    });
  }
  get done() {return this.time>18 && this.collapsed===this.rebuilt;}
  close(){this.queue.free();this.world.free();}
}
