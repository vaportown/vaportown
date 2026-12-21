// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// node scripts/npc-head.mjs MPFB_FOLDER MPFB_ZIP
// Use the body inputs from scripts/npc-body.mjs and the source archive
// https://codeload.github.com/makehumancommunity/mpfb2/zip/232321450cb8f1090efb30dd70465c6749dc94d6
// Only the CC0 graphical assets in src/mpfb/data/targets are read.
import assert from "node:assert/strict";
import { gunzipSync } from "node:zlib";
import { Box3, MathUtils, Triangle, Vector3 } from "three";
import { archive, mpfbHash, reference, revision, writeAsset } from "./npc-assets.mjs";

const {meshes,skin,ids}=await reference(process.argv[2]);
const prefix="mpfb2-"+revision+"/src/mpfb/data/targets/";
const data=archive(process.argv[3],mpfbHash,path=>path.startsWith(prefix) &&
  /^(eyes|eyebrows|nose|chin|mouth|head|asym|cheek|ears|forehead|expression\/units)\//.test(path.slice(prefix.length)) &&
  path.endsWith(".target.gz"));
const blocks=[];
const position=skin.attributes.position;
const unit=100000; // Ten micrometres per signed unit, in model space.
const reverse=new Map();
ids.forEach((id,i)=>{
  if(!reverse.has(id)) reverse.set(id,[]);
  reverse.get(id).push(i);
});
// Smooth target differences over the ring of neighbours in the original
// topology. UV splits on the eyelid must receive identical corrections.
const neighbours=new Map();
for(let t=0;t<skin.index.count;t+=3) for(let k=0;k<3;k++) {
  const a=ids[skin.index.getX(t+k)],b=ids[skin.index.getX(t+(k+1)%3)];
  if(!neighbours.has(a)) neighbours.set(a,new Set());
  if(!neighbours.has(b)) neighbours.set(b,new Set());
  neighbours.get(a).add(b);
  neighbours.get(b).add(a);
}
const tables=new Map();
function deltas(path) {
  if(!tables.has(path)) {
    assert.ok(data[path],"Missing "+path);
    const lines=gunzipSync(data[path]).toString().split("\n").filter(line=>/^\d/.test(line));
    tables.set(path,lines.map(line=>line.trim().split(/\s+/).map(Number)));
  }
  return tables.get(path);
}

