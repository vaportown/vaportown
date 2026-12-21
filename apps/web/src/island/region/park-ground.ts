// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { ShapeUtils, Vector2 } from "three";
import { foot } from "./architecture";
import { distanceSquared, type BuildingsSource } from "./buildings";
import { beam } from "./landmarks";
import type { Blocks, Point } from "./mesh";
import type { Park } from "./neighborhoods";
import { pavement, sidewalk } from "./road-surface";
import type { RoadsSource } from "./roads";
import type { TerrainSource } from "./terrain";

type Terrain=TerrainSource & {isWater?:(x:number,z:number)=>boolean};
const gravel=0xc9b18b, iron=0x374d47, zinc=0x828b84, cedar=0x966743;
const dry=(t:Terrain,x:number,z:number)=>{
  const y=t.height(x,z);
  return y>.45 && Number.isFinite(y) && !t.isWater?.(x,z)?y:NaN;
};

// Intersect a convex piece with one side of a grid line. Slicing after
// triangulation preserves both sides of a concave outline's narrow necks.
function clip(poly:Vector2[],dx:number,dz:number,limit:number) {
  const points:Vector2[]=[];
  let p=poly.at(-1);
  if(!p)return points;
  let a=p.x*dx+p.y*dz-limit;
  for(const q of poly){
    const c=q.x*dx+q.y*dz-limit;
    if(a*c<0)points.push(p.clone().lerp(q,a/(a-c)));
    if(c<=0)points.push(q);
    p=q;a=c;
  }
  return points;
}

// Follow the same triangle diagonal as Earth. Merely sampling the fence
// corners would stretch a flat sheet over the relief inside the dog run.
function surface(b:Blocks,terrain:Terrain,loop:Vector2[],step:number) {
  const height=new Map<number,number>();
  function read(i:number,j:number){
    const key=i*1048576+j;
    if(!height.has(key))height.set(key,dry(terrain,i*step,j*step));
    return height.get(key)!;
  }
  const faces=ShapeUtils.triangulateShape(loop,[]);
  if(faces.length!==loop.length-2)return false;
  let remaining=12000;
  const pieces=faces.map(face=>{
    const t=face.map(i=>loop[i]!);
    const u=t.map(p=>Math.floor(p.x/step)),v=t.map(p=>Math.floor(p.y/step));
    const l=Math.min(...u),r=Math.max(...u),n=Math.min(...v),s=Math.max(...v);
    remaining-=(r-l+1)*(s-n+1);
    return {l,r,n,s,t};
  });
  if(remaining<0)return false;
  let painted=false;
  for(const {l,r,n,s,t} of pieces)for(let i=l;i<=r;i++){
    const x=i*step,column=clip(clip(t,-1,0,-x),1,0,x+step);
    for(let j=n;j<=s;j++){
      const z=j*step,cell=clip(clip(column,0,-1,-z),0,1,z+step);
      if(cell.length<3)continue;
      const a=read(i,j),c=read(i+1,j),d=read(i,j+1),e=read(i+1,j+1);
      if(!Number.isFinite(a+c+d+e)||Math.max(a,c,d,e)-Math.min(a,c,d,e)>.26*step)continue;
      for(const sign of [-1,1]){
        const fragment=clip(cell,sign,sign,sign*(x+z+step));
        if(fragment.length<3)continue;
        const patch=fragment.map((p):Point=>{
          const u=(p.x-x)/step,v=(p.y-z)/step;
          const y=sign>0?a+(c-a)*u+(d-a)*v:e+(d-e)*(1-u)+(c-e)*(1-v);
          return [p.x,y+.038,p.y];
        });
        for(let k=1;k<patch.length-1;k++){
          const A=patch[0]!,B=patch[k]!,C=patch[k+1]!;
          if(Math.abs((B[0]-A[0])*(C[2]-A[2])-(B[2]-A[2])*(C[0]-A[0]))<.0001)continue;
          const m:Point=[(B[0]+C[0])/2,(B[1]+C[1])/2,(B[2]+C[2])/2];
          // Reuse the unmarked aggregate material with a constant lateral
          // position outside the tyre tracks. The grain is world aligned.
          b.road(A,B,m,C,gravel,-32,-32,0,1,44);
          painted=true;
        }
      }
    }
  }
  return painted;
}

