// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";
import { Blocks, masonry, type Point } from "./mesh";
import { beam } from "./landmarks";
import type { Building } from "./buildings";
import type { Road } from "./roads";

// OpenFreeMap z14 tower centroids and road limits, WGS84. ASCE's 1470 ft
// main span, 725 ft side spans, four 20.75 inch cables and 24 ft trusses.
// https://www.asce.org/about-civil-engineering/history-and-heritage/historic-landmarks/manhattan-bridge
// NYC DOT's four tracks flank a three-lane road. Two lanes on each upper
// deck. Yanev's cross section gives widths 12/28/40/28/12 ft.
// https://www.nyc.gov/html/dot/html/infrastructure/manhattan-bridge.shtml
// https://www.afgc.asso.fr/app/uploads/2016/11/2.10_Yanev_Cables2012.pdf#page=57
type Project=(lon:number,lat:number)=>{x:number;z:number};
const ft=.3048,tower=735*ft,anchor=tower+725*ft,girder=24*ft;
const inner=20*ft,outer=48*ft,edge=60*ft;
const blue=0x54819e,navy=0x334e65,light=0x86aabb,stone=0x948577,trim=0xc0b5a2;
const road=0x515053,paint=0xf1e6cd,rail=0x937c68,cable=0xd2d6d3;
const clamp=(n:number)=>Math.min(1,Math.max(0,n));