// A control can combine several independently authored targets. Left and
// right pairs share a weight. Expression units are averaged over the same
// three macrodetail sets used by the base mesh.
function paths(key) {
  const group=key.split("-")[0];
  if(group==="unit") return ["african","asian","caucasian"].map(set=>
    ["expression/units/"+set+"/"+key.slice(5),1/3]);
  const folder={eye:"eyes",ear:"ears",cheek:"cheek"}[group];
  return folder ? ["l","r"].map(side=>[folder+"/"+side+"-"+key,1]) : [[group+"/"+key,1]];
}
const groupCranium=key=>key.startsWith("head-");
function blend(name,recipe) {
  let sum=new Float32Array(ids.length*3);
  for(const [key,amount] of Object.entries(recipe)) for(const [stem,scale] of paths(key))
    for(const [id,x,y,z] of deltas(prefix+stem+".target.gz")) for(const i of reverse.get(id)??[]) {
      const h=position.getY(i);
      // Stop at the neck ring and feather the cranium into the fixed
      // hairline. The same multiplier applies to duplicate UV vertices.
      const scalp=groupCranium(key) ? MathUtils.smoothstep(h,1.603,1.65)*
        (1-MathUtils.smoothstep(position.getZ(i),.085,.131)) : 0;
      const mask=MathUtils.smoothstep(h,1.516,1.544)*(1-MathUtils.smoothstep(h,1.68,1.719))*(1-scalp);
      // Recessing the cheeks should not pull the inside of the lip
      // through the mouth corner when combined with the male target.
      const fromLip=Math.hypot(Math.max(0,Math.abs(position.getX(i))-.019),h-1.58);
      const free=key.startsWith("cheek-") ? MathUtils.smoothstep(fromLip,.014,.034) : 1;
      const w=amount*scale*mask*free;
      sum[i*3]+=w*.114*x;
      sum[i*3+1]+=w*.1085*y;
      sum[i*3+2]+=w*.1105*z;
    }
  // Some MPFB folds were sculpted on a wider lid than the exported
  // mesh. Preserve volume but spread the gradient over the adjacent rows.
  const eyelid=/^(eyelids|orbit|opening):/.test(name);
  const small=eyelid || /^(face|nose|brows|lips|expression|bridge|tip|nostrils|corners|philtrum):/.test(name);
  for(let pass=0;pass<(small ? 2 : 1);pass++) {
    const prior=sum;
    sum=prior.slice();
    for(const [id,items] of reverse) {
      const i=items[0];
      if(position.getY(i)<1.516) continue;
      const near=neighbours.get(id);
      if(!near?.size) continue;
      const weight=eyelid ? .64 : small ? .47 : .38;
      for(let k=0;k<3;k++) {
        let total=0;
        for(const v of near) total+=prior[3*reverse.get(v)[0]+k];
        const value=prior[3*i+k]*(1-weight)+weight*total/near.size;
        for(const j of items) sum[3*j+k]=value;
      }
    }
  }
  const packed=[];
  for(let i=0;i<ids.length;i++) {
    const d=Array.from(sum.subarray(i*3,i*3+3),x=>Math.round(x*unit));
    assert.ok(i<32768 && d.every(x=>Number.isInteger(x) && Math.abs(x)<32768));
    if(d.some(x=>x)) packed.push(i,...d);
  }
  assert.ok(packed.length,name);
  blocks.push([name,Int16Array.from(packed)]);
}
function choices(group,recipes) {
  recipes.forEach((recipe,i)=>{if(recipe) blend(group+":"+i,recipe);});
}

// Combine cranial, orbital, and lower-face shapes. Keeping the socket
// and nose recipes distinct avoids eight jawlines on the same face.
choices("face",[
  {"head-oval":.35,"head-invertedtriangular":.22,"chin-width-decr":.15,"chin-height-incr":.09,
    "eye-corner2-up":.22,"eye-height2-incr":.3,"eye-scale-incr":.14,"eyebrows-angle-up":.08,
    "mouth-cupidsbow-incr":.29,"mouth-scale-horiz-decr":.14,"nose-scale-depth-incr":.14},
  {"head-rectangular":.58,"chin-bones-incr":.22,"chin-prominent-incr":.31,"chin-width-incr":.19,
    "nose-scale-depth-incr":.53,"nose-curve-convex":.27,"eye-corner1-up":.3,"cheek-bones-incr":.31,
    "eyebrows-trans-down":.29,"eye-height2-decr":.14,"eye-push1-in":.29,"eye-push2-in":.22,
    "mouth-lowerlip-volume-incr":.38,"mouth-angles-up":.28,"mouth-scale-horiz-incr":.45},
  {"head-round":.73,"chin-height-decr":.32,"cheek-volume-incr":.42,"mouth-upperlip-volume-incr":.47,
    "nose-scale-depth-decr":.34,"nose-flaring-incr":.24,"eye-corner1-up":.15,"eye-corner2-up":.56,
    "eye-epicanthus-in":.34,"eye-eyefold-convex":.46,"eyebrows-angle-down":.26,
    "mouth-lowerlip-volume-incr":.31,"forehead-temple-incr":.35},
  {"head-invertedtriangular":.54,"chin-width-decr":.15,"chin-height-decr":.16,"cheek-bones-incr":.31,
    "eye-corner2-up":.45,"eye-scale-incr":.24,"eye-height2-incr":.31,"nose-point-up":.24,
    "mouth-scale-horiz-incr":.4,"mouth-angles-up":.17,"eyebrows-angle-up":.22,"eyebrows-trans-up":.1},
  {"head-rectangular":.24,"head-invertedtriangular":.096,"chin-height-incr":.42,"chin-prominent-incr":.18,
    "nose-scale-vert-incr":.46,"nose-scale-depth-incr":.43,"mouth-scale-horiz-decr":.31,
    "cheek-volume-decr":.32,"eye-corner2-down":.45,"eye-push2-in":.22,"eyebrows-trans-up":.37,
    "mouth-upperlip-height-decr":.41,"nose-width1-decr":.23,"chin-cleft-incr":.3},
  {"head-square":.82,"chin-width-incr":.38,"chin-prominent-incr":.27,"nose-width3-incr":.32,
    "nose-point-down":.07,"nose-scale-depth-incr":.22,"mouth-scale-horiz-incr":.45,"eyebrows-trans-forward":.33,
    "nose-point-width-incr":.22,"eye-height1-decr":.19,"eye-scale-decr":.1,"eye-eyefold-down":.27,
    "mouth-lowerlip-volume-incr":.34,"mouth-upperlip-volume-incr":.35,"eyebrows-trans-down":.13},
  {"head-diamond":.55,"cheek-bones-incr":.52,"chin-width-decr":.23,"chin-height-incr":.16,
    "eye-eyefold-up":.42,"nose-scale-depth-incr":.21,"nose-width1-decr":.18,"eye-corner2-up":.23,
    "eye-corner1-down":.25,"eyebrows-angle-up":.47,"mouth-scale-horiz-incr":.34,"mouth-dimples-in":.52,
    "cheek-trans-up":.33},
  {"head-invertedtriangular":.61,"chin-triangle":.21,"chin-width-decr":.21,"cheek-volume-decr":.33,
    "nose-scale-depth-decr":.18,"mouth-scale-horiz-decr":.24,"eye-epicanthus-in":.44,
    "eye-corner2-up":.61,"eye-height2-decr":.19,"eyebrows-trans-down":.17,"eyebrows-angle-down":.38,
    "nose-base-up":.21,"mouth-cupidsbow-incr":.53,"mouth-lowerlip-height-incr":.22},
]);
choices("jaw",[null,{"head-invertedtriangular":.63,"chin-width-decr":.43},
  {"head-square":.45,"chin-width-incr":.49},{"chin-prominent-incr":.58,"chin-prognathism-incr":.106}]);
