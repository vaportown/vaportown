// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { Blocks, Point } from "./mesh";

// Three sizes of leaf clusters share the building material's mip chain.
// Weight the projections by the normal so vertical branches and horizontal
// crowns have the same grain, even on a sloping, folded frond.
export const leafSurface = `
  if(abs(faceUV.x+2.)<.1) {
    vec2 a=sitePosition.yz,b=sitePosition.xz,c=sitePosition.xy;
    vec3 weight=wallNormal*wallNormal;
    float shade=dot(weight,vec3(grainAt(a*.002),grainAt(b*.002),grainAt(c*.002)));
    float spray=dot(weight,vec3(grainAt(a*.009),grainAt(b*.009),grainAt(c*.009)));
    vec3 creases=vec3(grainAt(a*.033),grainAt(b*.033),grainAt(c*.033));
    float leaf=dot(weight,creases);
    float tip=smoothstep(.19,.57,leaf+.45*spray);
    // Leaf faces turn up towards the sky. Vary their normals in world
    // space, with the same mip filtering as the canopy colour.
    vec3 facing=wallNormal+vec3(0.,.37,0.)+.58*creases;
    normal=normalize(mat3(viewMatrix)*facing);
    diffuseColor.rgb*=max(.36,1.12-.24*wallNormal.y+.47*shade+.92*spray+.84*leaf);
    diffuseColor.rgb+=vec3(.095,.105,.023)*tip;
  }
`;

// Fixed palettes bound the shared mesh color cache. Each crown grades from
// sheltered branches through mature leaves to lighter tips in direct light.
type Leaves = readonly [number,number,number,number];
const oak:Leaves = [0x304536,0x45683b,0x638345,0x8fa253];
const lime:Leaves = [0x3d542f,0x648239,0x8fa644,0xb2bf61];
const eucalyptus:Leaves = [0x344c43,0x4d7561,0x74977a,0x9cae83];
const blossom:Leaves = [0x733f49,0xae606d,0xd9898b,0xf6c7b1];
const ficus:Leaves = [0x163e33,0x236343,0x468339,0x73a743];
const flame:Leaves = [0x484732,0x7c6235,0xc55b32,0xee863d];
const acacia:Leaves = [0x44452c,0x666b36,0x8e8f45,0xafa45f];
const spruce:Leaves = [0x1a3335,0x23483f,0x366552,0x548364];
const fir:Leaves = [0x20382b,0x30553a,0x457249,0x709055];
const palm:Leaves = [0x28482e,0x426931,0x679338,0x97ae45];
const date:Leaves = [0x354833,0x567045,0x78965c,0xb3b975];
const turn = Math.PI*2, spiral = Math.PI*(3-Math.sqrt(5));

function radial([x,y,z]:Point, angle:number, r:number, h:number):Point {
  return [x+Math.cos(angle)*r,y+h,z+Math.sin(angle)*r];
}

// Both ends are embedded, either in the ground or in another branch.
function stem(b:Blocks,base:Point,end:Point,radius:number,bark:number,detail:number) {
  const sides=detail===2?5:3;
  let a=radial(base,0,radius,0),c=radial(end,0,radius*.59,0);
  for(let i=1;i<=sides;i++) {
    const angle=turn*i/sides;
    const d=radial(base,angle,radius,0),e=radial(end,angle,radius*.59,0);
    b.quad(a,c,e,d,bark);
    a=d;c=e;
  }
}

