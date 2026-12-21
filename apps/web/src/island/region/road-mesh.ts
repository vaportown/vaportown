// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { Blocks, Point } from "./mesh";
import type { Road } from "./roads";
import { pavement, sidewalk, type Join, type RoadPath, type Station } from "./road-surface";
import type { TerrainSource as Terrain } from "./terrain";

export const asphalt = 0x52565a, concrete = 0xbeb9ac;
const surfacing=(r:Road)=>r.surface==="unpaved"?0xb69973:
  r.kind!=="path"?asphalt:r.cycleway?0x5d6966:r.surface==="paved"?0xaba99e:0xab9d8c;
const curb = 0xaaa698;
export function level(r:Road,t:Terrain,x:number,z:number,path?:RoadPath,k?:number) {
  const y=path?.grade?.height(t,path,k??path.fraction(x,z),x,z)??Math.max(r.bridge?5:.7,t.height(x,z));
  return y+(r.kind==="path"?.12:.21);
}

export function point(r:Road,t:Terrain,f:Station,side:number,lift=0,path?:RoadPath,k?:number):Point {
  const x=f.x-f.v*side, z=f.z+f.u*side;
  return [x,level(r,t,x,z,path,k)+lift,z];
}
const up = (p:Point,h:number):Point => [p[0],p[1]+h,p[2]];

function walk(b:Blocks,a:Point,c:Point,outer:Point,end:Point,s:number,h:number,detail:number) {
  const low=up(a,.15), high=up(c,.15);
  const width=Math.hypot(outer[0]-a[0],outer[2]-a[2]);
  b.road(low,up(outer,.15),up(end,.15),high,concrete,-32,-32+width,s,h,128+width);
  if(!detail) return;
  b.quad(a,low,high,c,curb);
  if(detail===2) b.quad(up(outer,-.35),up(outer,.15),up(end,.15),up(end,-.35),curb);
}

function apron(b:Blocks,t:Terrain,j:Join,detail:number,path:RoadPath) {
  if(!j.next && !j.closed) return;
  const {arm:a,trim,next} = j, r=a.road, w=a.w;
  if(j.closed && (r.bridge || (!detail && w<=2))) return;
  const seam=j===path.start?0:1;
  const at=(p:Station,d:number)=>point(r,t,p,d,0,path,seam);
  const fill=(a:Point,c:Point,d:Point,ink:number)=>{
    b.triangle(a,c,d,ink);
    if(r.bridge)b.triangle(up(a,-slab),up(d,-slab),up(c,-slab),soffit);
  };
  const surface = surfacing(r);
  const f = {...a,x:a.x+a.u*trim,z:a.z+a.v*trim};
  const middle=at(a,0), start=at(f,w);
  if(trim) {
    const left=at(f,-w);
    if(detail) {
      const mid=at(f,0);
      fill(middle,start,mid,surface);
      fill(middle,mid,left,surface);
    } else fill(middle,start,left,surface);
  }
  // Each arm fills the clockwise gap to the next arm exactly once. A
  // cul-de-sac instead goes halfway around to the other side of itself.
  const other = next ?? a;
  const end = at(other,-other.w);
  const theta=Math.atan2(a.u*other.v-a.v*other.u,a.u*other.u+a.v*other.v);
  const angle=theta>0?theta:theta+2*Math.PI;
  const delta=angle-Math.atan2(w,trim)-Math.atan2(other.w,Math.hypot(other.x-a.x,other.z-a.z));
  if(delta<=0) return;
  const surround=sidewalk(r);
  const turns=Math.max(detail===2 ? 2 : 1,Math.ceil(delta/(detail===2 ? .32 : detail ? .52 : 1.1)));
  const outer=at(f,w+pavement(w)), last=at(other,-other.w-pavement(other.w));
  const bend=(p:Point,q:Point,k:number):Point => {
    if(k===1) return q;
    let x:number,z:number;
    if(angle>Math.PI+.01) {
      const base=Math.atan2(p[2]-a.z,p[0]-a.x);
      const to=Math.atan2(q[2]-a.z,q[0]-a.x);
      const alpha=base+((to-base+2*Math.PI)%(2*Math.PI))*k;
      const radius=(1-k)*Math.hypot(p[0]-a.x,p[2]-a.z)+k*Math.hypot(q[0]-a.x,q[2]-a.z);
      x=a.x+radius*Math.cos(alpha); z=a.z+radius*Math.sin(alpha);
    } else {
      const bend=Math.min(2.2,Math.hypot(p[0]-q[0],p[2]-q[2])*.45)*k*(1-k);
      x=p[0]+k*(q[0]-p[0])-bend*(a.u+other.u);
      z=p[2]+k*(q[2]-p[2])-bend*(a.v+other.v);
    }
    return [x,level(r,t,x,z,path,seam),z];
  };
  let p=start,q=outer;
  for(let i=1;i<=turns;i++) {
    const h=bend(start,end,i/turns);
    fill(middle,h,p,surface);
    if(r.bridge)b.quad(up(p,-slab),p,h,up(h,-slab),curb);
    if(surround) {
      const l=bend(outer,last,i/turns);
      walk(b,p,h,q,l,(i-1)/2,i/2,detail);
      q=l;
    }
    p=h;
  }
}