interface Bay {
  a:Point; c:Point; length:number; u:number; v:number;
  approach:number;
}
function seat(b:Blocks,x:number,y:number,z:number,u:number,v:number) {
  for(const k of [-.56,.56]){
    b.box(x+k*u,y-.15,z+k*v,.078,.63,.4,iron,u,v);
    b.box(x+k*u+.19*v,y+.32,z+k*v-.19*u,.07,.54,.064,iron,u,v);
  }
  for(const k of [-1,0,1]){
    b.box(x-k*.157*v,y+.46,z+k*.157*u,1.56,.063,.138,cedar,u,v);
    b.box(x+.16*v,y+.702+k*.115,z-.16*u,1.56,.091,.047,cedar,u,v);
  }
}

function fountain(b:Blocks,x:number,y:number,z:number,u:number,v:number){
  b.box(x+.28*v,y-.09,z-.28*u,.135,.92,.104,0x348880,u,v);
  b.box(x+.152*v,y+.76,z-.152*u,.11,.066,.35,zinc,u,v);
  b.box(x,y+.71,z,.055,.083,.055,iron);
  const p=(k:number,r:number,h:number):Point=>[x+r*Math.cos(k*Math.PI/6),y+h,z+r*Math.sin(k*Math.PI/6)];
  for(let i=0;i<12;i++){
    const a=p(i,.245,.205),c=p(i+1,.245,.205);
    b.quad(p(i,.15,-.03),a,c,p(i+1,.15,-.03),0x738384);
    b.quad(a,p(i,.2,.16),p(i+1,.2,.16),c,0xd8e1e2);
    b.triangle([x,y+.16,z],p(i,.2,.16),p(i+1,.2,.16),0x467883);
  }
}

