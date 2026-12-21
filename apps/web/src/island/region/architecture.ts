// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { ShapeUtils, Vector2 } from "three";
import { roomCode } from "./room-lights";
import { elevation } from "./facades";
import { rooftop } from "./rooftops";
import type { Building } from "./buildings";
import { hash, type Style } from "./districts";
import { Blocks, frame, type Point } from "./mesh";
import type { Road } from "./roads";

export function rectangle(id:number,x:number,z:number,width:number,depth:number,height:number,u=1,v=0): Building {
  const outline:number[]=[];
  const dx=(Math.abs(u)*width+Math.abs(v)*depth)/2, dz=(Math.abs(v)*width+Math.abs(u)*depth)/2;
  for (const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]] as const) {
    outline.push(x+(u*width*i-v*depth*j)/2,z+(v*width*i+u*depth*j)/2);
  }
  return {id,x,z,minX:x-dx,maxX:x+dx,minZ:z-dz,maxZ:z+dz,height,outline};
}

export function foot(road:Road,x:number,z:number) {
  const dx=road.x2-road.x1,dz=road.z2-road.z1;
  const t=Math.max(0,Math.min(1,((x-road.x1)*dx+(z-road.z1)*dz)/(dx*dx+dz*dz || 1)));
  return {x:road.x1+t*dx,z:road.z1+t*dz};
}

// Face the nearest street. Prefer a full frontage over a sliver of trim
// on a surveyed outline. Positive winding gives the exterior normal (v,-u).
export function frontage(home:Building,road?:Road) {
  const p=home.outline, target=road && foot(road,home.x,home.z);
  let score=-Infinity, x=home.x,z=home.z,u=1,v=0,width=0,edge=-1;
  for (let i=0;i<p.length;i+=2) {
    const j=(i+2)%p.length, dx=p[j]!-p[i]!,dz=p[j+1]!-p[i+1]!;
    const len=Math.hypot(dx,dz);
    if (len<.2) continue;
    const mx=p[i]!+dx*.5,mz=p[i+1]!+dz*.5;
    const s=target ? ((target.x-mx)*dz-(target.z-mz)*dx)/(Math.max(1,Math.hypot(target.x-mx,target.z-mz))*len)
      +Math.min(len,7)*.14-.013*Math.hypot(target.x-mx,target.z-mz) : len;
    if (s>score) {score=s;x=mx;z=mz;u=dx/len;v=dz/len;width=len;edge=i;}
  }
  let lo=0,hi=0,left=0,right=0;
  for(let i=0;i<p.length;i+=2) {
    const dx=p[i]!-x,dz=p[i+1]!-z, d=-v*dx+u*dz, a=u*dx+v*dz;
    lo=Math.min(lo,d);hi=Math.max(hi,d);left=Math.min(left,a);right=Math.max(right,a);
  }
  return {x,z,u,v,width,edge,depth:hi-lo,span:right-left,
    cx:x+u*(right+left)/2-v*(hi+lo)/2,cz:z+v*(right+left)/2+u*(hi+lo)/2};
}

