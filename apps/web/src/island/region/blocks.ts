// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";
import { Blocks, masonry, type Terrace, type RoofSurvey } from "./mesh";
import { salesforce, salesforceHeight, towerSite } from "./skyline";
import { build, reachable, streetDoors } from "./architecture";
import { district, type Style } from "./districts";
import { bridgeSupport } from "./landmarks";
import { bayLantern } from "./lighthouses";
import { BuildingLights, roofBeacons } from "./night-buildings";
import { street } from "./streets";
import { RoadNetwork } from "./road-surface";
import { gardens } from "./gardens";
import { dogRun } from "./park-ground";
import { buildLocal, ecology, localStyle } from "./vernacular";
import type { WorldMap } from "./stream";
import { openAt,type Clock,type Hours } from "./local-time";
import { entrances, entrance } from "./venues";
import { inverse } from "./coordinates";
import { monument, monumentHeight } from "./monuments";
import { manhattan } from "./manhattan";
import { brooklyn } from "./brooklyn";
import { bayCrossings, type Crossing } from "./bridges";
import { distanceSquared, type BuildingsSource as Buildings, type Building } from "./buildings";
import type { Road, RoadsSource as Roads } from "./roads";
import type { TerrainSource as Terrain } from "./terrain";
import { blockSize as side, TreeSurvey } from "./tree-survey";

const cell=(x:number)=>Math.floor(x/side);
const key=(i:number,j:number)=>i*2048+j;
const owns=(i:number,j:number,x:number,z:number)=>cell(x)===i && cell(z)===j;
export interface Lot { hours?:Hours|undefined; home:Building; style:Style; y:number; road:Road|undefined }

