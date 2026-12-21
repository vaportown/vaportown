// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { Building } from "./buildings";
import { hash } from "./districts";
import { frame,type Blocks,type Point } from "./mesh";

type Axis={u:number;v:number;cx:number;cz:number;span:number;depth:number};

// Split each triangle at the ridge. A gable can follow a bay or a rear
// extension without stretching a rectangular roof across the neighbours.
// The surveyed height is the ridge, regardless of the camera or road LOD.
export function gable(b:Blocks,f:Axis,y:number,rise:number,wall:number,roof:number,trim:number,detail:number,shed=false) {
  const {u,v,cx,cz,depth}=f;
  const side=(p:Point)=>-(p[0]-cx)*v+(p[2]-cz)*u;
  const lift=(p:Point):Point=>[p[0],y+rise*Math.max(0,shed?.5+side(p)/depth:1-Math.abs(side(p))*2/depth),p[2]];
  function cross(a:Point,c:Point):Point {
    const t=side(a)/(side(a)-side(c));
    return [a[0]+t*(c[0]-a[0]),y+rise,a[2]+t*(c[2]-a[2])];
  }
  function end(a:Point,c:Point) {
    const p=lift(a),q=lift(c);
    if(p[1]>y+.00001)b.triangle(a,p,c,wall);
    if(q[1]>y+.00001)b.triangle(p,q,c,wall);
    if(detail && Math.abs(side(c)-side(a))>.25){
      const len=Math.hypot(q[0]-p[0],q[2]-p[2]);
      const dx=.025*(q[2]-p[2])/len,dz=.025*(p[0]-q[0])/len;
      const board=(t:Point,drop:number):Point=>[t[0]+dx,t[1]-drop,t[2]+dz];
      b.quad(board(p,.12),board(q,.12),board(q,0),board(p,0),trim);
    }
  }
  return {
    edge(a:Point,c:Point) {
      if(!shed && side(a)*side(c)<0){
        const cut=cross(a,c);
        cut[1]=y;
        end(a,cut);end(cut,c);
      }else end(a,c);
    },
    face(a:Point,c:Point,d:Point) {
      const p=lift(a),q=lift(c),r=lift(d);
      // Pick the lone vertex. The other two form the opposite trapezoid.
      const l=side(a)>0,m=side(c)>0,n=side(d)>0;
      const lo=Math.min(side(a),side(c),side(d)),hi=Math.max(side(a),side(c),side(d));
      if(shed || lo>=-1e-7 || hi<=1e-7){b.roof(p,q,r,roof,u,v,true);return;}
      const [s,t,w]=m===n?[p,q,r]:n===l?[q,r,p]:[r,p,q];
      const i=cross(s,t),j=cross(s,w);
      b.roof(s,i,j,roof,u,v,true);
      if(Math.abs(side(t))>1e-6)b.roof(i,t,w,roof,u,v,true);
      if(Math.abs(side(w))>1e-6)b.roof(i,w,j,roof,u,v,true);
    },
  };
}