export function manhattan(project:Project,ground?:(x:number,z:number)=>number) {
  const a=project(-73.9914903,40.7088120),c=project(-73.9894357,40.7051155);
  const length=Math.hypot(c.x-a.x,c.z-a.z),u=(c.x-a.x)/length,v=(c.z-a.z)/length;
  const cx=(a.x+c.x)/2,cz=(a.z+c.z)/2;
  const station=(x:number,z:number)=>(x-cx)*u+(z-cz)*v;
  const side=(x:number,z:number)=>(z-cz)*u-(x-cx)*v;
  const at=(s:number,y:number,d=0):Point=>[cx+s*u-d*v,y,cz+s*v+d*u];
  const b=new Blocks();
  const box=(s:number,y:number,d:number,l:number,h:number,w:number,ink:number)=>
    b.box(...at(s,y,d),l,h,w,ink,u,v);
  const limit=(s:number,upper:boolean)=>s<0?(upper?941:893):(upper?913:870);
  function landing(s:number){
    const [x,,z]=at(s,0);
    return Math.max(.7,ground?.(x,z)??6)+.19;
  }
  const west=landing(-893),east=landing(870),westUpper=landing(-941),eastUpper=landing(913);
  // The lower soffit clears the channel by 135 feet. Carry the tangent
  // grade to the anchorages, then descend to each of the four landings.
  function level(s:number,upper=false){
    const x=Math.abs(s),d=Math.min(x,tower);
    const deck=135*ft+2.1+(upper?girder:0)-.032*(d*d/(2*tower)+Math.min(x,anchor)-d);
    const end=s<0?(upper?westUpper:west):(upper?eastUpper:east);
    return deck+(end-deck)*clamp((x-anchor)/(limit(s,upper)-anchor));
  }
  const width=(s:number)=>edge+3.2*clamp((19-Math.abs(Math.abs(s)-tower))/12);
  function height(x:number,z:number) {
    const s=station(x,z),d=Math.abs(side(x,z)),upper=d>=inner&&d<=outer+.25;
    if(Math.abs(s)<=limit(s,upper)&&d<=width(s))return level(s,upper);
    return undefined;
  }
  function suppress(r:Road) {
    // Only one of the OSM carriageways is named. Preserve FDR Drive and
    // local streets which cross underneath the approaches.
    if(!r.name.startsWith("Manhattan Bridge") &&
       (!r.bridge || r.name || (r.kind!=="arterial" && r.kind!=="path")))return false;
    const p=station(r.x1,r.z1),q=station(r.x2,r.z2),s=(p+q)/2;
    const d=Math.abs(side((r.x1+r.x2)/2,(r.z1+r.z2)/2));
    return Math.abs(s)<=limit(s,r.kind!=="path"&&d>=inner)&&d<=width(s)+1 &&
      ((r.kind==="path" && r.name==="Manhattan Bridge") ||
        Math.abs(p-q)>.85*Math.hypot(r.x2-r.x1,r.z2-r.z1));
  }
  function omit(home:Building) {
    const s=Math.abs(station(home.x,home.z)),d=Math.abs(side(home.x,home.z));
    return (Math.abs(s-tower)<8&&d<7&&home.height>80) ||
      (Math.abs(s-anchor-24)<10&&d<24&&home.height<=35);
  }

  const saddle=98.3;
  for(const sign of [-1,1]){
    const s=sign*tower,deck=level(s);
    // A broad stone river pier carries a narrow transverse steel frame.
    box(s,-7,0,16,10,42,stone);
    box(s,3,0,14,2,40,trim);
    box(s,5,0,12,4,39,stone);
    box(s,9,0,11,1,38,trim);
    for(const dir of [-1,1]){
      const d=dir*outer;
      box(s,10,d,6,saddle-10,3.5,blue);
      for(const f of [-1,1]){
        box(s+f*2.95,10,d,.28,87,4,light);
        box(s,10,d+f*1.78,6.2,87,.31,navy);
      }
      for(let j=0;j<11;j++){
        const h=10+7.8*j;
        box(s,h,d,6.6,.65,4.2,light);
        for(const f of [-1,1]){
          beam(b,at(s-3,h,d+f*1.99),at(s+3,h+7.8,d+f*1.99),.31,blue);
          beam(b,at(s+3,h,d+f*1.99),at(s-3,h+7.8,d+f*1.99),.31,blue);
        }
      }
      box(s,96.6,d,7,2.1,4.6,light);
      box(s,98.7,d,5,1,3.8,navy);
      for(const f of [-1,1]) {
        box(s+f*1.7,99.7,d,1.95,1.45,2.6,blue);
        box(s+f*1.7,101.15,d,1.3,1.27,1.6,light);
      }
    }
    for(const dir of [-1,1])box(s,97.9,dir*inner,4.2,.76,2.1,navy);
    for(const [lo,hi,count] of [[11,deck-2,2],[56,96.8,3]] as const){
      for(let j=0;j<=count;j++){
        const h=lo+j*(hi-lo)/count;
        box(s,h-1,0,5.3,1.9,29,blue);
        box(s,h+.82,0,5.8,.28,29,light);
        if(j===count)break;
        for(const f of [-1,1])for(const dir of [-1,1])
          beam(b,at(s+f*2.3,h,dir*13),at(s+f*2.3,h+(hi-lo)/count,-dir*13),.85,blue);
      }
    }

    // Cable anchor houses flank the tracks with a through opening.
    const end=sign*(anchor+24),y=level(end+sign*30)-.85;
    box(end,-4,0,59,y+1.9,47,stone);
    box(end,y-2.1,0,60,.65,48,trim);
    for(const dir of [-1,1]){
      box(end,y-1.45,dir*21,34,10.4,5.2,stone);
      box(end,y+8.95,dir*21,35,1.05,5.8,trim);
      for(let i=-1;i<=1;i++)box(end+i*14,y-2.1,dir*23.6,2.7,11,1.4,trim);
    }
    for(let i=anchor+78;i<limit(sign,false)-16;i+=43){
      const p=sign*i,h=level(p)-2.05;
      for(const dir of [-1,1])box(p,-3,dir*11,3.8,h+2,3.6,stone);
      box(p,h-1,0,4,1,31,blue);
    }
    for(const d of [-outer,-inner,inner,outer]){
      for(const span of [-tower,anchor-tower]){
        const wire=(t:number)=>{
          const p=sign*(tower+t*span);
          const y=span<0?53+(saddle-53)*(1-t)**2:saddle+(level(sign*anchor,true)-saddle)*t-22*t*(1-t);
          return at(p,y,d);
        };
        for(let j=0;j<25;j++){
          const t=j/25,p=sign*(tower+t*span);
          beam(b,wire(t),wire((j+1)/25),20.75*ft/12,cable);
          if(j)beam(b,wire(t),at(p,level(p,true),d),.117,light);
        }
      }
    }
  }
  // Use common stations for the deck mesh, track beds, and truss nodes.
  const knots=[-941,-893,870,913];
  for(let s=-880;s<870;s+=16)knots.push(s);
  knots.sort((a,b)=>a-b);
  for(let i=1;i<knots.length;i++) {
    const p=knots[i-1]!,q=knots[i]!,main=p>=-893&&q<=870;
    const point=(s:number,d:number,h=0,upper=false)=>at(s,level(s,upper)+h,d);
    function band(d:number,w:number,h:number,ink:number,upper=false,end=q){
      b.quad(point(p,d-w,h,upper),point(p,d+w,h,upper),point(end,d+w,h,upper),point(end,d-w,h,upper),ink);
    }
    if(main){
      band(0,outer,0,road);
      band(0,outer,-2.1,navy);
      for(const d of [-1.77,1.77])band(d,.085,.04,paint,false,p+Math.min(4,q-p));
    }
    for(const dir of [-1,1]){
      const d=dir*(inner+outer)/2;
      band(d,(outer-inner)/2,0,road,true);
      band(d,(outer-inner)/2,-.72,navy,true);
      band(d,.087,.04,paint,true,p+Math.min(4,q-p));
      for(const line of [dir*inner,dir*outer]){
        b.quad(point(p,line,-.72,true),point(q,line,-.72,true),point(q,line,.8,true),point(p,line,.8,true),blue);
        if(!main)continue;
        beam(b,point(p,line),point(p,line,.8,true),.27,blue);
        beam(b,point(p,line,0,i%2===0),point(q,line,0,i%2!==0),.37,blue);
      }
      if(!main)continue;
      band(d,3.9,.02,navy);
      for(const r of [-2.63,-1.19,1.19,2.63])band(d+r,.09,.1,rail);
      const walk=(s:number,h:number)=>point(s,dir*width(s),h);
      b.quad(point(p,dir*outer),point(q,dir*outer),point(q,dir*outer,.15),point(p,dir*outer,.15),navy);
      b.quad(point(p,dir*outer,.15),point(q,dir*outer,.15),walk(q,.15),walk(p,.15),trim);
      b.quad(walk(p,.15),walk(q,.15),walk(q,-2.1),walk(p,-2.1),blue);
      b.quad(point(p,dir*outer,-2.1),point(q,dir*outer,-2.1),walk(q,-2.1),walk(p,-2.1),navy);
      beam(b,walk(p,1.3),walk(q,1.3),.17,light);
      beam(b,walk(p,.12),walk(p,1.3),.18,blue);
    }
  }
  for(const s of [-893,870]){
    const y=level(s);
    b.quad(at(s,y,-edge),at(s,y,edge),at(s,y-2.1,edge),at(s,y-2.1,-edge),blue);
  }
  for(const s of [-941,913])for(const dir of [-1,1]){
    const y=level(s,true);
    b.quad(at(s,y,dir*inner),at(s,y,dir*outer),at(s,y-.72,dir*outer),at(s,y-.72,dir*inner),blue);
  }
  const mesh=new T.Mesh(b.geometry(),masonry());
  mesh.castShadow=mesh.receiveShadow=true;
  return {mesh,height,suppress,omit};
}
