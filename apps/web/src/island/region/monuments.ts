// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { Building } from "./buildings";
import {frame,type Blocks,type Point} from "./mesh";
import {roomCode} from "./room-lights";
import {beacon} from "./night-buildings";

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
  beacon(b,[x,y+468,z],468);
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
  beacon(b,p(0,330,0),330);
}

// Vertices from the DataSF outlines give the street axes of both halls.
// Use raised stone bands around recessed glazing to keep the arcades
// legible when each bay is only a few pixels wide.
type At=ReturnType<typeof frame>["at"];
function arch(b:Blocks,at:At,x:number,y:number,d:number,r:number,h:number,ink:number,detail:number){
  const spring=y+h-r;
  b.quad(at(x-r,y,d),at(x-r,spring,d),at(x+r,spring,d),at(x+r,y,d),ink);
  const n=detail?8:4;
  const edge=(j:number)=>at(x+r*Math.cos(Math.PI*j/n),spring+r*Math.sin(Math.PI*j/n),d);
  for(let j=0;j<n;j++)b.triangle(at(x,spring,d),edge(j),edge(j+1),ink);
}

// https://www.sf.gov/sites/default/files/2021-12/12746-DocentPresentation.pdf#page=6
const hallTop=307.5*.3048;
function cityHall(b:Blocks,x:number,y:number,z:number,detail:number){
  const {at,box}=frame(b,x,y,z,.15853,.98735);
  const stone=0xd4c9b8,cream=0xf8ecce,trim=0xaa9e90,glass=0x36515f;
  const lead=0x657484,gold=0xeab855;
  box(0,-9,0,124,14,86,trim);
  box(0,5,0,123.8,17.5,85.8,stone);
  box(0,22.5,0,125,1,87,cream);
  box(0,23.5,0,123.4,2.9,85.6,stone);
  box(0,26.4,0,122,.35,85,lead);
  for(const s of [-1,1]){
    // Two glazed light courts flank the dome.
    box(s*36,26.7,0,23,.6,48,trim);
    box(s*36,27.3,0,21,.4,46,glass);
    if(detail)for(let i=-5;i<=5;i++)box(s*36,27.7,i*4,21,.2,.22,cream);
    for(const side of [-1,1]){
      const w=s*36,d=43*side;
      b.quad(at(w-20,5,d),at(w-20,22,d),at(w+20,22,d),at(w+20,5,d),stone,10,3,0,2);
      for(let i=-5;i<=5;i++)box(w+4*i,5,d,1.1,17.5,1.3,cream);
      if(detail)for(let i=-4;i<=4;i++)arch(b,at,w+4*i+2,.3,43.06*side,1.05,4.1,glass,1);
      const a=s*54,c=side*32;
      box(a,-5,c,19,32,23.5,stone);
      b.quad(at(a-8,5,43.82*side),at(a-8,22,43.82*side),
        at(a+8,22,43.82*side),at(a+8,5,43.82*side),stone,4,3,0,2);
      b.quad(at(s*63.57,5,c-10),at(s*63.57,22,c-10),
        at(s*63.57,22,c+10),at(s*63.57,5,c+10),stone,5,3,0,2);
      for(const level of [4.5,22.25])box(a,level,c,19.7,.68,24.1,cream);
      if(detail)for(let k=-1.5;k<=1.5;k++){
        arch(b,at,a+k*4,.3,43.83*side,1.05,4.1,glass,1);
        box(a+k*4,23.7,43.82*side,1.6,1.6,.16,glass);
      }
      box(s*54,27,side*32,19.5,.7,24,cream);
      box(s*54,27.7,side*32,18.2,.6,22.2,lead);
    }
    const end=62.05*s;
    b.quad(at(end,5,-20),at(end,22,-20),at(end,22,20),at(end,5,20),stone,10,3,0,2);
    // Matching porticos on the plaza and Van Ness sides.
    box(0,-5,44*s,29,28.7,4,stone);
    box(0,-3,46*s,24,8,4,trim);
    for(const i of [-1,0,1])arch(b,at,6*i,.12,48.08*s,1.83,4.65,glass,detail);
    for(let i=-3;i<=3;i++){
      arch(b,at,i*3.55,5.4,46.06*s,1.31,15.5,glass,detail);
      if(detail)for(const level of [10,15])box(i*3.55,level,46.12*s,2.7,.48,.3,trim);
    }
    for(let i=-3.5;i<=3.5;i++){
      box(i*3.55,5,47*s,1.53,16.6,1.53,cream);
      if(detail)box(i*3.55,20.4,47*s,2.18,1.3,2.18,stone);
    }
    box(0,21.6,46*s,30,2.1,5.6,cream);
    const left=at(-15,23.7,48.8*s),right=at(15,23.7,48.8*s),peak=at(0,29,48.8*s);
    b.triangle(left,right,peak,stone);
    b.triangle(at(-15,23.7,41*s),at(15,23.7,41*s),at(0,29,41*s),stone);
    if(detail)for(let k=-5;k<=5;k++)
      box(k*1.8,24.35,s*48.86,1.32,2.62-.38*Math.abs(k),.24,cream);
    for(const k of [-1,1]){
      const a=k<0?left:right;
      b.quad(a,peak,at(0,29,41*s),at(k*15,23.7,41*s),lead);
      beam(b,a,peak,.54,cream);
    }
  }
  const n=detail?48:24;
  const band=(h:number,r:number,t:number,s:number,c:number)=>ring(b,x,z,y+h,r,y+t,s,c,n);
  band(26.6,22,30,22,stone);
  band(30,22,30,18,cream);
  band(30,18,45,18,glass);
  for(let i=0;i<24;i++){
    const c=Math.cos(i*tau/24),s=Math.sin(i*tau/24);
    b.box(x+19*c,y+30,z+19*s,2.6,15,1.8,stone,c,s);
    if(detail)b.box(x+19*c,y+43.3,z+19*s,3.4,1.7,2.9,cream,c,s);
  }
  band(45,18,45,21,trim);
  band(45,21,46.5,21,cream);
  band(46.5,21,46.5,18.5,stone);
  band(46.5,18.5,51,18.5,stone);
  if(detail){
    band(48,18.54,48.34,18.54,trim);
    for(let i=0;i<12;i++){
      const c=Math.cos(i*tau/12),s=Math.sin(i*tau/12);
      b.box(x+18.52*c,y+48.7,z+18.52*s,.32,1.6,2.7,glass,c,s);
      b.box(x+18.52*c,y+50.3,z+18.52*s,.64,.37,3.4,gold,c,s);
    }
  }
  band(51,18.5,51.8,19,gold);
  // A ribbed shell with a steep spring and a flatter crown.
  const shell=[[51.8,19],[57,18.7],[62,17.8],[67,15.8],[71,13],[74,9.3],[76,5]] as const;
  for(let i=1;i<shell.length;i++){
    const [h,r]=shell[i-1]!,[t,s]=shell[i]!;
    band(h,r,t,s,lead);
    for(let k=0;k<12;k++){
      const u=Math.cos(k*tau/12),v=Math.sin(k*tau/12);
      beam(b,[x+u*r,y+h,z+v*r],[x+u*s,y+t,z+v*s],.37,trim);
    }
  }
  band(76,5,77,5,gold);
  band(77,5,78,3.3,stone);
  band(78,3.3,84,3.3,glass);
  for(let i=0;i<8;i++){
    const a=i*tau/8;
    b.box(x+3.47*Math.cos(a),y+78,z+3.47*Math.sin(a),.83,6,.83,gold);
  }
  band(84,3.3,84.7,4.1,gold);
  band(84.7,4.1,87.5,3.1,lead);
  band(87.5,3.1,89,.92,gold);
  band(89,.92,hallTop,0,gold);
}