export function dogRun(b:Blocks,park:Park,terrain:Terrain,detail:number,roads:RoadsSource,buildings:BuildingsSource) {
  const ring=park.outline;
  if(!detail||park.kind!=="dog_park"||park.dog==="no"||ring.length%2||ring.length<6||ring.length>256||
    !ring.every(Number.isFinite)||!Number.isFinite(park.x+park.z))return;
  const loop:Vector2[]=[];
  for(let i=0;i<ring.length;i+=2){
    const p=new Vector2(ring[i]!,ring[i+1]!);
    if(Math.abs(p.x-park.x)>150||Math.abs(p.y-park.z)>150)return;
    if(!loop.at(-1)?.equals(p))loop.push(p);
  }
  if(loop[0]?.equals(loop.at(-1)!))loop.pop();
  if(loop.length<3)return;
  const area=ShapeUtils.area(loop);
  let length=0;
  for(let i=0;i<loop.length;i++)length+=loop[i]!.distanceTo(loop[(i+1)%loop.length]!);
  if(Math.abs(area)<14||Math.abs(area)>9400||length>510)return;
  if(!surface(b,terrain,loop,detail===2?2.5:5))return;

  const xs=loop.map(p=>p.x),zs=loop.map(p=>p.y);
  const west=Math.min(...xs),east=Math.max(...xs),north=Math.min(...zs),south=Math.max(...zs);
  const walls=buildings.query(west-2,north-2,east+2,south+2);
  const streets=roads.query(west-18,north-18,east+18,south+18).filter(r=>!r.bridge);
  if(walls.length>100||streets.length>192)return;
  function approach(x:number,z:number,r:number){
    if(walls.some(h=>distanceSquared(h,x,z)<r*r))return -Infinity;
    let space=Infinity;
    for(const road of streets){
      const near=foot(road,x,z),w=road.width/2;
      const d=Math.hypot(near.x-x,near.z-z)-w-(sidewalk(road)?pavement(w):0);
      if(d<r)return -Infinity;
      space=Math.min(space,d);
    }
    return space;
  }

  const outline={outline:loop.flatMap(p=>[p.x,p.y])};
  const sections:Bay[]=[];
  for(let i=0;i<loop.length;i++){
    const p=loop[i]!,q=loop[(i+1)%loop.length]!,len=p.distanceTo(q);
    if(len<.1)continue;
    const n=Math.ceil(len/2.45);
    const station=(k:number):Point=>{
      let x=p.x+(q.x-p.x)*k/n,z=p.y+(q.y-p.y)*k/n;
      // Surveyed road widths are approximate. Keep a fence parallel to
      // the sidewalk even where the mapped edge clips its last few cm.
      for(const r of streets){
        const w=r.width/2,h=foot(r,x,z),d=Math.hypot(x-h.x,z-h.z);
        const shift=w+(sidewalk(r)?pavement(w):0)+.22-d;
        if(shift<=0||shift>1||d<.1)continue;
        const a=x+(x-h.x)*shift/d,c=z+(z-h.z)*shift/d;
        if(distanceSquared(outline,a,c)===0){x=a;z=c;}
      }
      return [x,dry(terrain,x,z),z];
    };
    for(let k=0;k<n;k++){
      const a=station(k),c=station(k+1),dx=c[0]-a[0],dz=c[2]-a[2],d=Math.hypot(dx,dz);
      if(!(d>.12 && Math.abs(a[1]-c[1])<.25*d))continue;
      let clearance=Infinity;
      for(let j=0;j<=6;j++){
        const x=a[0]+dx*j/6,z=a[2]+dz*j/6;
        clearance=Math.min(clearance,approach(x,z,.13));
        if(!Number.isFinite(dry(terrain,x,z)))clearance=-Infinity;
        if(clearance<0)break;
      }
      if(clearance>=0)sections.push({a,c,length:d,u:dx/d,v:dz/d,approach:clearance});
    }
  }

  // Leave a gate in a full bay facing the nearest unobstructed sidewalk.
  const gate=sections.filter(p=>p.length>1.52).sort((a,b)=>a.approach-b.approach)[0];
  const posts=new Set<number>();
  const raise=(p:Point,h:number):Point=>[p[0],p[1]+h,p[2]];
  for(const section of sections){
    const {a,c}=section;
    for(const p of [a,c]){
      const key=Math.round(p[0]*100)*67108864+Math.round(p[2]*100);
      if(posts.has(key))continue;
      posts.add(key);
      const entry=gate&&(p[0]===gate.a[0]&&p[2]===gate.a[2]||p[0]===gate.c[0]&&p[2]===gate.c[2]);
      const w=entry?.13:.069;
      b.box(p[0],p[1]-.093,p[2],w,1.25,w,iron);
      if(entry)b.box(p[0],p[1]+1.157,p[2],.15,.056,.15,0xc19655);
    }
    if(section===gate)continue;
    beam(b,raise(a,.125),raise(c,.125),.105,0x726858);
    beam(b,raise(a,1.09),raise(c,1.09),.057,iron);
    if(detail===1)continue;
    const n=Math.ceil(section.length/.275);
    for(let j=1;j<n;j++){
      const t=j/n, x=a[0]+(c[0]-a[0])*t,z=a[2]+(c[2]-a[2])*t;
      const y=a[1]+(c[1]-a[1])*t;
      b.box(x,y+.17,z,.022,.92,.022,iron);
    }
  }

  if(detail!==2)return;
  // Keep the running lanes clear. The three fittings occupy different
  // bays and stay within a metre of the boundary on its inner side.
  let count=0;
  const sign=Math.sign(area);
  for(const bay of sections){
    if(bay===gate||bay.length<1.82||Math.abs(bay.c[1]-bay.a[1])>.135)continue;
    const u=bay.u*sign,v=bay.v*sign;
    const x=(bay.a[0]+bay.c[0])/2-v*.63,z=(bay.a[2]+bay.c[2])/2+u*.63;
    const y=dry(terrain,x,z);
    if(!Number.isFinite(y)||approach(x,z,1)<0)continue;
    let fits=true;
    for(const s of [-.86,.86])for(const d of [-.33,.33]){
      const px=x+u*s-v*d,pz=z+v*s+u*d;
      if(distanceSquared(outline,px,pz)>0||!(Math.abs(dry(terrain,px,pz)-y)<.112))fits=false;
    }
    if(!fits)continue;
    if(count===0)seat(b,x,y,z,u,v);
    if(count===1)fountain(b,x,y,z,u,v);
    if(count===2){
      b.box(x,y-.1,z,.54,.96,.49,iron,u,v);
      b.box(x,y+.86,z,.59,.073,.55,zinc,u,v);
      b.box(x,y+.94,z,.5,.067,.39,0x253633,u,v);
      b.box(x,y+.94,z,.104,.56,.106,iron,u,v);
      b.box(x,y+1.27,z,.293,.35,.176,0x54845a,u,v);
    }
    if(++count===3)break;
  }
}
