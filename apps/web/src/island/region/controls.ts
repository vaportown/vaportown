// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";
import { distanceSquared, type Building, type BuildingsSource as Buildings } from "./buildings";
import { deckHeight } from "./landmarks";
import type { Road, RoadsSource as Roads } from "./roads";
import type { TerrainSource as Terrain } from "./terrain";

interface Pointer { x: number; y: number; startX: number; startY: number; orbit: boolean; tap: boolean }
interface Leg { x: number; z: number; dx: number; dz: number; remaining: number; road: Road }
const clamp = T.MathUtils.clamp;
const wrap = (a: number) => Math.atan2(Math.sin(a),Math.cos(a));
const keys = new Set(["KeyW","KeyA","KeyS","KeyD","KeyQ","KeyE","ArrowUp","ArrowDown",
  "ArrowLeft","ArrowRight","Equal","Minus","NumpadAdd","NumpadSubtract","Home"]);
const driveable = (r: Road) => r.kind !== "path" && r.kind !== "service";

function leg(x: number,z: number,road: Road,forward: boolean): Leg {
  const dx=(forward ? road.x2 : road.x1)-x, dz=(forward ? road.z2 : road.z1)-z;
  const remaining=Math.hypot(dx,dz);
  return { x,z,dx:dx/(remaining||1),dz:dz/(remaining||1),remaining,road };
}

export class Controls {
  x=0;
  z=0;
  range=1600;
  yaw=0;
  pitch=0.52;
  private orbit=false;
  sites: readonly {home: Building}[]=[];
  private base=0;
  private lift=0;
  private following=false;
  private enabled=true;
  private cruise=false;
  private route?: Leg | undefined;
  private zoom=0;
  private goal?: {x: number; z: number} | undefined;
  private tap?: {x: number; y: number; time: number} | undefined;
  private readonly pointers=new Map<number,Pointer>();
  private readonly held=new Set<string>();
  private readonly events=new AbortController();

  // Preserve the requested framing underneath transient camera clearance.
  // Reusing the previous frame's lifted centre would drift upward on orbit.
  get y() { return this.base+this.lift; }
  set y(value: number) {
    this.base=value;
    this.lift=0;
    this.goal=undefined;
    this.following=false;
    this.zoom=0;
    this.route=undefined;
  }
  followTerrain(){
    this.following=true;
  }
  get active() { return this.enabled; }
  set active(on: boolean) {
    this.enabled=on;
    if (!on) this.cancel();
  }
  get orbiting() { return this.orbit; }
  set orbiting(on: boolean) {
    this.orbit=on;
    if (on) this.cruising=false;
  }
  get cruising() { return this.cruise; }
  set cruising(on: boolean) {
    this.cruise=on;
    this.route=undefined;
    if (on) { this.orbiting=false; this.goal=undefined; this.zoom=0; }
  }

