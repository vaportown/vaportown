// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { Blocks, Point } from "./mesh";
import type { Road } from "./roads";
import { pavement, sidewalk, type Join, type RoadPath, type Station } from "./road-surface";
import type { TerrainSource as Terrain } from "./terrain";

export const asphalt = 0x52565a, concrete = 0xbeb9ac;
const curb = 0xaaa698;
export const level = (r:Road,t:Terrain,x:number,z:number) =>
  Math.max(r.bridge ? 5 : .7,t.height(x,z)) + (r.kind==="path" ? .12 : .21);

export function point(r:Road,t:Terrain,f:Station,side:number,lift=0):Point {
  const x=f.x-f.v*side, z=f.z+f.u*side;
  return [x,level(r,t,x,z)+lift,z];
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

function apron(b:Blocks,t:Terrain,j:Join,detail:number) {
  if(!j.next && !j.closed) return;
  const {arm:a,trim,next} = j, r=a.road, w=a.w;
  if(j.closed && !detail && w<=2) return;
  const surface = r.kind==="path" ? 0xab9d8c : asphalt;
  const f = {...a,x:a.x+a.u*trim,z:a.z+a.v*trim};
  const middle=point(r,t,a,0), start=point(r,t,f,w);
  if(trim) {
    const left=point(r,t,f,-w);
    if(detail) {
      const mid=point(r,t,f,0);
      b.triangle(middle,start,mid,surface);
      b.triangle(middle,mid,left,surface);
    } else b.triangle(middle,start,left,surface);
  }
  // Each arm fills the clockwise gap to the next arm exactly once. A
  // cul-de-sac instead goes halfway around to the other side of itself.
  const other = next ?? a;
  const end = point(r,t,other,-other.w);
  const theta=Math.atan2(a.u*other.v-a.v*other.u,a.u*other.u+a.v*other.v);
  const angle=theta>0?theta:theta+2*Math.PI;
  const delta=angle-Math.atan2(w,trim)-Math.atan2(other.w,Math.hypot(other.x-a.x,other.z-a.z));
  if(delta<=0) return;
  const surround=sidewalk(r);
  const turns=Math.max(detail===2 ? 2 : 1,Math.ceil(delta/(detail===2 ? .32 : detail ? .52 : 1.1)));
  const outer=point(r,t,f,w+pavement(w)), last=point(r,t,other,-other.w-pavement(other.w));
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
    return [x,level(r,t,x,z),z];
  };
  let p=start,q=outer;
  for(let i=1;i<=turns;i++) {
    const h=bend(start,end,i/turns);
    b.triangle(middle,h,p,surface);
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
  const ink=r.kind==="path" ? 0xab9d8c : asphalt;
  const open=path.length-path.start.trim-path.end.trim;
  const zebra=sidewalk(r) && detail && open>12;
  const brick=r.kind==="street" && r.width<=4.2 && r.name==="Lombard St";
  const style=brick?6:r.kind==="motorway"?3:r.kind==="arterial"?2:r.kind==="ramp"?7:1;
  const bays=Math.max(1,Math.round(path.length/(brick?.12:9)))/path.length;
  const joints=Math.max(1,Math.round(path.length/1.8))/path.length;
  const flush=!detail && sidewalk(r);
  const row=(s:number) => {
    const f=path.at(s);
    const width=f.w+(flush?pavement(f.w):0);
    return {s,f,left:point(r,t,f,-width),middle:point(r,t,f,0),right:point(r,t,f,width)};
  };
  let a=row(d[0]!);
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
    if(flush) {a=c;continue;}
    for(const side of [-1,1]) {
      const p=side>0?a.right:a.left, q=side>0?c.right:c.left;
      if(sidewalk(r)) {
        walk(b,p,q,point(r,t,a.f,side*(a.f.w+pavement(a.f.w))),point(r,t,c.f,side*(c.f.w+pavement(c.f.w))),
          a.s*joints,c.s*joints,detail);
      } else if(r.bridge) {
        b.quad(up(p,-.86),up(p,.65),up(q,.65),up(q,-.86),curb);
        if(detail) b.quad(up(p,.65),point(r,t,a.f,side*(a.f.w-.23),.65),
          point(r,t,c.f,side*(c.f.w-.23),.65),up(q,.65),concrete);
      } else if(detail) {
        b.quad(up(p,-.43),p,q,up(q,-.43),curb);
      }
    }
    a=c;
  }
  apron(b,t,path.start,detail);
  apron(b,t,path.end,detail);
}