// Planning records the tower at 235 ft with a flagstaff. Use the
// marketplace's 245 ft as the overall height including the mast.
// https://sfplanninggis.org/docs/landmarks_and_districts/LM90.pdf#page=5
// https://www.ferrybuildingmarketplace.com/about/
const ferryTop=245*.3048;
function ferryBuilding(b:Blocks,x:number,y:number,z:number,detail:number){
  const {at,box}=frame(b,x,y,z,-.59048,-.80705);
  const stone=0xbbaea0,sand=0xdaceb7,cream=0xf6e8ca,roof=0x6b7779,blue=0x7aabbd;
  const ink=0x232e3a,glass=0x425663;
  box(0,-9,0,202,23.8,48,stone);
  box(0,14.8,0,202.4,.7,48.7,sand);
  box(0,15.5,0,201,.24,47.5,roof);
  // The glazed nave runs the length of the central hall.
  box(0,15.7,0,201.1,2,14.6,glass);
  for(const s of [-1,1]){
    b.quad(at(-100.55,17.7,7.3*s),at(-100.55,20.4,0),
      at(100.55,20.4,0),at(100.55,17.7,7.3*s),blue);
    b.triangle(at(s*100.55,17.7,-7.3),at(s*100.55,20.4,0),at(s*100.55,17.7,7.3),sand);
    if(detail)for(let i=-16;i<=16;i++){
      beam(b,at(i*6.2,17.7,7.3*s),at(i*6.2,20.4,0),.15,cream);
      box(i*6.2,15.72,s*15.5,.14,.18,16.4,0x979d9b);
    }
    b.quad(at(101.06*s,1,-22),at(101.06*s,14,-22),at(101.06*s,14,22),at(101.06*s,1,22),stone,11,3,0,2);
    for(const side of [-1,1]){
      box(s*61,4.5,side*24,79,.5,1.65,sand);
      for(let i=0;i<11;i++){
        const a=s*(26+i*7.08);
        arch(b,at,a,5.3,24.06*side,2.68,8.7,glass,detail);
        b.quad(at(a-2.6,.4,24.06*side),at(a-2.6,4.4,24.06*side),
          at(a+2.6,4.4,24.06*side),at(a+2.6,.4,24.06*side),glass);
        if(detail){
          box(a,.4,24.15*side,.23,4,.19,sand);
          box(a,9.2,24.15*side,5.4,.28,.19,sand);
          for(const k of [-1,1])box(a+k*.92,5.3,24.15*side,.18,8.55,.19,sand);
        }
      }
    }
  }
  // The central pavilion projects towards Market Street.
  box(0,-5,27.8,44,22.5,10.6,sand);
  box(0,17.5,27.8,45,1.2,11.5,cream);
  for(let i=-2;i<=2;i++){
    arch(b,at,8*i,.1,33.18,2.9,13.9,ink,detail);
    if(detail){
      box(8*i,5,33.26,5.9,.42,.3,stone);
      for(const k of [-1,0,1]){
        box(8*i+1.83*k,.2,33.29,1.72,4.78,.16,0x74503c);
        box(8*i+1.83*k,1.3,33.41,1.44,3.4,.11,glass);
        box(8*i+1.83*k,5.2,33.26,.17,8-.35*Math.abs(k),.24,stone);
      }
      box(8*i,10.5,33.26,5.9,.26,.3,stone);
    }
  }
  for(let i=-2.5;i<=2.5;i++)for(const k of [-1,1])
    box(8*i+k*.57,.05,33.45,.8,15.45,.8,cream);
  box(0,15.5,33.45,43.5,.74,1.1,stone);
  box(0,16.24,33.45,44,.33,1.3,cream);
  const center=24;
  box(0,15.6,center,11.8,29.8,11.8,stone);
  box(0,45.4,center,12.8,1.4,12.8,sand);
  box(0,46.8,center,11.6,10.4,11.6,stone);
  box(0,57.2,center,13,1.5,13,cream);
  box(0,58.7,center,8,6.9,8,stone);
  box(0,65.6,center,8.8,1.1,8.8,sand);
  const [cx,cy,cz]=at(0,0,center);
  for(let i=0;i<4;i++){
    const u=Math.cos(i*tau/4),v=Math.sin(i*tau/4);
    const face:At=(a,h,d)=>at(a*u-d*v,h,center+a*v+d*u);
    for(const k of [-1,0,1]){
      arch(b,face,k*2.7,22.5,5.96,.89,11.1,glass,detail);
      arch(b,face,k*3.2,47.2,5.86,1.14,8.9,ink,detail);
    }
    arch(b,face,0,59.1,4.06,2.15,5.7,glass,detail);
    const n=detail?32:16;
    const dial=(a:number,r:number,d:number)=>face(r*Math.sin(a),40+r*Math.cos(a),d);
    for(let j=0;j<n;j++){
      const a=tau*j/n,t=tau*(j+1)/n;
      b.triangle(dial(0,0,6),dial(a,3.35,6),dial(t,3.35,6),cream);
      b.quad(dial(a,3.35,6),dial(a,3.71,6),dial(t,3.71,6),dial(t,3.35,6),ink);
    }
    if(detail)for(let j=0;j<12;j++){
      const a=tau*j/12;
      b.quad(dial(a-.04,2.6,6.06),dial(a-.04,3.24,6.06),dial(a+.04,3.24,6.06),dial(a+.04,2.6,6.06),ink);
    }
    beam(b,dial(0,0,6.16),dial(tau/6,3.15,6.16),.135,ink);
    beam(b,dial(0,0,6.16),dial(-tau*.15,2.28,6.16),.16,ink);
    const [a,h,d]=face(5.4,18.7,5.4);
    b.box(a,h,d,1.38,26.7,1.38,sand,.59048,.80705);
    b.box(a,cy+58.7,d,.95,3.24,.95,cream,.59048,.80705);
  }
  ring(b,cx,cz,cy+66.7,4,cy+69.6,2.8,roof,16);
  ring(b,cx,cz,cy+69.6,2.8,cy+235*.3048,.25,roof,16);
  ring(b,cx,cz,cy+235*.3048,.25,cy+ferryTop,0,ink,8);
}