  constructor(private readonly canvas: HTMLCanvasElement, private readonly camera: T.PerspectiveCamera,
    private readonly terrain: Pick<Terrain, "height">, private readonly roads: Roads, private readonly buildings: Buildings, private readonly global=false) {
    const {signal}=this.events;
    const document=canvas.ownerDocument, window=document.defaultView!;
    canvas.style.touchAction="none";
    canvas.addEventListener("contextmenu",e=>{ if (this.active) e.preventDefault(); },{signal});
    canvas.addEventListener("pointerdown",e=>{
      if (!this.active || this.pointers.size>=2 || document.querySelector("dialog[open]")) return;
      this.manual();
      canvas.setPointerCapture(e.pointerId);
      const orbit=e.button===2 || e.shiftKey;
      const x=e.clientX,y=e.clientY;
      this.pointers.set(e.pointerId,{x,y,startX:x,startY:y,orbit,tap:e.button===0 && !orbit});
      if (this.pointers.size>1) {
        this.tap=undefined;
        for (const p of this.pointers.values()) p.tap=false;
      }
    },{signal});
    canvas.addEventListener("pointermove",e=>this.move(e),{signal});
    canvas.addEventListener("pointerup",e=>{
      const p=this.pointers.get(e.pointerId);
      this.pointers.delete(e.pointerId);
      if (p?.tap && Math.hypot(e.clientX-p.startX,e.clientY-p.startY)<5) this.center(e);
    },{signal});
    canvas.addEventListener("lostpointercapture",e=>this.pointers.delete(e.pointerId),{signal});
    canvas.addEventListener("pointercancel",()=>this.cancel(),{signal});
    canvas.addEventListener("wheel",e=>{
      if (!this.active || document.querySelector("dialog[open]")) return;
      e.preventDefault();
      this.manual();
      const pixels=e.deltaY*(e.deltaMode===1 ? 16 : e.deltaMode===2 ? canvas.clientHeight : 1);
      this.zoom=clamp(this.zoom+clamp(pixels*(e.ctrlKey ? 0.009 : 0.0018),-0.6,0.6),-2,2);
    },{passive:false,signal});
    window.addEventListener("keydown",e=>{
      if (!this.active || e.ctrlKey || e.altKey || e.metaKey || e.defaultPrevented || !keys.has(e.code)) return;
      if (document.querySelector("dialog[open]") || document.activeElement?.closest("input,textarea,select,[contenteditable=true]")) return;
      e.preventDefault();
      this.manual();
      if (e.code==="Home") {
        if (!e.repeat) canvas.dispatchEvent(new Event("home"));
      } else this.held.add(e.code);
    },{signal});
    window.addEventListener("keyup",e=>this.held.delete(e.code),{signal});
    window.addEventListener("blur",()=>this.cancel(),{signal});
    document.addEventListener("visibilitychange",()=>this.cancel(),{signal});
  }

  dispose() {
    this.cancel();
    this.events.abort();
  }
  private manual() {
    this.orbiting=false;
    this.cruising=false;
    this.goal=undefined;
  }
  private cancel() {
    this.held.clear();
    for (const id of this.pointers.keys()) {
      if (this.canvas.hasPointerCapture(id)) this.canvas.releasePointerCapture(id);
    }
    this.pointers.clear();
    this.goal=undefined;
    this.tap=undefined;
    this.zoom=0;
  }

  private move(e: PointerEvent) {
    const p=this.pointers.get(e.pointerId);
    if (!p) return;
    const x=e.clientX,y=e.clientY,dx=x-p.x,dy=y-p.y;
    if (p.tap && Math.hypot(x-p.startX,y-p.startY)<5) return;
    p.tap=false;
    if (this.pointers.size===2) {
      const [first,second]=this.pointers.values(), q=(p===first ? second : first)!;
      const d=Math.hypot(p.x-q.x,p.y-q.y), next=Math.hypot(x-q.x,y-q.y);
      if (d>12 && next>12) {
        this.range*=d/next;
        this.yaw+=wrap(Math.atan2(y-q.y,x-q.x)-Math.atan2(p.y-q.y,p.x-q.x));
      }
      this.pitch+=dy*0.0025;
      this.pan(-dx*this.scale()/2,0);
    } else if (p.orbit) {
      this.yaw-=dx*0.005;
      this.pitch+=dy*0.005;
    } else {
      const k=this.scale();
      this.pan(-dx*k,-dy*k/Math.max(0.24,Math.sin(this.elevation())));
    }
    p.x=x;
    p.y=y;
    this.limit();
  }
  private elevation() {
    const mix=this.global?T.MathUtils.smoothstep(this.range,3300,16000):0;
    return this.pitch+(1.49-this.pitch)*mix;
  }
  private scale() {
    return 2*this.range*Math.tan(this.camera.fov*Math.PI/360)/Math.max(1,this.canvas.clientHeight);
  }
  private pan(right: number,back: number) {
    this.x+=right*Math.cos(this.yaw)+back*Math.sin(this.yaw);
    this.z+=back*Math.cos(this.yaw)-right*Math.sin(this.yaw);
    this.following=true;
  }
  private ground(x: number,z: number) {
    if(this.global) return Math.max(0,this.terrain.height(x,z));
    return Math.max(0,this.terrain.height(x,z),deckHeight("Golden Gate Bridge",x,z)??0,deckHeight("Bay Bridge",x,z)??0);
  }
  private center(e: PointerEvent) {
    const rect=this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dx=(e.clientX-rect.left)/rect.width*2-1, dy=1-(e.clientY-rect.top)/rect.height*2;
    const ray=new T.Raycaster();
    ray.setFromCamera(new T.Vector2(dx,dy),this.camera);
    const {origin,direction}=ray.ray;
    if (direction.y>=0) return;
    // Find the first hill in front of the camera before refining the hit.
    const end=Math.min(-origin.y/direction.y+5,this.range*5+200);
    const at=(s:number)=>({x:origin.x+s*direction.x,z:origin.z+s*direction.z});
    const above=(s:number)=>{
      const p=at(s);
      return origin.y+s*direction.y > this.ground(p.x,p.z);
    };
    let a=0;
    for (let i=1;i<=96;i++) {
      let b=end*i/96;
      if (above(b)) {a=b;continue;}
      for (let k=0;k<14;k++) {
        const m=(a+b)/2;
        if (above(m)) a=m; else b=m;
      }
      this.goal=at(b);
      this.following=true;
      const last=this.tap;
      if (last && e.timeStamp-last.time<350 && Math.hypot(e.clientX-last.x,e.clientY-last.y)<24) {
        this.zoom=-0.65;
        this.tap=undefined;
      } else this.tap={x:e.clientX,y:e.clientY,time:e.timeStamp};
      return;
    }
  }
  private limit() {
    this.range=clamp(this.range,14,220_000);
    this.pitch=clamp(this.pitch,0.09,Math.PI/2-0.012);
    this.x=clamp(this.x,-80_000,112_000);
    this.z=clamp(this.z,-104_000,120_000);
  }

