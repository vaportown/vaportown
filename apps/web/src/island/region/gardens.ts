// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { hash } from "./districts";
import type { Blocks, Point } from "./mesh";
import type { TerrainSource as Terrain } from "./terrain";
import type { Lot } from "./blocks";
import type { Road } from "./roads";
import { foot } from "./architecture";
import { brush, mangrove, rainforest, sandyEdge, streetSpecimen, tree, type Grove } from "./botany";
import type { TreeSurvey } from "./tree-survey";
import { humidTropics } from "./vernacular";

// A smooth field across tile boundaries leaves glades between stands. Sample
// separate scales for density and species so neighbouring trees can be related
// without making every large tree a copy of its nearest neighbour.
function patch(x:number,z:number,scale:number,seed:number) {
  x/=scale;z/=scale;
  const i=Math.floor(x),j=Math.floor(z);
  const a=x-i,b=z-j,u=a*a*(3-2*a),v=b*b*(3-2*b);
  return ((1-u)*hash(i,j,seed)+u*hash(i+1,j,seed))*(1-v)
    +((1-u)*hash(i,j+1,seed)+u*hash(i+1,j+1,seed))*v;
}

export function streetTree(b:Blocks,[x,y,z]:Point,seed:number,detail:number,biome?:string) {
  const k=hash(x,z,43);
  tree(b,[x,y,z],5.4+seed*3.4,detail,biome,k,seed*Math.PI*2,true);
}

// Tufts of undergrowth at the edge of clearings. Each blade folds along
// its midrib. Anchor it below the ground to cover small changes of grade.
function tuft(b:Blocks,x:number,y:number,z:number,size:number,dry:boolean,flowers:number,reeds=false) {
  const root:Point=[x,y-.14,z];
  b.leaves=true;
  for(let i=0;i<7;i++){
    const a=size+i*2.4, u=Math.cos(a),v=Math.sin(a);
    const length=size*(reeds?.09+i*.048:.56+i*.088),lift=size*(reeds?1.72-i*.12:1.1-i*.11);
    const tip:Point=[x+u*length,y+lift,z+v*length];
    const mid:Point=[x+u*length*.4,y+lift*.73,z+v*length*.4];
    const edge:Point=[mid[0]-v*.18*size,mid[1]-.1*size,mid[2]+u*.18*size];
    b.triangle(root,edge,mid,dry?0x57644b:0x466632);
    b.triangle(mid,edge,tip,dry?0x8d9a72:0x779442);
    if(reeds && i<4){
      const lobe:Point=[tip[0],tip[1]+.24*size,tip[2]];
      b.triangle(tip,lobe,[tip[0]+u*.07*size,tip[1]+.13*size,tip[2]+v*.07*size],0x8e5431);
    }else if(flowers && i<3){
      const petal:Point=[tip[0]-v*.16*size,tip[1]+.13*size,tip[2]+u*.16*size];
      b.triangle(tip,petal,[tip[0]+u*.2*size,tip[1]+.03*size,tip[2]+v*.2*size],flowers);
      b.triangle(petal,tip,[tip[0]-u*.2*size,tip[1]+.04*size,tip[2]-v*.2*size],flowers);
    }
  }
  b.leaves=false;
}

// Climate remains the first constraint. Narrow the planting palette
// where the atlas has enough location context to distinguish regions.
type Location={lat:number;lon:number};
function grove(center:Location|undefined,biome:string|undefined):Grove|undefined{
  if(!center)return;
  const {lon,lat}=center;
  if(biome==="tropical" && lat>8 && lat<27 && lon> -90 && lon< -58)return "caribbean";
  if(biome!=="temperate")return;
  if(lat>=27 && lat<48 && lon>=103 && lon<148)return "eastAsia";
  if(lat>43 && lat<56 && lon< -120 && lon> -130)return "pacific";
  if(lat>32 && lat<46 && lon> -11 && lon<40)return "mediterranean";
}

function nearRoad(roads:Road[],x:number,z:number){
  return roads.some(r=>{
    const w=r.width/2+3;
    if(x<r.x1-w || x>r.x2+w || z<Math.min(r.z1,r.z2)-w || z>Math.max(r.z1,r.z2)+w) return false;
    const p=foot(r,x,z);
    return (x-p.x)**2+(z-p.z)**2<w*w;
  });
}