// DataSF area IDs, from Grove Street south. The corner tower house and its
// six Queen Anne neighbours share a building line and a family of details.
// https://commissions.sfplanning.org/hpcpackets/2021-004327MLS.pdf
const steiner = new Map([
  [52851,0xc68978],[110065,0xa9c6be],[109792,0x9caec2],[112685,0xe2c686],
  [112735,0xba9193],[93068,0x9daa92],[105612,0xd79e72],
]);
const slates=[0x595862,0x635d5c,0x544a48,0x464f58,0x716962,0x716052,0x615957];
const membranes=[0xd1cabc,0xa8a5a1,0xb4aea5,0xdedbd2,0x9a928a,0xccc2b1,0x84837d];
const tiles=[0xb46e50,0xb9825d,0x974f37,0x9e6349];
const palettes = {
  victorian:[0xa1bcbd,0xc47762,0xe4b060,0x719484,0xc69baf,0x87a6c3,0xe3c8a6],
  stucco:[0xead5ae,0xe6c4ae,0xf2dfb4,0xd0ddd2,0xedcfbf,0xadd0cc],
  cottage:[0xc7b699,0xe3d0bc,0xc08469,0x79908b,0xaaa896],
  apartment:[0xd3b695,0xe7dac9,0xb4785d,0xcfb59a,0xcb917d],
  loft:[0xaa6b50,0x8a8e92,0xbe8e72,0xebd4b7,0xccab8d],
  park:[0xe2cfad,0xb5a481,0xac9274],
  highrise:[0x80a4b3,0xc6c9c5,0xc6bcae,0x6c858e,0xd5d2c7,0xead9bb],
};
export function design(b:Building,style:Style) {
  const r = hash(b.x,b.z,11), height=b.height;
  const kind:Style = style==="highrise" || height>32 ? "highrise" : steiner.has(b.id) ? "victorian" : height>12 && style!=="loft" ? "apartment" :
    style==="victorian" && r>.84 ? "cottage" : style==="cottage" && r>.75 ? "stucco" :
    style==="stucco" && r>.81 ? "apartment" : style;
  const palette=palettes[kind];
  const wall=steiner.get(b.id) ?? palette[Math.floor(hash(b.x,b.z,2)*palette.length)]!;
  const roofs=kind==="park" || (kind==="stucco" && r<.27) ? tiles : slates;
  const roof=roofs[Math.floor(hash(b.x,b.z,35)*roofs.length)]!;
  return {kind,wall:b.wallColor??wall,trim:r<.74 || steiner.has(b.id) ? 0xf9ebd1:0x374750,roof:b.roofColor??roof};
}
function loop(p:number[]) {
  const out:Vector2[]=[];
  for(let i=0;i<p.length;i+=2) out.push(new Vector2(p[i]!,p[i+1]!));
  return out;
}

// Keep the cornice line perpendicular to the street, even on an outline
// split into many short edges by the bays, entry porches and corner tower.
function rowFront(home:Building) {
  const u=-.154, v=-Math.sqrt(1-u*u);
  let l=Infinity,r=-Infinity,n=Infinity,s=-Infinity;
  for(let i=0;i<home.outline.length;i+=2) {
    const x=home.outline[i]!,z=home.outline[i+1]!,a=x*u+z*v,d=x*v-z*u;
    l=Math.min(l,a);r=Math.max(r,a);n=Math.min(n,d);s=Math.max(s,d);
  }
  const face=s-(home.id===110065 || home.id===109792 ? 1.7 : home.id===52851 ? 1 : .05);
  return {x:u*(l+r)/2+v*face,z:v*(l+r)/2-u*face,u,v,width:r-l-.5,span:r-l,depth:face-n};
}

// A circle contained in the footprint bounds the penthouse. Concave blocks
// and open courtyards must never get mechanical equipment hanging in midair.
export function core(home:Building) {
  const p=home.outline,{x,z}=home;
  if (home.holes) return 0;
  let d=Infinity,inside=false;
  for(let i=0;i<p.length;i+=2) {
    const j=(i+2)%p.length,a=p[i]!,c=p[i+1]!,u=p[j]!-a,v=p[j+1]!-c;
    const t=Math.min(1,Math.max(0,((x-a)*u+(z-c)*v)/(u*u+v*v||1)));
    d=Math.min(d,(x-a-t*u)**2+(z-c-t*v)**2);
    if ((c>z)!==(c+v>z) && x<a+(z-c)*u/v) inside=!inside;
  }
  return inside ? Math.sqrt(d) : 0;
}

// Shared extrusion keeps exterior and courtyard walls fixed across detail levels.
export function shell(b:Blocks,home:Building,base:number,top:number,wall:number,cap:number,
  stories:number,bayWidth:number,p=home.outline,grounded=true,finish=0,owner=home,style:Style="apartment") {
  const building=owner.id;
  // Deep plinths keep the uphill and downhill corners seated.
  const plinth=Math.min(12,.4+.21*Math.max(home.maxX-home.minX,home.maxZ-home.minZ));
  const lamps=Math.floor(hash(building%65536,Math.floor(building/65536),56)*256);
  b.paint(home,core(home),roomCode(owner,style,grounded));
  let roofU=1,roofV=0,longest=0;
  for(const ring of [p,...(home.holes ?? [])]) {
    for(let i=0;i<ring.length;i+=2) {
      const j=(i+2)%ring.length,x1=ring[i]!,z1=ring[i+1]!,x2=ring[j]!,z2=ring[j+1]!;
      const len=Math.hypot(x2-x1,z2-z1);
      if(len<.01) continue;
      if(len>longest) {longest=len;roofU=(x2-x1)/len;roofV=(z2-z1)/len;}
      const shared=b.occupied(building,(x1+x2)/2+.78*(z2-z1)/len,(z1+z2)/2-.78*(x2-x1)/len);
      const mode=elevation(style,building,i,len,shared,ring!==p,finish);
      const bays=Math.max(1,Math.round(len/(mode===11?4.7:mode===12?5.3:mode===15?3.45:bayWidth)));
      b.quad([x1,base,z1],[x1,top,z1],[x2,top,z2],[x2,base,z2],wall,bays,stories,0,mode,lamps);
      if(grounded) b.quad([x1,base-plinth,z1],[x1,base,z1],[x2,base,z2],[x2,base-plinth,z2],0x817972);
    }
  }
  const outline=loop(p), holes=home.holes?.map(loop)??[], vertices=outline.concat(...holes);
  for (const face of ShapeUtils.triangulateShape(outline,holes)) {
    const a=vertices[face[0]!]!,c=vertices[face[1]!]!,e=vertices[face[2]!]!;
    b.roof([a.x,top,a.y],[e.x,top,e.y],[c.x,top,c.y],cap,roofU,roofV);
  }
}