export function pave(b:Blocks,t:Terrain,path:RoadPath,detail:number) {
  const r=path.start.arm.road, d=path.samples(detail);
  const ink=surfacing(r);
  const open=path.length-path.start.trim-path.end.trim;
  const zebra=sidewalk(r) && !r.noWalk && r.surface!=="unpaved" && detail && open>12;
  const brick=r.kind==="street" && r.width<=4.2 && r.name==="Lombard St";
  const style=brick?6:r.surface==="unpaved"?1:
    r.oneway && (r.kind==="motorway" || r.kind==="arterial")?7:
    r.kind==="motorway"?3:r.kind==="arterial"?2:r.kind==="ramp"?7:1;
  const bays=Math.max(1,Math.round(path.length/(brick?.12:9)))/path.length;
  const joints=Math.max(1,Math.round(path.length/1.8))/path.length;
  const flush=!detail && sidewalk(r) && !path.start.landing && !path.end.landing;
  const row=(s:number) => {
    const f=path.at(s);
    const width=f.w+(flush?pavement(f.w):0);
    const at=(side:number)=>point(r,t,f,side,0,path,(s-path.start.trim)/open);
    return {s,f,left:at(-width),middle:at(0),right:at(width)};
  };
  let a=row(d[0]!);
  if(r.bridge && (path.start.closed || (path.start.landing && !path.start.trim)))cap(b,a);
  for(let i=1;i<d.length;i++) {
    const c=row(d[i]!);
    const cross=zebra && (i===1 && path.start.cross && path.start.trim ||
      i===d.length-1 && path.end.cross && path.end.trim);
    // At distance, one strip carries the pavement and both footways.
    // Split over the crown only if the terrain would pierce that strip.
    const half=(a.f.w+c.f.w)/2, w=half+(flush?pavement(half):0);
    const finish=((open<2 ? 1 : cross ? 5 : style)+(flush?8:0))*32+half;
    const from=cross?0:a.s*bays, to=cross?1:c.s*bays;
    if((!detail && 2*a.middle[1]<=a.left[1]+a.right[1]+.16 &&
      2*c.middle[1]<=c.left[1]+c.right[1]+.16) || w<2.5) {
      b.road(a.left,a.right,c.right,c.left,ink,-32-w,-32+w,from,to,finish);
    } else {
      b.road(a.left,a.middle,c.middle,c.left,ink,-32-w,-32,from,to,finish);
      b.road(a.middle,a.right,c.right,c.middle,ink,-32,-32+w,from,to,finish);
    }
    if(r.bridge)span(b,a,c,detail);
    if(flush || r.bridge) {a=c;continue;}
    for(const side of [-1,1]) {
      const p=side>0?a.right:a.left, q=side>0?c.right:c.left;
      if(sidewalk(r)) {
        walk(b,p,q,point(r,t,a.f,side*(a.f.w+pavement(a.f.w))),point(r,t,c.f,side*(c.f.w+pavement(c.f.w))),
          a.s*joints,c.s*joints,detail);
      } else if(detail) {
        b.quad(up(p,-.43),p,q,up(q,-.43),curb);
      }
    }
    a=c;
  }
  if(r.bridge && (path.end.closed || (path.end.landing && !path.end.trim)))cap(b,a);
  if(path.grade)piers(b,t,path,detail);
  apron(b,t,path.start,detail,path);
  apron(b,t,path.end,detail,path);
}