// Match both the mapped site and the footprint. A neighbouring kiosk or
// a new survey with a different layout should keep its generic geometry.
function landmark(home:Building,lon:number,lat:number) {
  const {minX,maxX,minZ,maxZ}=home,w=maxX-minX,d=maxZ-minZ;
  if(home.id===41 && Math.abs(lon+122.419226)<.00008 && Math.abs(lat-37.779277)<.00008 &&
      w>103 && w<107 && d>136 && d<140)return "hall";
  if(home.id===58 && Math.abs(lon+122.393418)<.00008 && Math.abs(lat-37.795552)<.00008 &&
      w>157 && w<161 && d>190 && d<194)return "ferry";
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
    case "hall":return hallTop;
    case "ferry":return ferryTop;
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
    case "hall":
      b.paint(home,0,roomCode({...home,occupancy:"civic"},"loft",true));
      cityHall(b,x,y,z,detail);
      break;
    case "ferry":
      b.paint(home,0,roomCode({...home,occupancy:"civic"},"loft",true));
      ferryBuilding(b,x,y,z,detail);
      break;
    case "coit":coit(b,x,y,z+9.44,detail);break;
    case "pearl":pearl(b,x+9,y,z+5,detail);break;
    case "eiffel":eiffel(b,x-(lon-2.2945)*73385,y,z-(48.85826-lat)*111200,detail);break;
    case "pier":break;
    default:return false;
  }
  return true;
}