// A lobe has a broken rim and an offset tip. Keep the surface closed and
// opaque at all distances so that overlapping clusters need no alpha test.
function lobe(b:Blocks,p:Point,r:number,rise:number,angle:number,leaf:Leaves,n:number,full:boolean) {
  const bottom=radial(p,angle,-r*.09,-rise*.76), tip=radial(p,angle,r*.22,rise);
  const point=(i:number,upper:boolean)=>{
    const a=angle+turn*i/n;
    const width=r*(.94+.11*Math.sin(3*a+angle)+.09*Math.cos(2*a));
    return radial(p,a,width*(upper?.74:1),rise*((upper?.58:-.1)+.13*Math.cos(3*a)));
  };
  let start=point(0,false), shoulder=full?point(0,true):start;
  b.leaves=true;
  for(let i=1;i<=n;i++){
    const end=point(i,false), high=full?point(i,true):end;
    b.triangle(bottom,start,end,leaf[i%3===0?1:0]);
    if(full) {
      b.quad(start,shoulder,high,end,leaf[i%2?1:2]);
      // Small trailing sprays grow across the rim instead of tracing
      // its straight edges. Their bases are inside the crown.
      const a=angle+turn*(i-.48)/n;
      const edge=radial(p,a,r*(.98+.12*Math.cos(3*a)),rise*(.03+.3*Math.sin(a)));
      const tail=radial(edge,a+.48,r*.19,-rise*.28);
      b.triangle(radial(p,a-.21,r*.6,0),edge,tail,leaf[1]);
      b.triangle(radial(p,a+.23,r*.6,0),tail,edge,leaf[2]);
    }
    b.triangle(shoulder,tip,high,leaf[i%3===1?3:2]);
    start=end;shoulder=high;
  }
  b.leaves=false;
}

function spreading(b:Blocks,base:Point,h:number,detail:number,angle:number,leaf:Leaves,street:boolean) {
  const flat=leaf===acacia || leaf===flame;
  const width=h*(flat?.64:leaf===eucalyptus?.31:.44)*(street?.76:1);
  const depth=h*(flat?.19:.33);
  const crown=radial(base,angle,width*.13,h-depth);
  const fork=radial(base,angle,.04*width,h*(flat?.49:.36));
  const wood=leaf===eucalyptus?0x988570:0x604537;
  stem(b,radial(base,0,0,-.52),detail?fork:crown,h*.028,wood,detail);
  if(!detail) {
    lobe(b,crown,width,depth,angle,leaf,5,false);
    return;
  }
  // Leaders branch below the crown. The same three laterals extend
  // through the middle and close models, each with a different pitch.
  stem(b,fork,crown,h*.015,wood,1);
  lobe(b,crown,width*.64,depth,angle,leaf,5,detail===2);
  for(let i=0;i<3;i++){
    const a=angle+i*spiral;
    const center=radial(crown,a,width*(.55+.09*Math.sin(a*3)),-depth*(.34+.22*Math.sin(a)));
    const r=width*(.52+.06*Math.cos(a)), d=depth*(.69+.12*Math.sin(a));
    stem(b,fork,center,h*.013,wood,1);
    lobe(b,center,r,d,a,leaf,detail===2?6:5,detail===2);
    if(detail===2){
      // Peripheral sprays interrupt the outline, with a lower, shaded
      // cluster at the outer end of each branch.
      lobe(b,radial(center,a-.56,r*.82,-d*.13),r*.46,d*.57,a+.1,leaf,4,false);
      lobe(b,radial(center,a+.79,r*.66,d*.32),r*.51,d*.55,a+.6,leaf,4,false);
    }
  }
}