export function gardens(b:Blocks,x:number,z:number,side:number,terrain:Terrain,
  lots:Lot[],roads:Road[],detail:number,clear:(x:number,z:number)=>boolean,seed:number,biome?:string,
  landUse?:(x:number,z:number)=>string|undefined,center?:Location,survey?:TreeSurvey) {
  if(biome==="polar") return;
  // The inventory is already screened against the Census road network.
  // Check buildings, beaches and water against the same tile as the gardens.
  if(!biome)survey?.visit(x/side,z/side,(u,v,form,size)=>{
    const y=terrain.height(u,v);
    if(!Number.isFinite(y) || y<=.7 || !clear(u,v) || sandyEdge(u,v) || landUse?.(u,v)==="sand")return;
    const seed=hash(u,v,123);
    // Reserve full branch detail for larger trees in crowded blocks.
    const level=size>0 && size<6?Math.min(detail,1):detail;
    streetSpecimen(b,[u,y,v],form,size,level,seed);
  });
  const dry=biome==="arid", mild=biome==="temperate";
  const regional=grove(center,biome);
  const humid=center && humidTropics(center.lon,center.lat);
  const limit=biome==="boreal"?1850:3550;
  const base=dry?.057:biome==="tropical"?.55:biome==="boreal"?.48:mild?.36:.31;
  // One jittered planting grid at every distance. A change in mesh detail
  // must never move a trunk, change its mature height, or replace its species.
  const n=11;
  for(let i=0;i<n;i++) for(let j=0;j<n;j++){
    let u=x+side*(i+.12+.76*hash(x+i,z+j,seed))/n;
    let v=z+side*(j+.12+.76*hash(x+i,z+j,seed+17))/n;
    const cover=landUse?.(u,v);
    const plot=cover==="vineyard" || cover==="orchard";
    if(plot){
      // Preserve the field boundary. Rows and spacing are inferred.
      u=x+side*(i+.5)/n;v=z+side*(j+.5)/n;
      if(landUse?.(u,v)!==cover)continue;
    }
    const y=terrain.height(u,v);
    if(!Number.isFinite(y) || y<=0 || !biome && sandyEdge(u,v))continue;
    // Keep the sightline across the eastern lawn to the Painted Ladies.
    if(!biome && u< -2898 && u> -2980 && Math.abs(v-2638)<35) continue;
    if(cover==="paved" || cover==="sand" || cover==="farm" || cover==="pitch" ||
      cover==="rock" || cover==="ice") continue;
    const wet=cover==="wetland" || cover==="mangrove";
    const meadow=cover==="meadow",low=cover==="heath" || cover==="scrub";
    const open=meadow || low || wet;
    if(!wet && y<(biome?.8:1.6) || y>=(open?Math.max(limit,3900):limit))continue;
    // The Presidio and Golden Gate Park have more exposed, windswept
    // stands than the sheltered yards and ornamental street plantings.
    // https://www.nps.gov/prsf/planyourvisit/presidio-forest.htm
    const coastal=!biome && ((u< -4900 && u> -9900 && Math.abs(v-3420)<420) ||
      (u< -4360 && u> -7510 && v> -740 && v<690));
    const park=coastal || !biome && Math.hypot(u+2990,v-2635)<85;
    const forest=cover==="forest";
    const moisture=patch(u,v,78,seed+33);
    const jungle=forest && humid && y<2050;
    const density=jungle?.98:forest?.88:park?.49:cover==="grass"?.19:base;
    const scale=Math.min(1,(limit-y)/420);
    const p=(density+(moisture-.5)*(jungle?.21:dry&&!forest&&!park?.26:1.18))*scale;
    const draw=hash(u,v,5);
    const shrub=!open && !plot && draw>p;
    if(shrub && (detail!==2 || draw>p+.19)) continue;
    if(!clear(u,v) || survey?.near(u,v,4)) continue;
    if(lots.some(({home:h})=>u>h.minX-3 && u<h.maxX+3 && v>h.minZ-3 && v<h.maxZ+3)) continue;
    if(nearRoad(roads,u,v))continue;
    // A stem on a precipitous cut would emerge sideways or hang in space.
    if(Math.abs(terrain.height(u+3,v)-y)>2.6 || Math.abs(terrain.height(u,v+3)-y)>2.6) continue;
    const size=hash(u,v,91);
    if(plot){
      const vines=cover==="vineyard";
      // Short, terrain-following rows stay inside the surveyed field.
      // Middle and far views share their alignment with the close crop.
      const gap=side/n;
      const rows=vines?4:2;
      for(let k=0;k<rows;k++){
        const px=u+gap*((k+.5)/rows-.5);
        if(vines){
          const a=v-gap*.46,c=v+gap*.46;
          if(landUse?.(px,a)!==cover || landUse(px,c)!==cover)continue;
          const low=terrain.height(px,a),high=terrain.height(px,c);
          if(Math.min(low,high)<=0 || Math.abs(low-high)>6)continue;
          const leaf=hash(i,k,15)<.5?0x638035:0x536f30;
          for(const sign of [-1,1])
            b.quad([px+sign*.84,low-.25,a],[px,low+1.8,a],[px,high+1.8,c],[px+sign*.84,high-.25,c],leaf);
        }else{
          for(const pz of [v-gap*.25,v+gap*.25]){
            if(landUse?.(px,pz)!==cover || !clear(px,pz))continue;
            const h=terrain.height(px,pz);
            if(h>0)tree(b,[px,h,pz],4.2+size,0,"temperate",.65,.5);
          }
        }
      }
      continue;
    }
    if(open){
      // A meadow or marsh stays open even in climates with dense forest
      // nearby. Cluster flowers along moist swales and thin dry scrub.
      const angle=draw*2*Math.PI;
      if(cover==="mangrove" && y<24 && draw<.87){
        mangrove(b,[u,y,v],3.1+size*4.9,detail,angle);
      }else if(low && draw<.47+moisture*.44){
        brush(b,[u,y,v],.94+1.36*size,detail,angle,cover==="heath",dry);
      }else if(detail){
        const alpine=y>1800 || biome==="boreal";
        const bloom=alpine?0xb3bbf1:dry?0xffd576:regional==="mediterranean"?0xd1543e:
          biome==="tropical"?0xf5903a:moisture>.56?0xf7f0cf:0xa48ddf;
        const spread=detail===2?5:1;
        for(let k=0;k<spread;k++){
          const a=angle+2.4*k,r=Math.sqrt(k)*1.28;
          const px=u+r*Math.cos(a),pz=v+r*Math.sin(a);
          const h=k?terrain.height(px,pz):y;
          if(k && (!Number.isFinite(h) || h<=0 || Math.abs(y-h)>1.65 ||
            !clear(px,pz) || landUse?.(px,pz)!==cover))continue;
          const t=hash(u,v,k+131);
          const height=(.42+.58*t)*(alpine?.72:wet?1.32:1);
          tuft(b,px,h,pz,height,dry,meadow && draw<moisture && t>.28?bloom:0,wet);
        }
      }
      continue;
    }
    if(jungle && !shrub){
      const elevation=1-.41*(y/2050);
      const rise=size<.08?6+size*29:size>.89?35+size*8:17+size*15+moisture*4;
      const h=rise*elevation;
      rainforest(b,[u,y,v],h,detail,draw*Math.PI*2,hash(u,v,seed+84));
      // Keep smaller palms and young broadleaf trees under breaks in
      // the canopy. Each uses at most 20 triangles even at full zoom.
      if(h>=10)for(let k=0;k<detail;k++){
        const a=hash(u,v,seed+317)*Math.PI*2+k*2.4;
        const r=5.5+3.9*hash(u,v,seed+159+k);
        const px=u+r*Math.cos(a),pz=v+r*Math.sin(a);
        const floor=terrain.height(px,pz);
        if(!(floor>0 && Math.abs(floor-y)<r*.67) || landUse?.(px,pz)!=="forest" ||
          !clear(px,pz) || nearRoad(roads,px,pz))continue;
        const t=hash(u,v,seed+431+k);
        tree(b,[px,floor,pz],(.19+.22*t)*h,0,biome,hash(u,v,seed+97+k),a,false,regional);
      }
      continue;
    }
    if(shrub){
      const color=dry?0xf5c258:biome==="tropical"?0xe86650:!biome?0xffa229:0xe7aac9;
      tuft(b,u,y,v,.48+size*.63,dry,!forest && moisture>.42 && size>.37?color:0);
      continue;
    }
    const height=(5.7+size*6.8+moisture*3.2)*(forest?1.39:park?1.13:1)*(.55+.45*scale);
    const family=patch(u,v,59,seed+102);
    const k=hash(u,v,seed+773);
    // Keep the small, sheltered trees under dense forest canopies at
    // middle detail. A full stand then costs less than 121 close crowns.
    const level=forest && size<.36 ? Math.min(1,detail) : detail;
    tree(b,[u,y,v],height,level,biome,k<.37?family:hash(u,v,seed+84),k*Math.PI*2,false,
      coastal?"coastal":regional);
  }
}