type Row={left:Point;right:Point;middle:Point;f:Station};
const slab=.59,soffit=0x696c6c,steel=0x526873,rail=0x9aa4a7;
function cap(b:Blocks,a:Row){
  b.quad(a.left,a.middle,up(a.middle,-slab),up(a.left,-slab),curb);
  b.quad(a.middle,a.right,up(a.right,-slab),up(a.middle,-slab),curb);
}

// Extrude along the same stations as the painted deck. The parapet,
// soffit and beams share edge coordinates through turns and LOD changes.
function span(b:Blocks,a:Row,c:Row,detail:number){
  for(const sign of [-1,1]){
    const p=sign<0?a.left:a.right,q=sign<0?c.left:c.right;
    b.quad(up(p,-slab),up(a.middle,-slab),up(c.middle,-slab),up(q,-slab),soffit);
    b.quad(up(p,-slab),up(p,.37),up(q,.37),up(q,-slab),curb);
    const inset=(r:Row,edge:Point,d:number,h:number):Point=>[
      edge[0]+r.f.v*sign*d,edge[1]+h,edge[2]-r.f.u*sign*d];
    const strip=(d:number,y:number,e:number,h:number,color:number)=>{
      b.quad(inset(a,p,d,y),inset(a,p,e,h),inset(c,q,e,h),inset(c,q,d,y),color);
    };
    strip(0,.37,.18,.37,concrete);
    strip(.18,.37,.21,-.04,curb);
    strip(.035,.94,.035,1.06,steel);
    if(detail)strip(.035,1.06,.147,1.06,rail);
    const beam=(r:Row,e:Point,d:number,h:number):Point=>{
      const k=.33+d/r.f.w;
      return [e[0]+(r.middle[0]-e[0])*k,e[1]+(r.middle[1]-e[1])*k+h,e[2]+(r.middle[2]-e[2])*k];
    };
    b.quad(beam(a,p,0,-.52),beam(a,p,0,-1.14),beam(c,q,0,-1.14),beam(c,q,0,-.52),steel);
    if(detail)b.quad(beam(a,p,-.13,-1.14),beam(a,p,.13,-1.14),beam(c,q,.13,-1.14),beam(c,q,-.13,-1.14),steel);
    const count=detail?1:Math.max(1,Math.round(Math.hypot(p[0]-q[0],p[2]-q[2])/5));
    const start=inset(a,p,.08,0),end=inset(c,q,.08,0);
    for(let j=0;j<count;j++){
      const k=(j+.5)/count;
      const x=start[0]+k*(end[0]-start[0]),y=start[1]+k*(end[1]-start[1]),z=start[2]+k*(end[2]-start[2]);
      if(detail===2)b.box(x,y+.34,z,.092,.69,.09,steel,a.f.u,a.f.v);
      else{
        const dx=a.f.u*.072,dz=a.f.v*.072;
        b.quad([x-dx,y+.36,z-dz],[x+dx,y+.36,z+dz],[x+dx,y+1,z+dz],[x-dx,y+1,z-dz],steel);
      }
    }
  }
}

function piers(b:Blocks,t:Terrain,path:RoadPath,detail:number){
  const r=path.start.arm.road,grade=path.grade!;
  grade.piers(k=>{
    const f=path.at(path.start.trim+k*(path.length-path.start.trim-path.end.trim));
    const {x,z,u,v,w}=f,ground=t.height(x,z),y=level(r,t,x,z,path,k);
    if(y-ground<2.2 || grade.blocked(x,z))return;
    const base=ground<=1.1?Math.min(-3,ground-1):ground-1;
    const head=y-1.68,width=Math.min(1.48,.41*w),depth=Math.min(2,.45*w);
    b.box(x,head,z,depth,.86,1.65*w,concrete,u,v);
    for(const side of w>=3.55?[-.51,.51]:[0]){
      const px=x-v*w*side,pz=z+u*w*side;
      b.box(px,base,pz,depth*.75,head-base+.14,width,curb,u,v);
      if(detail && ground<=1.1)b.box(px,base,pz,depth*1.25,.68-base,width+.6,soffit,u,v);
    }
  });
}