choices("chin",[null,{"chin-height-decr":.57},{"chin-height-incr":.35},{"chin-cleft-incr":.83}]);
choices("cheeks",[null,{"cheek-trans-up":.57,"cheek-bones-incr":.41,"cheek-inner-incr":.23},
  {"cheek-volume-incr":.61,"cheek-inner-incr":.25},{"cheek-volume-decr":.62,"cheek-inner-decr":.52}]);
choices("nose",[null,{"nose-scale-horiz-decr":.51,"nose-point-width-decr":.25,"nose-flaring-decr":.17},
  {"nose-scale-horiz-incr":.46,"nose-width3-incr":.38,"nose-flaring-incr":.42},
  {"nose-scale-depth-incr":.76,"nose-point-down":.14}]);
choices("bridge",[null,{"nose-curve-concave":.69,"nose-point-up":.37},{"nose-hump-incr":.395,"nose-curve-convex":.32},
  {"nose-scale-depth-decr":.35,"nose-width1-incr":.46,"nose-base-down":.12},
  {"nose-greek-incr":.55,"nose-point-down":.21}]);
choices("lips",[null,{"mouth-lowerlip-height-decr":.54,"mouth-upperlip-height-decr":.47,
    "mouth-lowerlip-volume-decr":.48,"mouth-upperlip-volume-decr":.45},
  {"mouth-lowerlip-volume-incr":.62,"mouth-upperlip-volume-incr":.71,"mouth-upperlip-height-incr":.51,
    "mouth-lowerlip-height-incr":.26},
  {"mouth-scale-horiz-incr":.81,"mouth-cupidsbow-width-incr":.27},
  {"mouth-cupidsbow-incr":.88,"mouth-upperlip-height-incr":.32,"mouth-upperlip-volume-incr":.33}]);