  private join() {
    const {x,z,yaw}=this;
    for (const radius of [90,450,2000]) {
      let best=Infinity, route: Leg | undefined;
      for (const r of this.roads.query(x-radius,z-radius,x+radius,z+radius)) {
        if (!driveable(r)) continue;
        const dx=r.x2-r.x1, dz=r.z2-r.z1, d=Math.hypot(dx,dz);
        if (!d) continue;
        const t=clamp(((x-r.x1)*dx+(z-r.z1)*dz)/(d*d),0,1);
        const a=r.x1+t*dx, b=r.z1+t*dz, dot=(-dx*Math.sin(yaw)-dz*Math.cos(yaw))/d;
        const score=Math.hypot(x-a,z-b)+28*(1-Math.abs(dot))-(r.kind==="arterial" ? 8 : 0);
        if (score<best) {
          best=score;
          route=leg(a,b,r,dot>0);
          if (route.remaining<0.1) route=leg(a,b,r,dot<=0);
        }
      }
      if (route) return route;
    }
    return undefined;
  }

  // Follow actual shared nodes. Prefer a continuous street or the gentlest
  // turn. At a cul-de-sac the reverse edge remains a legal way back out.
  private next(prev: Leg) {
    const {x,z}=prev;
    let best=-Infinity, next: Leg | undefined;
    for (const road of this.roads.query(x-1,z-1,x+1,z+1)) {
      if (!driveable(road)) continue;
      const a=Math.hypot(road.x1-x,road.z1-z), b=Math.hypot(road.x2-x,road.z2-z);
      if (Math.min(a,b)>0.51) continue;
      const candidate=leg(x,z,road,a<b);
      if (candidate.remaining<0.1) continue;
      const straight=prev.dx*candidate.dx+prev.dz*candidate.dz;
      const score=straight+(road.name && road.name===prev.road.name ? 0.3 : 0);
      if (score>best) { best=score; next=candidate; }
    }
    return next;
  }
  private glide(dt: number) {
    let path=this.route??this.join();
    let step=dt*(path?.road.kind==="motorway" ? 38 : 19);
    while (path && step>=path.remaining) {
      step-=path.remaining;
      path.x+=path.dx*path.remaining;
      path.z+=path.dz*path.remaining;
      path=this.next(path);
    }
    if (!path) { this.cruising=false; return; }
    path.x+=path.dx*step;
    path.z+=path.dz*step;
    path.remaining-=step;
    this.route=path;
    const t=1-Math.exp(-dt*3);
    this.x+=t*(path.x-this.x);
    this.z+=t*(path.z-this.z);
    this.yaw+=wrap(Math.atan2(-path.dx,-path.dz)-this.yaw)*(1-Math.exp(-dt*1.7));
    this.range+=(145-this.range)*(1-Math.exp(-dt*1.25));
    this.pitch+=(0.43-this.pitch)*(1-Math.exp(-dt*1.25));
    this.following=true;
  }