// A surveyed roof type takes precedence over a regional guess. The
// long axis is inferred. Avoid bridging courtyards or enclosing a setback.
export function mappedRoof(b:Blocks,h:Building,f:Axis,top:number,wall:number,roof:number,trim:number,detail:number){
  const shape=h.roofShape;
  if(!shape || shape==="flat" || h.holes?.length || h.parts?.length || h.outline.length>96 ||
    h.height<2 || Math.min(f.depth,f.span)<1.6)return;
  const rise=Math.min(h.height*.29,Math.min(f.depth,f.span)*(shape==="dome"?.46:.275),shape==="dome"?32:8);
  const base=top-rise;
  if(shape==="gabled" || shape==="skillion")
    return {rise,cover:gable(b,f,base,rise,wall,roof,trim,detail,shape==="skillion")};

  const p=h.outline;
  let x=0,z=0;
  for(let i=0;i<p.length;i+=2){
    const j=(i+2)%p.length,k=(i+4)%p.length;
    if((p[j]!-p[i]!)*(p[k+1]!-p[j+1]!)<(p[j+1]!-p[i+1]!)*(p[k]!-p[j]!))return;
    x+=p[i]!;z+=p[i+1]!;
  }
  x*=2/p.length;z*=2/p.length;
  const {u,v}=f;
  // Fan a convex roof from its interior vertex mean. A rectangular hip
  // ends in a ridge, and a dome gets horizontal rings around its spring.
  const hip=shape==="hipped" && p.length===8 && f.span>f.depth &&
    Math.abs(f.span*f.depth-Math.abs((p[2]!-p[0]!)*(p[7]!-p[1]!)-(p[3]!-p[1]!)*(p[6]!-p[0]!)))<.05;
  const rings=shape==="dome"?(detail?8:4):1;
  const at=(i:number,k:number):Point=>{
    const a=Math.PI*.5*k/rings,dx=p[i]!-x,dz=p[i+1]!-z;
    if(k===rings){
      const t=hip?Math.sign(u*dx+v*dz)*(f.span-f.depth)/2:0;
      return [x+t*u,top,z+t*v];
    }
    return [x+dx*Math.cos(a),base+rise*Math.sin(a),z+dz*Math.cos(a)];
  };
  // Emit after shell has bound this footprint's paint and survey sample.
  function cap(){
    for(let i=0;i<p.length;i+=2){
      const j=(i+2)%p.length;
      for(let k=0;k<rings;k++){
        const a=at(i,k),c=at(i,k+1),d=at(j,k+1),e=at(j,k);
        if(c[0]===d[0] && c[2]===d[2])b.roof(a,c,e,roof,u,v,true);
        else b.roof(a,c,d,roof,u,v,true,e);
      }
    }
  }
  return {rise,cover:{cap}};
}

export function storeys(home:Building,eave:number,average:number){
  const n=home.levels;
  return n && Number.isInteger(n) && n>=1 && n<=240 && eave/n>=1.8 && eave/n<9?
    n:Math.max(1,Math.round(eave/average));
}

// A disk clear of every exterior and courtyard wall bounds each cluster.
// Test the whole perimeter even on a bent rear wing. Never spread a row
// of accessories across a light well.
function fits(b:Blocks,h:Building,x:number,z:number,r:number) {
  let inside=false;
  for(const p of [h.outline,...(h.holes??[])])for(let i=0,j=p.length-2;i<p.length;j=i,i+=2) {
    const a=p[j]!,c=p[j+1]!,u=p[i]!-a,v=p[i+1]!-c;
    if((c>z)!==(c+v>z) && x<a+(z-c)*u/v)inside=!inside;
    const t=Math.min(1,Math.max(0,((x-a)*u+(z-c)*v)/(u*u+v*v||1)));
    if((x-a-t*u)**2+(z-c-t*v)**2<r*r)return false;
  }
  return inside && !b.occupied(h.id,x,z);
}

