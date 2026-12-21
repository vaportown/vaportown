// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";
import { Disaster, physics, step, structure, type Hazard, type Structure } from "./hazards";
import { ResponseCrews } from "./response";
import { Blocks, masonry } from "./mesh";
import type { LocalWeatherInput } from "@vaportown/seascape/local-weather";
import type { City } from "./blocks";

const labels={quake:"Earthquake",wildfire:"Wildfire",flood:"Storm surge"};
const sequence:Hazard[]=["quake","wildfire","flood"];
export class Events extends T.Group {
  current:Disaster|undefined;
  private effects=new ResponseCrews();
  private bodies=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),64*16);
  private originals=new Map<Structure,T.Mesh<T.BufferGeometry,T.MeshLambertMaterial>>();
  private dummy=new T.Object3D();
  private color=new T.Color();
  private spare=0;
  private incident=0;
  private next=23;
  private ready=false;
  private closed=new Set<number>();
  private request:Hazard|undefined;
  error="";
  weather:LocalWeatherInput|null=null;
  automatic=true;
  speed=1;
  constructor(private city:City, private seed:number) {
    super();
    this.bodies.frustumCulled=false;
    this.bodies.castShadow=true;
    this.bodies.count=0;
    this.effects.visible=false;
    this.add(this.bodies,this.effects);
    void this.prepare();
  }
  private async prepare(){
    try{await physics();this.ready=true;this.error="";}
    catch{this.error="Physics unavailable. Choose an event to retry.";}
  }
  trigger(kind:Hazard){
    if(!this.current) {
      this.request=kind;
      this.error="";
      if(!this.ready) void this.prepare();
    }
  }
  status(){
    if(this.error) return this.error;
    const c=this.current;
    if(!c) return this.request ? "Locating a block" : this.city.retrofits.size ?
      this.city.retrofits.size+" reinforced" : this.automatic?"Events on":"Events off";
    const clearing=c.sites.filter(a=>a.phase==="clearing").length;
    const building=c.sites.filter(a=>a.phase==="building" && a.progress<1).length;
    return labels[c.kind]+" · "+(building || clearing?
      `${clearing} clearing · ${building} rising` : `${c.collapsed} down · ${c.rebuilt} rebuilt`);
  }
  private begin(kind:Hazard,x:number,z:number){
    const city=this.city;
    const lots=city.nearby(x,z,155)
      .filter(l=>l.home.height>2.7 && Math.max(l.home.maxX-l.home.minX,l.home.maxZ-l.home.minZ)<125)
      .sort((a,b)=>Math.hypot(a.home.x-x,a.home.z-z)-Math.hypot(b.home.x-x,b.home.z-z))
      .slice(0,64);
    const choices=lots.map(l=>({lot:l,a:structure(l,this.city.retrofits.has(l.home.id))}))
      .filter(({a})=>a.w>2 && a.d>2);
    if(!choices.length) return false;
    const sites=choices.map(({a})=>a);
    const groundAt=(x:number,z:number)=>city.terrain.height(x,z);
    this.current=new Disaster(kind,x,z,groundAt,sites,this.seed+this.incident++,this.weather);
    this.effects.visible=true;
    const ids=new Set<number>();
    for(const {lot,a} of choices) {
      const geo=new Blocks(),site=city.offices.sites.find(s=>s.id===a.id && s.special);
      if(site) city.offices.emit(geo,site,2);
      else city.emit(geo,lot,2);
      const mesh=new T.Mesh(geo.geometry().translate(-a.x,-a.y,-a.z),masonry());
      mesh.position.set(a.x,a.y,a.z);
      mesh.receiveShadow=mesh.castShadow=true;
      this.originals.set(a,mesh);
      this.add(mesh);
      ids.add(a.id);
      city.missing.add(a.id);
    }
    city.invalidate(ids);
    this.error="";
    return true;
  }
  private finish(){
    const ids=new Set<number>();
    for(const [a,m] of this.originals){
      ids.add(a.id);
      this.city.missing.delete(a.id);
      m.geometry.dispose();m.material.dispose();this.remove(m);
    }
    this.closed.clear();
    this.city.invalidate(ids);
    this.originals.clear();
    this.current!.close();
    this.current=undefined;
    this.bodies.count=0;
    this.effects.visible=false;
    this.next=15;
  }
  reset(){
    if(this.current) this.finish();
    this.request=undefined;
    this.error="";
    this.next=23;
  }
  private renderDamage(c:Disaster) {
    const debris=this.bodies;
    debris.count=0;
    for(const [a,m] of this.originals){
      const failed=a.phase!=="standing";
      if(failed) this.closed.add(a.id);
      if(a.phase==="building" && a.progress===1){
        this.city.retrofits.add(a.id);
        this.closed.delete(a.id);
      }
      m.visible=!failed || a.phase==="building";
      if(m.visible){
        m.rotation.z=failed?0:-a.sway/a.h;
        m.scale.y=failed?Math.max(.015,Math.floor(a.progress*24)/24):1;
        m.material.color.setScalar(failed?1:1-Math.min(.77,a.damage*.42+a.heat*.28));
      }
      const shrink=a.phase==="clearing"?Math.max(.005,1-a.progress):1;
      for(const p of a.parts){
        const pos=p.body.translation(),q=p.body.rotation();
        const obj=this.dummy;
        obj.position.set(pos.x+c.x,pos.y+c.ground,pos.z+c.z);
        obj.quaternion.set(q.x,q.y,q.z,q.w);
        obj.scale.set(p.w*shrink,p.h*shrink,p.d*shrink);
        obj.updateMatrix();
        debris.setColorAt(debris.count,this.color.setHex(a.wall).multiplyScalar(.42));
        debris.setMatrixAt(debris.count++,obj.matrix);
      }
    }
    debris.instanceMatrix.needsUpdate=true;
    if(debris.instanceColor) debris.instanceColor.needsUpdate=true;
    this.effects.update(c);
  }
  update(x:number,z:number,range:number,dt:number,work:number){
    if(!this.ready) return;
    if(!this.current){
      const local=range<1250;
      if(this.automatic && local) this.next-=dt*this.speed;
      if(!this.request && !(this.automatic && local && this.next<=0)) return;
      if(this.city.world && this.city.pending>0) return;
      if(this.city.pending>0 && this.city.nearby(x,z,155).length<10) return;
      const manual=!!this.request;
      const ok=this.begin(this.request??sequence[this.incident%sequence.length]!,x,z);
      this.request=undefined;
      if(!ok){
        this.next=5;
        if(manual) this.error="Move closer to a city block.";
        return;
      }
    }
    const c=this.current!;
    this.spare+=dt*this.speed;
    while(this.spare>=step){
      this.spare-=step;
      c.tick(work);
      if(c.done){
        for(const site of c.sites) if(site.phase==="building") this.city.retrofits.add(site.id);
        this.finish();return;
      }
    }
    this.renderDamage(c);
    this.city.offices.update(x,z,range,this.closed);
  }
}
