// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { Building } from "./buildings";
import type { Blocks, Point } from "./mesh";

const tau=2*Math.PI;

// Join two horizontal rings, including solid caps where a radius goes to zero.
function ring(b:Blocks,x:number,z:number,y:number,r:number,top:number,s:number,ink:number,n:number) {
  const at=(i:number,h:number,w:number):Point=>[x+w*Math.cos(tau*i/n),h,z+w*Math.sin(tau*i/n)];
  for(let i=0;i<n;i++) {
    const p=at(i,y,r),q=at(i,top,s),a=at(i+1,top,s),d=at(i+1,y,r);
    if(!r) b.triangle(p,q,a,ink);
    else if(!s) b.triangle(p,q,d,ink);
    else b.quad(p,q,a,d,ink);
  }
}

// Solid members keep their thickness when seen edge on. Ends meet the
// interior of a deck, a joint, or another member.
function beam(b:Blocks,p:Point,q:Point,r:number,ink:number,n=4) {
  const dx=q[0]-p[0],dy=q[1]-p[1],dz=q[2]-p[2],len=Math.hypot(dx,dy,dz);
  const d=Math.hypot(dx,dz),u=d?dz/d:1,v=d?-dx/d:0;
  const point=(a:Point,i:number):Point=>{
    const c=r*Math.cos(tau*i/n),s=r*Math.sin(tau*i/n)/len;
    return [a[0]+u*c-v*dy*s,a[1]+(v*dx-u*dz)*s,a[2]+v*c+u*dy*s];
  };
  for(let i=0;i<n;i++) b.quad(point(p,i),point(q,i),point(q,i+1),point(p,i+1),ink);
}

// SF Planning's National Register nomination measures 182 ft above the
// entrance. The DataSF median only reaches the roof of the entrance wing.
// https://commissions.sfplanning.org/hpcpackets/2017-015688FED.pdf#page=14
function coit(b:Blocks,x:number,y:number,z:number,detail:number) {
  const chalk=0xe6decb,stone=0xcfc3ab,cream=0xefe6d4;
  const band=(h:number,r:number,t:number,s:number,c:number)=>ring(b,x,z,y+h,r,y+t,s,c,detail?48:24);
  b.box(x-5.2,y-8,z-19.4,22,13,6.4,stone,-.2588,-.9659);
  b.box(x-3.5,y-6,z-13,11,11.5,9.9,chalk,-.2588,-.9659);
  band(-9,11.2,5.6,11.2,chalk);
  band(5.6,11.2,6,11.35,cream);
  band(6,11.35,6,0,stone);
  const n=detail?96:24;
  function flute(i:number,h:number):Point {
    const r=7.7-(h-6)*.039-(detail && i%4===2?.19:0);
    return [x+r*Math.cos(tau*i/n),y+h,z+r*Math.sin(tau*i/n)];
  }
  for(let i=0;i<n;i++)b.quad(flute(i,6),flute(i,42.5),flute(i+1,42.5),flute(i+1,6),chalk);
  band(42.4,6.12,43,6.7,stone);
  band(43,6.7,44,6.7,cream);
  band(44,6.7,44,0,stone);

  // True openings with recessed reveals under the two crowns.
  function arcade(radius:number,base:number,top:number,width:number) {
    const segments=detail?8:4;
    for(let i=0;i<8;i++){
      const a=i*tau/8,c=Math.cos(a),s=Math.sin(a),half=radius*Math.tan(Math.PI/8);
      const point=(w:number,h:number,d=0):Point=>[x+c*(radius-d)-s*w,y+h,z+s*(radius-d)+c*w];
      for(const sign of [-1,1]) {
        const edge=sign*width;
        for(const d of [0,.64]){
          const end=sign*half*(1-d/radius);
          b.quad(point(edge,base,d),point(edge,top,d),point(end,top,d),point(end,base,d),chalk);
        }
        b.quad(point(edge,base),point(edge,top-.38-width),point(edge,top-.38-width,.64),point(edge,base,.64),stone);
      }
      for(let j=0;j<segments;j++) {
        const arch=(k:number,d:number,cap=false)=>{
          const t=Math.PI*k/segments;
          return point(width*Math.cos(t),cap?top:top-.38-width*(1-Math.sin(t)),d);
        };
        for(const d of [0,.64])b.quad(arch(j,d),arch(j,d,true),arch(j+1,d,true),arch(j+1,d),chalk);
        b.quad(arch(j,0),arch(j,.64),arch(j+1,.64),arch(j+1,0),stone);
      }
    }
  }
  arcade(5.92,44,49.7,1.43);
  band(49.7,0,49.7,6.65,stone);
  band(49.7,6.65,50.6,6.65,cream);
  band(50.6,6.65,50.6,0,stone);
  arcade(5.04,50.6,54.7,1.13);
  band(54.7,4.55,54.7,5.72,stone);
  band(54.7,5.72,55.47,5.72,cream);
  band(55.47,5.72,55.47,4.55,cream);
  band(55.47,4.55,54.7,4.55,stone);
}

