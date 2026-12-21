// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";
import { Blocks, masonry, type Point } from "./mesh";
import { beam } from "./landmarks";
import type { Building } from "./buildings";
import type { Road } from "./roads";

// Tower centroids and carriageway ends from OpenFreeMap z14 (OSM).
// HAER NY-18 gives a 1595.5 ft main span, 930 ft side spans, 135 ft
// clearance and 3.25% grade. Modern lane arrangement from NYC DOT.
// https://tile.loc.gov/storage-services/master/pnp/habshaer/ny/ny1200/ny1234/data/ny1234data.pdf#page=3
// https://www.nyc.gov/html/dot/html/infrastructure/brooklyn-bridge.shtml
type Project=(lon:number,lat:number)=>{x:number;z:number};
const tower=243.1542, anchor=tower+283.464, west=887, east=821;
const stone=0xb2a28e, coping=0xd4c7b2, base=0x837a70, steel=0x866054, wire=0x594f4a;
const deck=0x515256, stripe=0xe1daca;
const clamp=(x:number)=>Math.min(1,Math.max(0,x));

export function brooklyn(project:Project,ground?:(x:number,z:number)=>number) {
  const a=project(-73.9983353,40.7072688), c=project(-73.9943549,40.7041029);
  const length=Math.hypot(c.x-a.x,c.z-a.z), u=(c.x-a.x)/length, v=(c.z-a.z)/length;
  const cx=(a.x+c.x)/2, cz=(a.z+c.z)/2;
  const station=(x:number,z:number)=>(x-cx)*u+(z-cz)*v;
  const side=(x:number,z:number)=>(z-cz)*u-(x-cx)*v;
  const at=(s:number,y:number,d=0):Point=>[cx+s*u-d*v,y,cz+s*v+d*u];
  const b=new Blocks();
  const box=(s:number,y:number,d:number,l:number,h:number,w:number,ink:number)=>
    b.box(...at(s,y,d),l,h,w,ink,u,v);
  function landing(s:number) {
    const [x,,z]=at(s,0,s>0?-5:0);
    return Math.max(5,ground?.(x,z)??5)+.21;
  }
  const first=landing(-west), last=landing(east);
  // Parabolic summit, tangent grades up to the anchorages, then join
  // the two local road levels. Traffic uses the same vertical profile.
  function level(s:number) {
    const x=Math.abs(s);
    if(x<tower) return 44-.0325*x*x/(2*tower);
    const y=44-.0325*(Math.min(x,anchor)-tower/2);
    return y+((s<0?first:last)-y)*clamp((x-anchor)/((s<0?west:east)-anchor));
  }
  const offset=(s:number)=>-5*clamp((s-730)/90);
  const width=(s:number)=>13.7+2.6*clamp((Math.abs(s)-anchor)/140);
  function height(x:number,z:number) {
    const s=station(x,z);
    if(s>=-west&&s<=east&&Math.abs(side(x,z)-offset(s))<=width(s)) return level(s);
    return undefined;
  }
  function suppress(r:Road) {
    const named=r.name.startsWith("Brooklyn Bridge");
    if(!named&&!(r.kind==="motorway"&&r.bridge)) return false;
    const p=station(r.x1,r.z1), q=station(r.x2,r.z2), m=(p+q)/2;
    return m>=-west&&m<=east&&Math.abs(side((r.x1+r.x2)/2,(r.z1+r.z2)/2)-offset(m))<width(m)
      &&(named||Math.abs(q-p)>.92*Math.hypot(r.x2-r.x1,r.z2-r.z1));
  }
  function omit(home:Building) {
    const s=station(home.x,home.z);
    return Math.abs(side(home.x,home.z))<17 &&
      (Math.abs(Math.abs(s)-tower)<12||Math.abs(Math.abs(s)-anchor)<68||
        (s>anchor&&s<680&&home.height<20));
  }

  function pier(s:number) {
    const y=level(s);
    box(s,-6,0,19,10,43,base);
    box(s,4,0,18,2,42,coping);
    box(s,6,0,16,y-9,39,stone);
    box(s,y-3,0,17,2,40,coping);
    // Two pointed portals. Each arch springs from a vertical jamb and
    // turns inward in stone courses. The open soffit is visible below.
    const spring=y+24, peak=y+35.66;
    box(s,y-1,0,14,25,4.4,stone);
    for(const sign of [-1,1]) {
      box(s,y-1,sign*15.6,14,25,5.8,stone);
      for(const center of [0,sign*16.4]) {
        if(!center&&sign<0) continue;
        box(s,y-1,center,14.5,24.45,3.2,0xbbaa95);
        box(s,spring-.55,center,15,.55,center?4.2:4.9,coping);
      }
      const outer=sign*18.5;
      b.quad(at(s-7,spring,outer),at(s+7,spring,outer),at(s+7,peak,outer),at(s-7,peak,outer),stone);
      for(const half of [-1,1]) {
        const middle=sign*7.45, wall=half===sign?outer:0;
        const edge=(t:number)=>middle+half*5.25*(1-t*t);
        for(let i=0;i<8;i++) {
          const lo=spring+(peak-spring)*i/8, hi=lo+(peak-spring)/8;
          const l=edge(i/8), h=edge((i+1)/8);
          for(const f of [-1,1]) {
            const x=s+f*7;
            b.quad(at(x,lo,l),at(x,lo,wall),at(x,hi,wall),at(x,hi,h),stone);
            const dx=x+f*.035;
            b.quad(at(dx,lo,l),at(dx,lo,l+half*1.25),at(dx,hi,h+half*1.25),at(dx,hi,h),
              i%2?coping:0xc6b49d);
          }
          b.quad(at(s-7,lo,l),at(s+7,lo,l),at(s+7,hi,h),at(s-7,hi,h),base);
        }
      }
    }
    box(s,peak,0,14,81.6-peak,37,stone);
    box(s,81.6,0,15.1,1,38,coping);
    box(s,82.6,0,14.7,1.7,37,stone);
    for(const d of [-14,-2,2,14]) box(s,84.3,d,4,.65,1.8,base);
    box(s,84.3,0,.16,9,.16,wire);
    for(let j=0;j<13;j++) {
      const h=93.25-j*.19;
      b.quad(at(s,h),at(s,h,4.6),at(s,h-.19,4.6),at(s,h-.19),j%2?stripe:0xb63139);
    }
    box(s,91.92,.94,.055,1.33,1.88,0x273d68);
  }

  // Stay fans and vertical suspenders share the four main cable planes.
  for(const sign of [-1,1]) {
    pier(sign*tower);
    box(sign*anchor,-2,0,48,level(anchor)-2,35,base);
    box(sign*anchor,level(anchor)-4,0,49,1,36,coping);
    for(let s=anchor+46;s<(sign<0?west:east)-18;s+=36) {
      const p=sign*s, h=level(p)-3;
      for(const d of [-10,10]) box(p,-1,d,4,h,3.8,stone);
      box(p,h-1,0,5,1.2,27,base);
    }
    for(const d of [-13.5,-2,2,13.5]) {
      for(const span of [-tower,anchor-tower]) {
        const cable=(t:number)=>span<0?48+36.6*(1-t)**2:84.6-67*t+16.5*t*t;
        const p=(t:number)=>at(sign*(tower+span*t),cable(t),d);
        const count=Math.ceil(Math.abs(span)/7);
        for(let i=0;i<count;i++) {
          const t=i/count, s=sign*(tower+span*t);
          beam(b,p(t),p((i+1)/count),.41,wire);
          if(i>1) beam(b,p(t),at(s,level(s),d),.115,steel);
        }
        for(let i=1;i<=10;i++) {
          const s=sign*(tower+Math.sign(span)*(20+i*11));
          beam(b,at(sign*tower,81,d),at(s,level(s)+.4,d),.125,wire);
        }
      }
    }
  }

  // The timber promenade divides around each tower's central pier.
  for(let s=-west;s<east;s+=12) {
    const q=Math.min(east,s+12);
    const surface=(p:number,d:number,lift=0)=>at(p,level(p)+lift,d+offset(p));
    const band=(d:number,w:number,h:number,ink:number)=>
      b.quad(surface(s,d-w,h),surface(s,d+w,h),surface(q,d+w,h),surface(q,d-w,h),ink);
    const l=width(s), r=width(q);
    b.quad(surface(s,-l),surface(s,l),surface(q,r),surface(q,-r),deck);
    b.quad(surface(s,-l,-2.8),surface(q,-r,-2.8),surface(q,r,-2.8),surface(s,l,-2.8),wire);
    for(const dir of [-1,1]) {
      const x=l*dir, z=r*dir;
      b.quad(surface(s,x,-2.8),surface(q,z,-2.8),surface(q,z,.65),surface(s,x,.65),steel);
      beam(b,surface(s,x,1),surface(q,z,1),.24,steel);
      for(const h of [-2.45,.15]) beam(b,surface(s,x,h),surface(q,z,h),.34,wire);
      beam(b,surface(s,x,-2.35),surface((s+q)/2,(x+z)/2,.3),.19,coping);
      beam(b,surface((s+q)/2,(x+z)/2,.3),surface(q,z,-2.35),.19,coping);
      const split=(p:number)=>clamp((35-Math.abs(Math.abs(p)-tower))/18);
      const lift=(p:number)=>1.95*clamp(Math.min(p+west,east-p)/45)+.1;
      const path=(p:number,edge:number,h=0)=>{
        return surface(p,dir*(edge*1.85+2.5*split(p)),h+lift(p));
      };
      b.quad(path(s,0),path(q,0),path(q,1),path(s,1),0xba926d);
      b.quad(path(s,1,-.62),path(q,1,-.62),path(q,1),path(s,1),steel);
      beam(b,path(s,1,1.1),path(q,1,1.1),.13,wire);
      beam(b,path(s,1,-lift(s)),path(s,1,1.1),.16,wire);
      if(split(s)||split(q)) {
        beam(b,path(s,0,1.1),path(q,0,1.1),.13,wire);
        beam(b,path(s,0),path(s,0,1.1),.16,wire);
      }
      for(let j=1;j<=2;j++) {
        const post=path(s,1).map((v,i)=>v+(path(q,1)[i]!-v)*j/3) as Point;
        beam(b,post,[post[0],post[1]+1.1,post[2]],.085,steel);
      }
      band(dir*12.2,.09,.035,stripe);
    }
    band(-3.6,1.35,.03,0x577569);
    band(-5.15,.16,.06,stripe);
    for(const d of [-8.7,5.6,8.9]) {
      const h=Math.min(q,s+4);
      b.quad(surface(s,d-.09,.045),surface(s,d+.09,.045),
        surface(h,d+.09,.045),surface(h,d-.09,.045),stripe);
    }
  }
  for(const s of [-west,east]) {
    const y=level(s), lo=offset(s)-width(s), hi=offset(s)+width(s);
    b.quad(at(s,y,lo),at(s,y,hi),at(s,y-2.8,hi),at(s,y-2.8,lo),steel);
  }
  const mesh=new T.Mesh(b.geometry(),masonry());
  mesh.castShadow=mesh.receiveShadow=true;
  return { mesh, height, suppress, omit };
}