  private clearance(x: number,z: number) {
    // A chosen office view looks across the street at the first-storey
    // placard. Keep its requested elevation until the user starts moving.
    if (!this.global && !this.following && !this.cruising && !this.orbiting) return Math.max(0,this.terrain.height(x,z))+1.5;
    let floor=this.ground(x,z)+4;
    const margin=this.cruising ? 60 : 12;
    const include=(b: Building)=>{
      if (x<b.minX-margin || z<b.minZ-margin || x>b.maxX+margin || z>b.maxZ+margin) return;
      const d=Math.sqrt(distanceSquared(b,x,z));
      if (d>=margin) return;
      const height=!this.global && b.id===687 ? 259 : b.height;
      const t=clamp((margin-d)/(margin-2),0,1);
      floor=Math.max(floor,this.terrain.height(b.x,b.z)+height*t*t*(3-2*t)+4);
    };
    if ((this.global?0:this.base)+this.range*Math.sin(this.elevation())<670) {
      for (const b of this.buildings.query(x-margin,z-margin,x+margin,z+margin)) include(b);
      for (const site of this.sites) include(site.home);
    }
    return floor;
  }

  update(seconds: number) {
    if (!this.active) return;
    const dt=clamp(seconds,0,0.1);
    if ((this.held.size || this.pointers.size) && this.canvas.ownerDocument.querySelector("dialog[open]")) this.cancel();
    const pressed=(a:string,b:string)=>Number(this.held.has(a)||this.held.has(b));
    const speed=this.range*dt;
    const right=pressed("KeyD","ArrowRight")-pressed("KeyA","ArrowLeft");
    const back=pressed("KeyS","ArrowDown")-pressed("KeyW","ArrowUp");
    if (right || back) this.pan(right*speed,back*speed);
    this.yaw+=dt*(this.orbiting ? 0.085 : 1.4*(Number(this.held.has("KeyE"))-Number(this.held.has("KeyQ"))));
    const zoom=this.zoom*(1-Math.exp(-dt*15));
    this.zoom-=zoom;
    this.range*=Math.exp(zoom+dt*1.6*(pressed("Minus","NumpadSubtract")-pressed("Equal","NumpadAdd")));
    if (this.goal) {
      const t=1-Math.exp(-dt*9);
      this.x+=(this.goal.x-this.x)*t;
      this.z+=(this.goal.z-this.z)*t;
      if (Math.hypot(this.x-this.goal.x,this.z-this.goal.z)<0.05) this.goal=undefined;
    }
    if (this.cruising) this.glide(dt);
    this.limit();
    if (this.following) this.base+=(this.ground(this.x,this.z)+3-this.base)*(1-Math.exp(-dt*6));
    const {range,yaw,camera}=this, pitch=this.elevation();
    const dx=Math.sin(yaw)*range*Math.cos(pitch), dz=Math.cos(yaw)*range*Math.cos(pitch);
    const dy=Math.sin(pitch)*range;
    const minY=this.clearance(this.x+dx,this.z+dz)-this.base-dy;
    this.lift=Math.max(0,minY,this.lift*Math.exp(-dt*2.4));
    camera.position.set(this.x+dx,this.y+dy,this.z+dz);
    camera.lookAt(this.x,this.y,this.z);
    camera.near=Math.max(0.25,range*0.002);
    camera.far=Math.max(18_000,range*3.5);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
}