// The bridge, nose tip, alar base, and lip corners can be edited
// independently. These pairs use the same bind frame as the scan.
choices("forehead",[null,{"forehead-trans-forward":.63,"forehead-temple-incr":.51},
  {"forehead-trans-backward":.56,"forehead-temple-decr":.37},{"forehead-temple-incr":.81}]);
choices("tip",[null,{"nose-point-up":.52,"nose-point-width-decr":.21,"nose-septumangle-incr":.24},
  {"nose-point-down":.49,"nose-septumangle-decr":.23},{"nose-point-width-incr":.71,"nose-volume-incr":.18},
  {"nose-point-width-decr":.65,"nose-volume-decr":.17}]);
choices("nostrils",[null,{"nose-nostrils-width-decr":.53,"nose-flaring-decr":.26},
  {"nose-nostrils-width-incr":.51,"nose-flaring-incr":.24},
  {"nose-nostrils-angle-up":.54,"nose-base-up":.12},{"nose-nostrils-angle-down":.52}]);
choices("corners",[null,{"mouth-angles-up":.49,"mouth-dimples-in":.24},
  {"mouth-angles-down":.46},{"mouth-dimples-in":.77}]);
choices("philtrum",[null,{"mouth-philtrum-volume-incr":.62,"mouth-cupidsbow-incr":.26},
  {"mouth-philtrum-volume-decr":.61,"mouth-cupidsbow-decr":.29}]);
choices("orbit",[null,{"eye-push1-in":.26,"eye-push2-in":.31,"eyebrows-trans-forward":.23},
  {"eye-push1-out":.27,"eye-push2-out":.29,"eyebrows-trans-backward":.2}]);
choices("opening",[null,{"eye-scale-incr":.24,"eye-height2-incr":.38},
  {"eye-scale-decr":.22,"eye-height2-decr":.28},{"eye-height1-incr":.18,"eye-height3-incr":.26}]);
choices("eyelids",[null,{"eye-eyefold-down":.18,"eye-eyefold-convex":.21,"eye-height2-decr":.44},
  {"eye-corner2-up":.64,"eye-corner1-down":.31,"eye-eyefold-angle-up":.38},
  {"eye-corner2-down":.57,"eye-eyefold-up":.34,"eye-height2-incr":.35},
  {"eye-epicanthus-in":.39,"eye-eyefold-convex":.42,"eye-eyefold-down":.13}]);
choices("brows",[null,{"eyebrows-angle-down":.44,"eyebrows-trans-up":.31},
  {"eyebrows-trans-down":.256,"eyebrows-trans-forward":.16},
  {"eyebrows-trans-up":.42,"eyebrows-angle-up":.3}]);
choices("ears",[null,{"ear-scale-decr":.47,"ear-wing-decr":.21},{"ear-lobe-incr":.47,"ear-scale-incr":.22},
  {"ear-flap-incr":.25,"ear-wing-incr":.26}]);
choices("asymmetry",[null,
  {"asym-brown-1-l":.21,"asym-jaw-1-r":.21,"asym-mouth-1-l":.26,"asym-nose-1-r":.18},
  {"asym-brown-1-r":.29,"asym-jaw-1-l":.37,"asym-mouth-1-r":.42,"asym-nose-1-l":.34,"asym-cheek-1-l":.22},
  {"asym-brown-1-l":.36,"asym-jaw-2-r":.45,"asym-mouth-2-l":.41,"asym-nose-3-l":.47,"asym-cheek-2-r":.23}]);
choices("age",[null,...[.27,.64,1].map(w=>({"head-age-incr":w,"eye-bag-incr":w*.42,
  "mouth-laugh-lines-in":w*.65,"cheek-trans-down":w*.43,"ear-lobe-incr":w*.27,"cheek-inner-decr":w*.28}))]);