// The OSM envelope includes three splayed supports. Its centre is 9 m
// west and 5 m north of the shaft. The 56 stacked parts supply axes and
// section heights but approximate the glass spheres with flat steps.
// https://english.shanghai.gov.cn/en-ScenicSpots/20231205/19a5f5184eca45728fd57a4d4c8efc61.html
function pearl(b:Blocks,x:number,y:number,z:number,detail:number) {
  const silver=0xd5d0c5,slate=0x557583,cranberry=0xb84960;
  const n=detail?24:12;
  const band=(h:number,r:number,t:number,s:number,c:number)=>ring(b,x,z,y+h,r,y+t,s,c,n);
  function globe(h:number,r:number,m:number) {
    for(let j=0;j<m;j++){
      const a=Math.PI*(j/m-.5),d=Math.PI*((j+1)/m-.5);
      const belt=j===m/2-1||j===m/2;
      band(h+r*Math.sin(a),j?r*Math.cos(a):0,h+r*Math.sin(d),j+1===m?0:r*Math.cos(d),
        belt?slate:j<m/2?0x943e54:cranberry);
    }
  }
  band(-7,25,6,27,slate);
  band(6,27,8,22,silver);
  band(8,22,8,0,0x999289);
  for(let j=0;j<3;j++) {
    const a=j*tau/3-.136,c=Math.cos(a),s=Math.sin(a);
    const p=(r:number,h:number):Point=>[x+r*c,y+h,z+r*s];
    beam(b,p(9,5),p(9,275),4.5,silver,n/2);
    beam(b,p(-60,-6),p(-5,89),3.5,silver,n/2);
    ring(b,x-55*c,z-55*s,y-5,6,y+6,5,slate,n/2);
    ring(b,x-55*c,z-55*s,y+6,5,y+6,0,silver,n/2);
  }
  globe(96.5,25,detail?18:10);
  globe(274,22.5,detail?18:10);
  for(let j=0;j<6;j++){
    const h=122+j*22.4;
    band(h-4,8,h-1,13,silver);
    band(h-1,13,h+1,13,slate);
    band(h+1,13,h+4,8,silver);
  }
  band(290,4.5,348,4.5,silver);
  globe(348,7,detail?10:6);
  for(let j=0;j<12;j++) {
    const r=j<6?2.45:1.25;
    band(354+j*9.5,r,354+(j+1)*9.5,j===11?0:r,j%2?cranberry:silver);
  }
  band(411,2.45,411,1.25,silver);
}