export function build(b:Blocks,home:Building,base:number,style:Style,detail:number,road?:Road) {
  const {wall,trim,kind,roof}=design(home,style);
  const h=home.height, y=base+h;
  const row=kind==="victorian" && steiner.has(home.id);
  const r=hash(home.x,home.z,71);
  const f=row ? rowFront(home) : frontage(home,road);
  // Some surveyed porches are already in the outline. Recess those points
  // behind the new bay so a solid wall cannot hide the door or the windows.
  const p=row ? home.outline.slice() : home.outline;
  if (row) for(let i=0;i<p.length;i+=2) {
    const x=p[i]!,z=p[i+1]!,offset=(x-f.x)*f.v-(z-f.z)*f.u;
    if (offset>0) {
      p[i]=x-offset*f.v;
      p[i+1]=z+offset*f.u;
    }
  }
  const {box,at}=frame(b,f.x,base,f.z,f.u,f.v);
  const w=f.width, d=f.depth;
  const house=kind==="victorian" || kind==="cottage" || kind==="stucco";
  const variant=hash(home.x,home.z,43);
  const pitched=row || (house && !home.holes && h>3 && h<14 && w>=4 && w>f.span*.79 &&
    d>4 && d<34 && w<17 && r<(kind==="stucco" ? .28 : kind==="victorian" ? .8 : .69));
  const hip=pitched && !row && (kind==="stucco" || variant<.38);
  const rise=pitched ? Math.min(w*(row ? .43 : hip ? .22 : .31),h*.32,d*.46) : 0;
  const eave=h-rise;
  const stories=row ? 3 : Math.max(1,Math.round(eave/(kind==="loft"?4:3.25)));
  const accent=variant<.3 ? 0x4f6569 : variant<.64 ? 0x794030 : 0x49566b;
  const flat=home.roofColor??membranes[Math.floor(variant*membranes.length)]!;
  shell(b,home,base,y-rise,wall,pitched?roof:flat,stories,kind==="highrise"?1.65:kind==="loft"?3.7:2.7,p,true,0,home,kind);
  const used=!pitched && rooftop(b,home,y,kind,detail,core(home),frontage(home),trim,"bay");
  if(pitched) {
    const l=w*.5+.14, inset=hip ? Math.min(w*.4,d*.33) : 0;
    for(const side of [-1,1]) {
      b.roof(at(side*l,eave,.18),at(0,h,.18-inset),at(0,h,-d+inset),roof,-f.v,f.u,true,at(side*l,eave,-d));
    }
    b.triangle(at(-l,eave,.18),at(0,h,.18-inset),at(l,eave,.18),hip?roof:wall);
    b.triangle(at(l,eave,-d),at(0,h,-d+inset),at(-l,eave,-d),hip?roof:wall);
    if(detail && !hip && rise>1) {
      for(const side of [-1,1]) {
        b.quad(at(side*l,eave,.2),at(0,h,.2),at(0,h-.2,.2),at(side*l,eave-.2,.2),trim);
      }
      const attic=Math.min(1,rise*.39);
      box(0,eave+.14,.21,attic,attic,.12,trim);
      box(0,eave+.21,.29,attic*.7,attic*.74,.05,0x405463);
      if (row) {
        box(0,h-.67,.23,.13,.97,.13,accent);
        for(const side of [-1,1]) {
          box(side*.85,eave+.2,.24,.28,.74,.16,accent);
          box(side*.85,eave+.31,.33,.15,.51,.06,trim);
        }
      }
    }
    if (detail && (row || variant>.68)) {
      box(-w*.28,eave-.5,-d*.61,.63,rise+1,.7,0x905340);
      box(-w*.28,h+.45,-d*.61,.8,.21,.86,0x635251);
    }
    if (home.id===52851) {
      // Octagonal turret of the house on the Grove Street corner.
      const pt=(j:number,y:number,r:number)=>at(w*.32+r*Math.sin(j*Math.PI/4),y,r*Math.cos(j*Math.PI/4)-.48);
      for(let i=0;i<8;i++) {
        b.quad(pt(i,0,1.7),pt(i,h,1.7),pt(i+1,h,1.7),pt(i+1,0,1.7),wall,1,4);
        b.triangle(pt(i,h,1.9),pt(i+1,h,1.9),pt(i,h+3.4,0),roof);
        b.quad(pt(i,h-.35,1.8),pt(i,h,1.8),pt(i+1,h,1.8),pt(i+1,h-.35,1.8),trim);
      }
    }
  } else if(!used && kind==="highrise" && h>35) {
    const size=Math.min(core(home),19);
    if (size>3) {
      const levels=r>.7 ? 3 : r>.27 ? 2 : 1;
      const step=Math.min(3,h*.05/levels);
      for(let i=0;i<levels;i++) {
        const side=size*(1.3-.26*i);
        b.box(home.x,y+step*i,home.z,side,step,side*.9,i%2 ? trim : wall,f.u,f.v);
      }
      if(h>70 && variant<.39) b.box(home.x,y+levels*step,home.z,.48,Math.min(h*.07,12),.48,0xc8c3b4);
    }
  } else if(detail && house && w>=4 && d>=6 && !home.holes) {
    // Flat Richmond and Sunset roofs have low side parapets and rooflights.
    box(0,h,-.08,w,.35,.22,wall);
    if (!used && variant>.33 && core(home)>1.4) {
      b.box(home.x,y,home.z,1.4,.25,1.9,trim,f.u,f.v);
      b.box(home.x,y+.25,home.z,1.14,.13,1.64,0x67828d,f.u,f.v);
    }
    if(kind==="stucco" && r<.62) {
      b.quad(at(-w/2,h-.6,.64),at(-w/2,h+.17,-.02),at(w/2,h+.17,-.02),at(w/2,h-.6,.64),
        tiles[Math.floor(variant*tiles.length)]!);
    }
  }
  if(!detail || w<3 || eave<2.7 || b.occupied(home.id,f.x+.78*f.v,f.z-.78*f.u)) return;
  box(0,eave-.2,.05,w+.14,.21,.42,trim);
  if(kind==="highrise" || kind==="loft") {
    if(!used && kind==="loft" && w>12 && d>10 && core(home)>4) {
      const plant=frame(b,home.x,y,home.z,f.u,f.v);
      plant.box(0,0,0,6,1.5,4,0x888885);
      for (let i=0;i<3;i++) plant.box(i*1.7-1.7,1.5,0,1.4,.42,1.4,0x424d50);
    }
    if(kind==="highrise") {
      for(let i=-1;i<=1;i++) box(w*.46*i,0,.03,.32,h,.42,trim);
    } else {
      for(let i=2;i<Math.min(w,66);i+=4) box(i-w/2,0,.01,.3,h,.4,0x845d45);
    }
    if(h>3.5) box(0,3.1,.38,Math.min(w,8),.22,1.6,0x38464c);
  } else if(kind==="apartment") {
    // Mirrored stacks of balconies and recessed doors for a walk-up.
    const n=Math.max(1,Math.min(6,Math.floor(w/4.6)));
    for(let j=0;j<n;j++) {
      const a=((j+.5)/n-.5)*w;
      for(let i=1;i<Math.min(stories,9);i++) {
        const level=h*i/stories;
        box(a,level,.45,3,.19,1.12,trim);
        box(a,level+.2,.89,2.94,.78,.12,r>.55?0x7f9ca2:0xbaac94);
        box(a,level+.98,.89,3,.08,.14,0x323e48);
      }
    }
  } else if(kind==="victorian" || (kind==="stucco" && r>.42)) {
    // A continuous three-sided bay. The sash and lintel are offset along
    // each facet normal, so oblique panes never intersect the wider faces.
    const bay=Math.min(row?3.65:3.1,w*.49), a=w*.14;
    const first=kind==="stucco" && stories>1 ? Math.min(2.55,eave/stories) : .44;
    const section=Math.max(1,stories-(first>1 ? 1 : 0)), floor=(eave-first)/section;
    const corners=[[-.5,.05],[-.23,.94],[.23,.94],[.5,.05]] as const;
    const ink=row ? 0xffedcc : trim;
    for(let i=0;i<3;i++) {
      const [l,d1]=corners[i]!, [r,d2]=corners[i+1]!;
      const dx=(r-l)*bay,dz=d2-d1,len=Math.hypot(dx,dz);
      const face=(t:number,y:number,d=0):Point=>at(a+l*bay+t*dx+dz*d/len,y,d1+t*dz-dx*d/len);
      const panel=(l:number,r:number,y:number,h:number,d:number,color:number)=>
        b.quad(face(l,y,d),face(l,y+h,d),face(r,y+h,d),face(r,y,d),color);
      panel(0,1,first,eave-first,0,wall);
      for(let j=0;j<section;j++) {
        const h=first+j*floor;
        panel(.06,.94,h+floor*.16,floor*.76,-.035,ink);
        panel(.13,.87,h+floor*.21,floor*.65,-.06,0x355364);
        if(detail===2 || row) {
          panel(.11,.89,h+floor*.53,.055,-.08,ink);
          panel(0,1,h+.1,.13,-.09,accent);
          if (row && i===1) panel(.47,.53,h+floor*.2,floor*.68,-.09,ink);
        }
      }
    }
    box(a,first-.24,.49,bay+.13,.26,1.08,accent);
    box(a,eave-.24,.5,bay+.18,.19,1.11,ink);
    if (row || (detail===2 && kind==="victorian")) {
      for(let j=1;j<section;j++) box(0,first+j*floor-.09,.12,w,.14,.39,ink);
      for(const side of [-1,1]) box(side*(w*.5-.14),0,.09,.17,eave,.23,ink);
      box(0,eave-.42,.14,w,.18,.27,accent);
      if(row) {
        for(let j=0;j<11;j++) box(w*(j-5)/11,eave-.45,.31,.14,.29,.24,ink);
        for(let j=1;j<section;j++) {
          const level=first+j*floor;
          box(-w*.3,level+.45,.15,1.35,1.95,.18,ink);
          box(-w*.3,level+.55,.26,1.1,1.67,.09,0x416273);
          box(-w*.3,level+1.45,.32,1.15,.07,.08,ink);
          box(-w*.3,level+2.37,.2,1.58,.17,.45,accent);
        }
      }
    }
    if(kind==="stucco" && first>1) {
      box(a,0,.07,bay,first,.17,0x715e52);
      for(let j=1;j<5;j++) box(a,j*first/5,.17,bay,.05,.06,0xa19486);
    }
  } else {
    box(0,2.45,.59,w*.85,.21,1.48,roof);
    for(const s of [-1,1]) box(s*w*.39,0,1.1,.17,2.45,.17,trim);

  }
  if (detail<2) return;
  const door=house ? -w*.3 : 0;
  const landing=kind==="victorian" && eave>4 ? .96 : .24;
  if (kind==="victorian" && w>5 && eave>4) {
    box(door,landing+2.4,.67,1.98,.23,1.63,accent);
    for(const side of [-1,1]) {
      box(door+side*.76,landing,1.14,.14,2.4,.14,trim);
      box(door+side*.76,-.35,1.14,.28,landing+.35,.3,accent);
      if(row) {
        box(door+side*.76,-.3,1.95,.21,1.48,.21,trim);
        box(door+side*.76,1.18,1.95,.28,.12,.28,accent);
      }
    }
  }
  box(door,landing,.05,1.28,2.32,.2,trim);
  box(door,landing,.17,1,2.13,.1,r<.5?0x2f5655:0x8b433a);
  box(door,landing+1.3,.24,.63,.59,.035,0x9cb0ad);
  for(let i=0;i<Math.round(landing/.16);i++) box(door,-.68,.32+i*.26,1.46,landing+.68-i*.16,.26,0xb9ab98);
}