interface Tile { mesh:T.Mesh; signs:T.Group; detail:number; lots:Lot[]; terraces:Terrace[] }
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
  readonly lights=new BuildingLights();
  private material:ReturnType<typeof masonry>;
  private spans:Crossing[]=[];
  private decks:Terrace[]|undefined;
  get terraces(){
    if(!this.decks)this.decks=Array.from(this.tiles.values()).flatMap(t=>t.terraces);
    return this.decks;
  }
  private replaced(h:Building){
    if(!this.world && (h.id===687 || bayLantern(h) || bridgeSupport(h.x,h.z)))return true;
    return this.spans.some(c=>c.omit?.(h));
  }
  obstacle(b:Building){
    // Suppressing duplicate architecture must not remove the mapped
    // height from the camera's collision checks.
    if(this.spans.some(c=>c.omit?.(b)))return 0;
    if(!this.world && towerSite(b))return salesforceHeight;
    if(this.detailMap)b=this.detailMap.district.style(b);
    const p=this.world?.position(b.x,b.z)??inverse(b.x,b.z);
    return monumentHeight(b,p.lon,p.lat);
  }
  deck(x:number,z:number,road?:Road){
    for(const crossing of this.spans){
      if(road&&!crossing.suppress(road))continue;
      const y=crossing.height(x,z);
      if(y!==undefined)return y;
    }
  }
  private landings:{x:number;z:number;y:number}[]=[];
  private crossings(){
    this.landings=[];
    for(const {mesh} of this.spans){
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.spans=[];
    if(this.world){
      const p=this.world.position(0,0);
      if(Math.abs(p.lat-40.706)<.65 && Math.abs(p.lon+73.996)<.85)
        this.spans=[brooklyn,manhattan].map(build=>build(this.world!.projection,(x,z)=>{
          const y=this.terrain.height(x,z);
          this.landings.push({x,z,y});
          return y;
        }));
    }else this.spans=bayCrossings(this.roads,this.terrain);
    for(const span of this.spans)this.add(span.mesh);
  }
  private clock:Pick<Clock,"hour"|"weekday">={hour:12,weekday:1};
  private minute=-1;
  setTime(clock:Clock){
    this.clock=clock;
    const minute=clock.weekday*1440+Math.floor(clock.hour*60);
    if(this.minute===minute)return;
    this.minute=minute;
    // Only rebuild a tile if a mapped tenant actually changed state.
    for(const t of this.tiles.values())if(t.detail>0 &&
      t.lots.some(l=>l.hours && l.home.openLight!==Number(openAt(l.hours,clock)))){
      t.detail=-1;
      this.plan="";
    }
  }
  private tiles=new Map<number,Tile>();
  private jobs:{i:number;j:number;detail:number;distance:number}[]=[];
  private plan="";
  constructor(readonly terrain:Terrain,readonly buildings:Buildings,readonly roads:Roads,private seed:number,
    readonly world?:WorldMap,private survey?:RoofSurvey,readonly detailMap=world) {
    super();
    this.material=masonry(survey);
    this.add(this.lights);
    if(!world)this.crossings();
  }
  private trees:TreeSurvey|undefined;
  private loadingTrees=false;
  private retryTrees=0;
  private loadTrees(x:number,z:number,range:number){
    // Only the persistent Bay layer uses these coordinates. Start nearby,
    // keep its procedural canopy during download, then replace tiles in order.
    if(this.world || this.trees || this.loadingTrees || range>=4000 || x< -13000 ||
       x>7500 || z< -7500 || z>13500 || performance.now()<this.retryTrees)return;
    this.loadingTrees=true;
    void TreeSurvey.load().then(survey=>{
      if(!survey)return;
      this.trees=survey;
      this.refresh();
    }).catch(()=>{}).finally(()=>{
      this.retryTrees=performance.now()+60000;
      this.loadingTrees=false;
    });
  }
  get pending() {return this.jobs.length+(this.detailMap?.pending?1:0)+(this.loadingTrees?1:0);}
  refresh(clear=false) {
    this.plan="";
    this.jobs=[];
    // Initial relief is coarse. Refit the approaches only if a streamed
    // elevation tile changed a measured landing under this projection.
    if(clear || this.landings.some(p=>Math.abs(this.terrain.height(p.x,p.z)-p.y)>.05))this.crossings();
    if(clear) {
      this.decks=undefined;
      for(const [k,tile] of this.tiles) {dispose(tile);this.lights.setTile(k);}
      this.tiles.clear();
    }else for(const tile of this.tiles.values()) tile.detail=-1;
  }
  emit(b:Blocks,lot:Lot,detail:number){
    const {home,style,y,road}=lot;
    const {lon,lat}=this.world?.position(home.x,home.z)??inverse(home.x,home.z);
    if(!this.world && towerSite(home))return salesforce(b,home,y,detail);
    if(monument(b,home,y,lon,lat,detail))return;
    roofBeacons(b,home,y);
    if(this.world || home.parts?.length)buildLocal(b,home,y,style,detail,road,lon,lat);
    else build(b,home,y,style,detail,road);
    if(detail && home.height>=3.4){
      streetDoors(b,home,y,road);
      if(home.use && reachable(b,home,road,y))entrance(b,home,y,road);
    }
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
    const local=!this.world && !!this.detailMap;
    b.survey=this.survey;
    b.ground=(x,z)=>terrain.height(x,z);
    if(detail)b.neighbors=footprints;
    const places=detail?this.detailMap?.nearby(x+side/2,z+side/2,side*1.4):undefined;
    const entries=places?.length?entrances(footprints,places):undefined;
    for (let h of footprints) {
      if(!owns(i,j,h.x,h.z) || this.replaced(h)) continue;
      const y=terrain.height(h.x,h.z);
      if(y<=0 && h.height<5) continue;
      if(this.detailMap)h=this.detailMap.district.style(h);
      const venue=entries?.get(h.id);
      const use=venue?.use;
      if(venue?.hours)h={...h,openLight:Number(openAt(venue.hours,this.clock))};
      if(use && use!=="landmark" && use!=="park")h={...h,use};
      if(local && (h.wallColor===undefined || h.roofColor===undefined)){
        const mapped=this.detailMap!.buildings.nearest(h.x,h.z,0);
        if(mapped?.wallColor!==undefined && h.wallColor===undefined)h={...h,wallColor:mapped.wallColor};
        if(mapped?.roofColor!==undefined && h.roofColor===undefined)h={...h,roofColor:mapped.roofColor};
      }
      const p=this.world?.position(h.x,h.z);
      const style=p?localStyle(p.lon,p.lat,h):district(h.x,h.z)?.style??"loft";
      lots.push({home:h,hours:venue?.hours,style,y:Math.max(.7,y),road:detail?this.roads.nearest(h.x,h.z,47):undefined});
    }
    for(const lot of lots)if(detail || lot.home.height>2.6)this.emit(b,lot,detail);
    const clear=(x:number,z:number)=>!this.detailMap?.isWater(x,z) && this.detailMap?.landUse(x,z)!=="sand" &&
      !footprints.some(h=>x>h.minX-1 && x<h.maxX+1 && z>h.minZ-1 && z<h.maxZ+1 && distanceSquared(h,x,z)<1);
    const center=this.world?.position(x+side/2,z+side/2);
    const biome=center && ecology(center.lon,center.lat);
    gardens(b,x,z,side,terrain,lots,roads,detail,clear,this.seed,biome,this.detailMap?.landUse,center,this.trees);
    if(detail && this.detailMap){
      let runs=0;
      for(const p of this.detailMap.parks(x+side/2,z+side/2,side*.71)){
        if(p.kind!=="dog_park" || !owns(i,j,p.x,p.z))continue;
        dogRun(b,p,terrain,detail,this.roads,this.buildings);
        if(++runs===4)break;
      }
    }
    const network=new RoadNetwork(roads,this.roads,[x-48,z-48,x+side+48,z+side+48]);
    for (const road of roads) {
      if(!owns(i,j,(road.x1+road.x2)/2,(road.z1+road.z2)/2)) continue;
      if(this.spans.some(c=>c.suppress(road)))continue;
      street(b,road,terrain,detail,signs,this.roads,clear,network,biome,this.trees);
    }
    const mesh=new T.Mesh(b.geometry(),this.material);
    mesh.castShadow=mesh.receiveShadow=true;
    if(old) dispose(old);
    this.add(mesh,signs);
    this.lights.setTile(k,b.lights);
    this.decks=undefined;
    this.tiles.set(k,{mesh,signs,detail,lots,terraces:b.terraces});
  }
  update(x:number,z:number,range:number) {
    this.loadTrees(x,z,range);
    const a=cell(x),b=cell(z);
    const radius=range<4000 ? (range>900 ? 9 : 7) : 0;
    const detail=range<650?2:range<1250?1:0;
    const plan=[a,b,radius,detail].join("/");
    const arriving=!this.tiles.has(key(a,b));
    if(plan!==this.plan) {
      this.decks=undefined;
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
      for (const [k,t] of this.tiles) if(!keep.has(k)) {dispose(t);this.lights.setTile(k);this.tiles.delete(k);}
    }
    const end=performance.now()+7;
    for(let count=0;this.jobs.length && count<10 && (count<(arriving?9:1) || performance.now()<end);count++){
      const job=this.jobs.shift()!;
      this.tile(job.i,job.j,job.detail);
    }
  }
}