// https://www.toureiffel.paris/en/the-monument/key-figures
// Align the 125 m square base with the four mapped masonry foundations.
function eiffel(b:Blocks,x:number,y:number,z:number,detail:number) {
  const brown=0x775846,iron=0x957460,gold=0xb3997c,glass=0x595858;
  const u=Math.cos(Math.PI/4-.015),v=Math.sin(Math.PI/4-.015);
  const p=(a:number,h:number,c:number):Point=>[x+a*u-c*v,y+h,z+a*v+c*u];
  const box=(a:number,h:number,c:number,w:number,t:number,ink:number)=>{
    const [cx,cy,cz]=p(a,h,c);
    b.box(cx,cy,cz,w,t,w,ink,u,v);
    const r=w/2;
    b.quad(p(a-r,h,c-r),p(a+r,h,c-r),p(a+r,h,c+r),p(a-r,h,c+r),brown);
  };
  // Height, half-spacing between the legs, and half-width of one leg.
  const sections=[[4,50,11.8],[27,40,9],[55,30.5,7],[83,23,5.6],[115,16,4.6],
    [151,10.5,3.7],[187,7,3],[231,4.6,2.6],[276,3,2.1]] as const;
  for(const a of [-1,1])for(const c of [-1,1]){
    box(a*50,-12,c*50,25,16,0xc5b49a);
    for(let j=1;j<sections.length;j++){
      const [h,d,r]=sections[j-1]!,[t,e,s]=sections[j]!;
      const vertex=(i:number,m:number)=>{
        const mid=d+(e-d)*m,w=r+(s-r)*m;
        return p(a*(mid+(i===0||i===3?-w:w)),h+(t-h)*m,c*(mid+(i<2?-w:w)));
      };
      for(let i=0;i<4;i++) {
        const next=(i+1)%4;
        beam(b,vertex(i,0),vertex(i,1),.24+r*.082,brown);
        if(!detail && (i===0 || i===3))continue;
        const count=detail?2:1;
        for(let k=0;k<count;k++){
          const start=k/count,end=(k+1)/count;
          const w=.14+.032*r;
          beam(b,vertex(i,start),vertex(next,end),w,iron);
          if(detail)beam(b,vertex(next,start),vertex(i,end),w,iron);
          if(detail && k+1===count && t!==55 && t!==115 && t!==276)beam(b,vertex(i,end),vertex(next,end),w,brown);
        }
      }
    }
    const arch=(k:number,cap=false)=>{
      const angle=Math.PI*k/16;
      const l=36*Math.cos(angle),d=36-8*Math.sin(angle);
      return p(a*(a===c?l:d),cap?53.5:24+24*Math.sin(angle),c*(a===c?d:l));
    };
    for(let j=0;j<16;j++){
      beam(b,arch(j),arch(j+1),.95,brown);
      if(detail || j%2===0)beam(b,arch(j),arch(j,true),.38,iron);
    }
  }
  for(const [h,w] of [[57,75],[115,41],[276,17]] as const) {
    if(h===276){
      box(0,h-4,0,w,2.2,brown);
      box(0,h-1.8,0,w-.5,1.8,gold);
      box(0,h,0,w-4,3.5,glass);
      box(0,h+3.5,0,w-2,.7,iron);
      continue;
    }
    // Leave the central well open through the two lower decks.
    for(let j=0;j<4;j++){
      const angle=Math.PI*j/2,c=Math.cos(angle),s=Math.sin(angle);
      const strip=(h:number,size:number,depth:number,t:number,ink:number)=>{
        const at=(a:number,d:number,dy=0)=>p(a*c-d*s,h+dy,a*s+d*c);
        const r=size/2,l=r-depth;
        const lo=at(-r,r),li=at(-l,l),ro=at(r,r),ri=at(l,l);
        const a=at(-r,r,t),d=at(-l,l,t),e=at(r,r,t),f=at(l,l,t);
        b.quad(lo,a,e,ro,ink); b.quad(li,d,f,ri,ink);
        b.quad(a,d,f,e,ink); b.quad(lo,li,ri,ro,brown);
      };
      const depth=w*.22;
      strip(h-4,w,depth,2.2,brown);
      strip(h-1.8,w-.5,depth-.4,1.8,gold);
      strip(h,w-4,depth-3,3.5,glass);
      strip(h+3.5,w-2,depth-1.5,.7,iron);
    }
  }
  box(0,280.2,0,9,6,gold);
  ring(b,x,z,y+286,4.4,y+295,2.6,brown,12);
  ring(b,x,z,y+295,2.6,y+305,1.7,gold,12);
  ring(b,x,z,y+305,1.7,y+330,0,0xbeb6ad,8);
}

// Match both the mapped site and the footprint. A neighbouring kiosk or
// a new survey with a different layout should keep its generic geometry.
function landmark(home:Building,lon:number,lat:number) {
  const {minX,maxX,minZ,maxZ}=home,w=maxX-minX,d=maxZ-minZ;
  if(Math.abs(lon+122.40583)<.00008 && Math.abs(lat-37.80247)<.00008 &&
      w>20 && w<25 && d>38 && d<44)return "coit";
  if(Math.abs(lon-121.495166)<.0001 && Math.abs(lat-31.241937)<.0001 &&
      w>93 && w<104 && d>93 && d<104 && home.height>440)return "pearl";
  if(Math.abs(lon-2.2945)<.0011 && Math.abs(lat-48.85826)<.0008 &&
      w>29 && w<38 && d>29 && d<38) {
    const dx=(lon-2.2945)*73385,dz=(48.85826-lat)*111200;
    // Only the north footing owns the shared ironwork, even on tile seams.
    if(Math.hypot(dx,dz+71)<6)return "eiffel";
    if(Math.hypot(dx,dz-71)<6 || Math.hypot(Math.abs(dx)-71,dz)<6)return "pier";
  }
  return;
}

export function monumentHeight(home:Building,lon:number,lat:number) {
  switch(landmark(home,lon,lat)){
    case "coit":return 55.47;
    case "pearl":return 468;
    case "pier":
    case "eiffel":return 330;
    default:return home.height;
  }
}

export function monument(b:Blocks,home:Building,y:number,lon:number,lat:number,detail:number):boolean {
  const {x,z}=home;
  switch(landmark(home,lon,lat)){
    case "coit":coit(b,x,y,z+9.44,detail);break;
    case "pearl":pearl(b,x+9,y,z+5,detail);break;
    case "eiffel":eiffel(b,x-(lon-2.2945)*73385,y,z-(48.85826-lat)*111200,detail);break;
    case "pier":break;
    default:return false;
  }
  return true;
}