function evergreen(b:Blocks,base:Point,h:number,detail:number,angle:number,leaf:Leaves,slender:boolean) {
  const r=h*(slender?.115:.24);
  const count=detail===2?5:detail?3:2;
  const n=detail===2?7:detail?5:4;
  stem(b,radial(base,0,0,-.54),radial(base,angle,r*.13,h*.86),h*.019,0x533e34,detail);
  b.leaves=true;
  for(let j=0;j<count;j++){
    const t=j/count, a=angle+spiral*j;
    const p=radial(base,angle,r*t*.15,h*(.19+t*.81));
    const end=radial(p,angle,r*.05,h*Math.min(.81*(1-t),.81/count+.19));
    const width=r*(slender?1-.75*t*t:1-.8*t);
    const bottom=radial(p,0,0,-h*.045);
    // Swept tips hanging below each whorl break up the outline. The
    // valleys between adjacent boughs share their exact edge vertices.
    const valley=(i:number)=>radial(p,a+i*turn/n,width*(detail?.59:.85),h*.03);
    let start=valley(0);
    for(let i=1;i<=n;i++) {
      const edge=valley(i), ink=leaf[i%3===1?1:j===count-1?3:2];
      if(detail){
        const theta=a+(i-.5)*turn/n;
        const tip=radial(p,theta,width*(.97+.17*Math.sin(3*theta)),h*(.035*Math.sin(theta*2)-.027));
        b.triangle(bottom,start,tip,leaf[0]);
        b.triangle(bottom,tip,edge,leaf[0]);
        b.triangle(start,end,tip,ink);
        b.triangle(tip,end,edge,leaf[2]);
      }else{
        b.triangle(bottom,start,edge,leaf[0]);
        b.triangle(start,end,edge,ink);
      }
      start=edge;
    }
  }
  b.leaves=false;
}

function fronds(b:Blocks,base:Point,h:number,detail:number,angle:number,leaf:Leaves) {
  const top=radial(base,angle,.135*h,h*.91);
  const foot=radial(base,0,0,-.46);
  if(detail){
    const bend=radial(base,angle,.035*h,h*.49);
    stem(b,foot,bend,h*.024,0x866448,detail);
    stem(b,bend,top,h*.016,0xa07d56,detail);
  }else stem(b,foot,top,h*.022,0x916946,0);
  const n=detail===2?12:detail?9:7;
  b.leaves=true;
  for(let i=0;i<n;i++){
    const a=angle+spiral*i, layer=i%3;
    const length=h*(.33+.06*Math.cos(a*3)-.04*layer);
    const lift=h*(.045+.04*layer);
    const arch=radial(top,a,length*.5,lift);
    const tip=radial(top,a,length,h*(layer*.115-.17));
    const edge=radial(arch,a+Math.PI/2,h*.054,-h*.03);
    if(!detail){
      const other=radial(arch,a-Math.PI/2,h*.054,-h*.03);
      b.triangle(top,edge,other,leaf[1]);
      b.triangle(edge,tip,other,leaf[2]);
      continue;
    }
    for(const side of [-1,1]){
      const off=a+Math.PI*side/2;
      const rim=side===1?edge:radial(arch,off,h*.054,-h*.03);
      const color=leaf[side===1?1:layer===2?3:2];
      if(detail===1){
        b.triangle(top,rim,arch,color);
        b.triangle(arch,rim,tip,color);
      }else{
        // Fold each blade on its rib. A notch on each side separates
        // leaflets without floating cards or nearly coincident surfaces.
        const notch=radial(arch,off,h*.025,-h*.015);
        const inner=radial(radial(top,a,length*.32,lift*.82),off,h*.048,-h*.028);
        const outer=radial(rim,a,length*.24,-h*.061);
        b.quad(top,inner,notch,arch,color);
        b.quad(arch,notch,outer,tip,layer===0?leaf[1]:color);
      }
    }
  }
  b.leaves=false;
}

export function tree(b:Blocks,p:Point,height:number,detail:number,biome:string|undefined,k:number,angle:number,street=false) {
  if(biome==="polar") return;
  if(biome==="arid"){
    if(street && k<.58) fronds(b,p,height*1.32,detail,angle,date);
    else spreading(b,p,height*.74,detail,angle,acacia,street);
  }else if(biome==="tropical"){
    if(k<(street?.57:.29)) fronds(b,p,height*1.34,detail,angle,palm);
    else spreading(b,p,height,detail,angle,k>.93?flame:ficus,street);
  }else if(biome==="boreal" && k<.81 || !biome && k<.34 || k<.14){
    evergreen(b,p,height*1.28,detail,angle,k<.11?spruce:fir,!biome && k>.21);
  }else{
    const leaf=k>.964?blossom:!biome && k<.6?eucalyptus:k>.71?lime:oak;
    spreading(b,p,height,detail,angle,leaf,street);
  }
}