const light=0xf6e2bb,metal=0x46565b,slate=0x3c5665;
export function fittings(b:Blocks,h:Building,y:number,f:Axis,detail:number,trim:number) {
  if(!detail || h.height<3.8 || h.height>35 || h.parts?.length || f.depth<3.5 ||
    f.span<5 || h.outline.length>112 || (h.holes?.length??0)>4)return;
  const roll=(s:number)=>hash(h.id%65536,Math.floor(h.id/65536),s);
  const {u,v,cx,cz,span,depth}=f;
  const pick=roll(870),flip=roll(871)<.5?1:-1;
  if(pick<.105)return;
  const {at,box}=frame(b,cx,y,cz,u,v);
  const patch=(a:number,d:number,r:number)=>{
    const [x,,z]=at(a,0,d);
    return fits(b,h,x,z,r);
  };
  // One compact group and an optional flue, leaving room for maintenance.
  let a=flip*Math.min(span*(.09+.155*roll(872)),7);
  const d=(roll(873)-.5)*Math.min(2,depth*.27);
  const large=pick>.46 && depth>5.9;
  const rad=large?2.65:1.43;
  if(!patch(a,d,rad)){
    a=0;
    if(!patch(a,d,rad))return;
  }
  if(!large){
    // Glazed monitor, flashed curb, and a central mullion.
    const w=1.25+roll(875)*.77;
    box(a,0,d,w+.2,.26,1.38,trim);
    box(a,.26,d,w,.11,1.18,metal);
    for(const sign of [-1,1]){
      const p=(s:number,k:number)=>at(a+s*w*.46,k?.59:.37,d+sign*(k?.034:.54));
      b.quad(p(-1,0),p(1,0),p(1,1),p(-1,1),sign<0?0x6096a8:0x99c7ce);
      b.triangle(at(a+sign*w*.46,.37,d-.54),at(a+sign*w*.46,.37,d+.54),
        at(a+sign*w*.46,.59,d),slate);
    }
    box(a,.54,d,w,.09,.1,light);
  }else if(pick<.68){
    // Blue-black modules on raised rails, separated by a pale busbar.
    for(const end of [-1,1])box(a+end*1.38,0,d,.12,.25,2.67,metal);
    box(a,.25,d,4,.1,2.76,0xc4d3cf);
    for(let i=-1;i<=1;i++)for(const j of [-1,1]){
      const x=a+i*1.3,z=d+j*.665;
      b.quad(at(x-.62,.37,z-.63),at(x+.62,.37,z-.63),at(x+.62,.37,z+.63),
        at(x-.62,.37,z+.63),i===j?0x305272:0x243e5d);
    }
  }else if(pick<.86){
    // Set a small stair head against a low louvred air handler.
    box(a-.55,0,d,2.35,1.42,2.19,0xc39776);
    box(a-.55,1.42,d,2.54,.16,2.37,slate);
    box(a+1.14,0,d,.91,.65,1.7,0xbbcbc7);
    box(a+1.14,.65,d,.72,.07,1.49,metal);
    if(detail===2)for(let i=-2;i<=2;i++)box(a+1.14,.72,d+i*.27,.76,.05,.085,0xb9b9ac);
  }else{
    // Sedum trays with a strip of cedar between planting rows.
    box(a,0,d,3.87,.16,3.02,0xc78b5e);
    for(const sign of [-1,1]){
      box(a,.16,d+sign,.98*3.87,.32,1,0x79513c);
      for(let j=-1;j<=1;j++)box(a+j*1.2,.48,d+sign,1.19,.2+.3*roll(900+j+sign*7),.93,
        j===sign?0x93b54e:j?0x488052:0x6f9d47);
    }
  }
  const end=-flip*Math.min(.31*span,8),side=(roll(887)<.5?-1:1)*depth*.28;
  if(detail===2 && roll(885)<.55 && Math.abs(a-end)>rad+.7 && patch(end,side,.78)){
    box(end,0,side,.68,1.1,.85,0xb35d40);
    box(end,1.1,side,.8,.14,.98,light);
    for(const j of [-1,1])box(end,1.24,side+j*.22,.27,.26,.27,0x824430);
  }
}

// Short returns at corners avoid long mitres at acute angles. A low wall
// and a cap catch light without adding a full box for each surveyed edge.
export function coping(b:Blocks,h:Building,y:number,trim:number) {
  const p=h.outline;
  if(h.height<4 || h.height>65 || p.length>64 || h.parts?.length)return;
  const top=y+.21+.22*hash(h.x,h.z,905);
  for(let i=0;i<p.length;i+=2){
    const j=(i+2)%p.length,x=p[i]!,z=p[i+1]!,dx=p[j]!-x,dz=p[j+1]!-z;
    const len=Math.hypot(dx,dz);
    if(len<1.45)continue;
    const a=dx/len,c=dz/len;
    const at=(s:number,dy:number,d:number):Point=>[x+s*a-d*c,dy,z+s*c+d*a];
    b.quad(at(0,y,.025),at(0,top,.025),at(len,top,.025),at(len,y,.025),trim);
    b.quad(at(.12,y,.22),at(.12,top,.22),at(len-.12,top,.22),at(len-.12,y,.22),0x807569);
    b.quad(at(0,top,.025),at(.12,top,.22),at(len-.12,top,.22),at(len,top,.025),trim);
    for(const s of [0,len]){
      const t=s?len-.12:.12;
      b.quad(at(s,y,.025),at(t,y,.22),at(t,top,.22),at(s,top,.025),trim);
    }
  }
}