choices("expression",[null,{"unit-eye-left-slit":.16,"unit-eye-right-slit":.13,"mouth-laugh-lines-in":.14},
  {"unit-eye-left-slit":.34,"unit-eye-right-slit":.35,"mouth-laugh-lines-in":.31,
    "unit-nose-left-elevation":.16,"unit-nose-right-elevation":.15,"unit-mouth-corner-puller":.11,"unit-mouth-part-later":.11},
  {"unit-eyebrows-left-extern-up":.24,"unit-eyebrows-right-extern-up":.25,
    "unit-eye-left-opened-up":.32,"unit-eye-right-opened-up":.32},
  {"unit-eye-left-slit":.24,"unit-eyebrows-right-extern-up":.32,"asym-mouth-1-r":.42},
  {"unit-eyebrows-right-down":.27,"unit-eyebrows-left-down":.23,"unit-mouth-depression":.196},
  {"unit-eyebrows-left-down":.36,"unit-eyebrows-right-down":.34,"unit-mouth-compression":.16,
    "unit-eye-left-slit":.3,"unit-eye-right-slit":.28},
  {"unit-eyebrows-left-up":.65,"unit-eyebrows-right-up":.62,"unit-eye-left-opened-up":.41,
    "unit-eye-right-opened-up":.41,"unit-mouth-open":.125,"unit-mouth-part-later":.13}]);

// Relative lip poses are animated separately from the selected expression.
blend("sound:open",{"unit-mouth-open":.14,"unit-mouth-part-later":.34});
blend("sound:round",{"unit-mouth-pursing":.31,"unit-mouth-protusion":.14});
blend("sound:wide",{"unit-mouth-retraction":.27,"unit-mouth-elevation":.15});
// Independent from the jaw. These sculpted actions can overlap even at
// a syllable boundary when the lips have nearly closed.
blend("sound:press",{"unit-mouth-compression":.54,"unit-mouth-eversion":.11});
blend("sound:draw",{"unit-mouth-corner-puller":.15,"unit-mouth-upward-retraction":.085,
  "unit-nose-right-elevation":.1,"unit-nose-left-elevation":.1,"mouth-laugh-lines-in":.14});
blend("sound:breath",{"unit-nose-left-dilatation":.56,"unit-nose-right-dilatation":.56,
  "unit-nose-depression":.085});
blend("sound:arch",{"unit-eyebrows-left-extern-up":.56,"unit-eyebrows-right-extern-up":.43,
  "unit-eyebrows-left-up":.14,"unit-eyebrows-right-up":.16});

// A lash follows the local lid triangle, not the nearest vertex, which can
// jump from upper to lower lid along a single hair. Cache the triangle and
// two barycentric weights once, outside the render loop.
const points=ids.map((_,i)=>new Vector3().fromBufferAttribute(position,i));
const index=skin.index.array, candidates=[];
for(let t=0;t<index.length;t+=3) {
  const triangle=new Triangle(...Array.from(index.slice(t,t+3),i=>points[i]));
  const bounds=new Box3().setFromPoints([triangle.a,triangle.b,triangle.c]);
  if(bounds.max.z>.08 && bounds.min.y<1.726 && bounds.max.y>1.61 && triangle.getArea()>1e-12)
    candidates.push({t,triangle,bounds});
}
const p=new Vector3(),q=new Vector3(),b=new Vector3();
for(const mesh of meshes.filter(m=>/eyebrows|eyelashes/.test(m.material.name))) {
  const pos=mesh.geometry.attributes.position;
  const indices=new Uint16Array(pos.count), weights=new Uint8Array(pos.count*2);
  for(let i=0;i<pos.count;i++) {
    p.fromBufferAttribute(pos,i);
    let closest=Infinity;
    for(const {t,triangle,bounds} of candidates) {
      if(bounds.distanceToPoint(p)>closest) continue;
      const d=triangle.closestPointToPoint(p,q).distanceTo(p);
      if(d>=closest) continue;
      closest=d;
      triangle.getBarycoord(q,b);
      assert.ok(t/3<65536);
      indices[i]=t/3;
      weights[2*i]=Math.round(b.x*255);
      weights[2*i+1]=Math.min(255-weights[2*i],Math.round(b.y*255));
    }
    assert.ok(closest<.025);
  }
  blocks.push(["triangle:"+mesh.material.name,indices],["weights:"+mesh.material.name,weights]);
}
writeAsset("head.bin",{format:"npc-head-1",unit,skin:ids.length,vertices:index.length/3},blocks);
