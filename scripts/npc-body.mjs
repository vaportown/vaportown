// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// node scripts/npc-body.mjs MPFB_FOLDER MPFB_ZIP
// The folder holds the World body inputs (scripts/world/README.md) plus the
// three male macrodetails targets and both universal muscle targets below,
// from the same MPFB pin. Supply that archive for the regional shapes.
// https://codeload.github.com/makehumancommunity/mpfb2/zip/232321450cb8f1090efb30dd70465c6749dc94d6
//
// The clothed TalkingHead rig omits the torso and legs under its suit. This
// restores them from the CC0 MPFB base and stores shape offsets for every
// vertex of the skin and the restored body: one masculine offset and one
// muscle offset for each sex. Other meshes store the index of the nearest
// skin vertex and follow its offset in the browser.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { MathUtils,Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { archive, mpfbHash, revision, writeAsset } from "./npc-assets.mjs";
import { bodyReference } from "./world/body.mjs";

const folder=process.argv[2];
assert.ok(folder && process.argv[3],"Usage: node scripts/npc-body.mjs MPFB_FOLDER MPFB_ZIP");
const base=bodyReference(folder);
const source=new URL("../apps/web/public/npc/",import.meta.url);
Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(readFileSync(new URL("athlete.glb",source))).buffer,"");
const meshes=scene.getObjectsByProperty("isSkinnedMesh",true);
const body=meshes.find(m=>m.material.name.endsWith(".body"));
const suit=meshes.find(m=>m.material.name.includes("casualsuit"));
const {position,uv,skinIndex,skinWeight}=body.geometry.attributes;
const read=(attr,i)=>Array.from({length:attr.itemSize},(_,k)=>attr.getComponent(i,k));
const vertices=Array.from({length:position.count},(_,i)=>{
  const v={p:read(position,i),bones:read(skinIndex,i),weights:read(skinWeight,i)};
  base.bind(v,...read(uv,i));
  return v;
});
const ix=body.geometry.index.array;
for(let i=0;i<ix.length;i+=3) base.seen(vertices[ix[i]],vertices[ix[i+1]],vertices[ix[i+2]]);
const quads=base.missing();
const ids=[...new Set(quads.flat())];
const adj=new Map(ids.map(id=>[id,new Set()]));
for(const q of quads) for(let i=0;i<4;i++) {
  const a=q[i],b=q[(i+1)%4];
  adj.get(a).add(b);
  adj.get(b).add(a);
}

// Raw MPFB shapes in decimetres, then each sex's alignment to the shared rig.
const obj=readFileSync(join(folder,"base.obj"),"utf8").split("\n");
const rest=obj.filter(l=>l.startsWith("v ")).map(l=>l.trim().split(/\s+/).slice(1).map(Number));
const tex=obj.filter(l=>l.startsWith("vt ")).map(l=>l.trim().split(/\s+/).slice(1).map(Number));
const targets=new Map();
function target(name,hash) {
  const bytes=readFileSync(join(folder,name+".target.gz"));
  assert.equal(createHash("sha256").update(bytes).digest("hex"),hash,name);
  const rows=[];
  for(const line of gunzipSync(bytes).toString().split("\n")) if(/^\d/.test(line)) rows.push(line.split(/\s+/).map(Number));
  targets.set(name,rows);
}
target("african-female-young","1147ae55ecb0f66bade3f45176b3af187e265878322db172ad1090e9f3108e84");
target("asian-female-young","ee17da733288434e5b6fa120497f1fa6e72bf7faad5d694b0431d7275139170d");
target("caucasian-female-young","e9d6212373ac5f1e2c596fa145e363385f4d169c3c6c88ede3bab93b681af041");
target("female-young-averagemuscle-averageweight-maxcup-averagefirmness","70e67e082034a80cb6a88abac95d6e11d305f769c98f2d70374dea97fa98c604");
target("buttocks-volume-incr","44d10afed96b0c29df25d7abe8c2e2f9eb50ad6c1906e2de7ab91612b39177e9");
target("african-male-young","05ed84d6df36e788cdfa8da0be15376850524b960cf2f17f3e592b9cf7d21c85");
target("asian-male-young","0928ed8b9f08f60afb9884cf9e9f33a939ed3a85d7f136de9ccc88a76981d6d7");
target("caucasian-male-young","ffe69537e53148edff2776204ba48cf3bf1f3cbc72966592c8a562ab80b07333");
target("universal-male-young-maxmuscle-averageweight","833caafc302bd9306de494f32ee1bc51d3a2e6641183329b031ac06ef0f4277e");
target("universal-female-young-maxmuscle-averageweight","b1b77fc23f47ebe4a47b14651aadcedf44b2d9c2a1323fbda396952b98632627");
function shape(mix,align) {
  const points=rest.map(p=>p.slice());
  for(const [name,weight] of Object.entries(mix)) for(const [i,...d] of targets.get(name))
    for(let k=0;k<3;k++) points[i][k]+=d[k]*weight;
  return points.map(align);
}
// Female alignment matches scripts/world/body.mjs. The male base is taller;
// scale it to the same joint heights.
const femaleFrame=([x,y,z])=>[.114*x,.925+(y<0?.1145:.1085)*y,.1105*z];
const maleFrame=([x,y,z])=>[.106*x,.924+(y<0?.106:.102)*y,.106*z];
const female={"african-female-young":1/3,"asian-female-young":1/3,"caucasian-female-young":1/3,
  "female-young-averagemuscle-averageweight-maxcup-averagefirmness":.46,"buttocks-volume-incr":.48};
const male={"african-male-young":1/3,"asian-male-young":1/3,"caucasian-male-young":1/3};
// Muscle weights: middle setting and one step either way.
const [fMid,fStep,mMid,mStep]=[.47,.28,.8,.2];
const shapes={
  f:shape({...female,"universal-female-young-maxmuscle-averageweight":fMid},femaleFrame),
  fm:shape({...female,"universal-female-young-maxmuscle-averageweight":fMid+fStep},femaleFrame),
  m:shape({...male,"universal-male-young-maxmuscle-averageweight":mMid},maleFrame),
  mm:shape({...male,"universal-male-young-maxmuscle-averageweight":mMid+mStep},maleFrame),
};
// Both sexes share one skeleton. Move each male vertex by the skin-weighted
// shift between male and female bone centroids, so the male surface keeps
// its local form but stays centred on the shared joints.
const centroids=points=>{
  const sums=new Map();
  base.influences.forEach((bones,id)=>{
    for(const [bone,w] of bones) {
      const c=sums.get(bone)??[0,0,0,0];
      for(let k=0;k<3;k++) c[k]+=w*points[id][k];
      c[3]+=w;
      sums.set(bone,c);
    }
  });
  return new Map([...sums].map(([bone,c])=>[bone,c.slice(0,3).map(x=>x/c[3])]));
};
const femaleBones=centroids(shapes.f), maleBones=centroids(shapes.m);
const rebase=base.influences.map(bones=>{
  const shift=[0,0,0];
  let total=0;
  for(const [bone,w] of bones) {
    for(let k=0;k<3;k++) shift[k]+=w*(maleBones.get(bone)[k]-femaleBones.get(bone)[k]);
    total+=w;
  }
  return shift.map(x=>total ? x/total : 0);
});
for(const key of ["m","mm"]) shapes[key]=shapes[key].map((p,id)=>p.map((x,k)=>x-rebase[id][k]));
const offset=(a,b,id)=>new Vector3(...a[id]).sub(new Vector3(...b[id]));
// Offsets relative to the female middle shape, per MPFB vertex.
const relative={
  f:()=>new Vector3(),
  fm:id=>offset(shapes.fm,shapes.f,id),
  m:id=>offset(shapes.m,shapes.f,id),
  mm:id=>offset(shapes.mm,shapes.f,id),
};

const smooth=MathUtils.smoothstep;
function fit(key) {
  const points=shapes[key];
  const pinned=id=>new Vector3(...base.exposed.get(id).p).add(relative[key](id));
  // Diffuse the measured boundary offsets, keeping the source rig's rings exact.
  let delta=new Map(ids.map(id=>[id,base.exposed.has(id)?
    pinned(id).sub(new Vector3(...points[id])):new Vector3()]));
  for(let pass=0;pass<28;pass++) delta=new Map(ids.map(id=>{
    if(base.exposed.has(id)) return [id,delta.get(id)];
    const d=new Vector3();
    for(const neighbor of adj.get(id)) d.add(delta.get(neighbor));
    return [id,d.multiplyScalar(.92/adj.get(id).size)];
  }));
  let fitted=new Map(ids.map(id=>[id,new Vector3(...points[id]).add(delta.get(id))]));
  // Smooth the female chest under the sports bra and the pelvis under
  // every bottom. Neither area is ever shown uncovered.
  const covered=key.startsWith("f");
  for(let pass=0;pass<5;pass++) fitted=new Map(ids.map(id=>{
    const p=fitted.get(id);
    const chest=covered ? smooth(p.z,.11,.157)*(1-smooth(Math.abs(p.y-1.265),.045,.11)) : 0;
    const pelvis=(1-smooth(Math.abs(p.x),.03,.085))*(1-smooth(Math.abs(p.y-.815),.055,.12));
    if(base.exposed.has(id)||!(chest||pelvis)) return [id,p];
    const center=new Vector3();
    for(const j of adj.get(id)) center.add(fitted.get(j));
    return [id,p.clone().lerp(center.divideScalar(adj.get(id).size),Math.max(chest*.42,pelvis*.61))];
  }));
  return fitted;
}
const fitted=Object.fromEntries(Object.keys(shapes).map(key=>[key,fit(key)]));

// Restored body: female middle shape, skinning, texture and contour channels.
const indices=[],lookup=new Map(),order=[];
const attrs={position:[],uv:[],skinIndex:[],skinWeight:[],proximity:[]};
const proximity=readFileSync(new URL("contours.bin",source));
const suitPosition=suit.geometry.attributes.position;
const bones=body.skeleton.bones;
const nearest=new Vector3();
// Joint weights come from the nearest suit vertices, which the source
// export weighted together with the skin. MPFB's own weights differ at the
// rings and fold the surface once the arms leave the bind pose.
const suitJoints=suit.geometry.attributes.skinIndex, suitWeights=suit.geometry.attributes.skinWeight;
const suitBone=i=>bones.indexOf(suit.skeleton.bones[i]) >= 0 ? bones.indexOf(suit.skeleton.bones[i]) :
  bones.findIndex(b=>b.name===suit.skeleton.bones[i].name);
function suitInfluences(point) {
  const best=[];
  for(let j=0;j<suitPosition.count;j++) {
    const d=nearest.fromBufferAttribute(suitPosition,j).distanceToSquared(point);
    if(best.length<4 || d<best[3][0]) {
      best.push([d,j]);
      best.sort((a,b)=>a[0]-b[0]);
      best.length=Math.min(best.length,4);
    }
  }
  const sums=new Map();
  for(const [d,j] of best) {
    const w=1/(Math.sqrt(d)+.002);
    for(let k=0;k<4;k++) {
      const weight=suitWeights.getComponent(j,k);
      if(weight<=0) continue;
      const bone=suitBone(suitJoints.getComponent(j,k));
      assert.ok(bone>=0);
      sums.set(bone,(sums.get(bone)??0)+w*weight);
    }
  }
  return [...sums].sort((a,b)=>b[1]-a[1]).slice(0,4);
}
// Blend from the skin's weights at each ring to the suit's over five rows,
// so flexing the neck or shoulders does not fold the first rows inside.
const normalize=map=>{
  const sum=[...map.values()].reduce((n,w)=>n+w,0);
  return new Map([...map].map(([bone,w])=>[bone,w/sum]));
};
const suitJointMaps=new Map(ids.map(id=>[id,normalize(new Map(suitInfluences(fitted.f.get(id))))]));
const hops=new Map(ids.map(id=>[id,base.exposed.has(id) ? 0 : Infinity]));
for(let step=1,front=ids.filter(id=>base.exposed.has(id));front.length;step++) {
  const next=[];
  for(const id of front) for(const j of adj.get(id)) if(hops.get(j)===Infinity) {hops.set(j,step);next.push(j);}
  front=next;
}
let jointMaps=new Map(ids.map(id=>{
  const e=base.exposed.get(id);
  return [id,e ? normalize(new Map(e.bones.map((bone,k)=>[bone,e.weights[k]]).filter(([,w])=>w>0))) : suitJointMaps.get(id)];
}));
for(let pass=0;pass<24;pass++) jointMaps=new Map(ids.map(id=>{
  const hop=hops.get(id);
  if(hop===0 || hop>5) return [id,jointMaps.get(id)];
  const mean=new Map();
  for(const j of adj.get(id)) for(const [bone,w] of jointMaps.get(j)) mean.set(bone,(mean.get(bone)??0)+w/adj.get(id).size);
  const t=hop/6;
  for(const [bone,w] of suitJointMaps.get(id)) mean.set(bone,(mean.get(bone)??0)*(1-t)+w*t);
  for(const bone of mean.keys()) if(!suitJointMaps.get(id).has(bone)) mean.set(bone,mean.get(bone)*(1-t));
  return [id,mean];
}));
function vertex(token) {
  if(lookup.has(token)) return lookup.get(token);
  const [id,t]=token.split("/").map(n=>Number(n)-1);
  const point=fitted.f.get(id);
  const exposed=base.exposed.get(id);
  const influences=[...jointMaps.get(id)].filter(([,w])=>w>0).sort((a,b)=>b[1]-a[1]).slice(0,4);
  const sum=influences.reduce((n,item)=>n+item[1],0);
  assert.ok(sum>0,`no joint at ${id}`);
  while(influences.length<4) influences.push([0,0]);
  attrs.position.push(...point.toArray());
  attrs.uv.push(tex[t][0],1-tex[t][1]);
  attrs.skinIndex.push(...(exposed?.bones??influences.map(pair=>pair[0])));
  attrs.skinWeight.push(...(exposed?.weights??influences.map(pair=>pair[1]/sum)));
  let distance=Infinity,index=0;
  if(point.y<.92) for(let j=0;j<suitPosition.count;j++) {
    const d=nearest.fromBufferAttribute(suitPosition,j).distanceToSquared(point);
    if(d<distance) {distance=d;index=j;}
  }
  for(let k=0;k<3;k++) attrs.proximity.push(point.y<.92?proximity[index*3+k]:0);
  const key=lookup.size;
  lookup.set(token,key);
  order.push(id);
  return key;
}
const wanted=new Set(quads.map(q=>q.join()));
let surface=false;
for(const line of obj) {
  if(line.startsWith("g ")) surface=line.trim()==="g body";
  if(!surface || !line.startsWith("f ")) continue;
  const tokens=line.trim().split(/\s+/).slice(1);
  if(!wanted.has(tokens.map(t=>Number(t.split("/")[0])-1).join())) continue;
  const [a,b,c,d]=tokens.map(vertex);
  indices.push(a,b,c,a,c,d);
}
assert.equal(indices.length,quads.length*6);
// Every fitted shape keeps the winding of the same triangle on its reference.
for(const key of Object.keys(fitted)) for(const q of quads) for(const t of [[0,1,2],[0,2,3]]) {
  const [a,b,c]=t.map(k=>fitted[key].get(q[k]));
  const [r,s2,u]=t.map(k=>new Vector3(...shapes[key][q[k]]));
  const n=b.clone().sub(a).cross(c.clone().sub(a)), m=s2.clone().sub(r).cross(u.clone().sub(r));
  assert.ok(n.dot(m)>0,`${key} fit folds near ${a.toArray().map(x=>x.toFixed(3))}`);
}

// Offsets in hundredths of a millimetre: masculine, female muscle, male muscle.
const unit=1e5;
const morph=(list)=>Int16Array.from(list.flatMap(v=>v.toArray()).map(n=>{
  const q=Math.round(n*unit);
  assert.ok(Math.abs(q)<32767,"offset out of range");
  return q;
}));
// Registration to individual finger centroids can give two adjacent
// vertices at the wrist opposing shifts of a centimetre. Diffuse the
// displacement (never the skin itself) around each hand in mesh space.
// Match UV duplicates by their MPFB vertex, keeping separate digits apart.
const hand=new Map();
for(const {p:[x],base:id} of vertices) if(Math.abs(x)>.39)
  hand.set(id,{gain:.76*smooth(Math.abs(x),.39,.445),near:new Set()});
for(let i=0;i<ix.length;i+=3) for(let k=0;k<3;k++) {
  const a=vertices[ix[i+k]].base,b=vertices[ix[i+(k+1)%3]].base;
  if(hand.has(a) && hand.has(b)) {
    hand.get(a).near.add(b);
    hand.get(b).near.add(a);
  }
}
function wristFit(read) {
  let shifts=new Map([...hand.keys()].map(id=>[id,read(id)]));
  for(let step=0;step<6;step++) {
    const next=new Map();
    for(const [id,{near,gain}] of hand) {
      const v=shifts.get(id),mean=new Vector3();
      for(const i of near) mean.add(shifts.get(i));
      next.set(id,near.size ? v.clone().lerp(mean.divideScalar(near.size),gain) : v);
    }
    shifts=next;
  }
  return id=>shifts.get(id)??read(id);
}
const maleShift=wristFit(relative.m);
const skinMorph=morph(vertices.flatMap(v=>[maleShift(v.base),relative.fm(v.base),offset(shapes.mm,shapes.m,v.base)]));
const bodyMorph=morph(order.flatMap(id=>[
  fitted.m.get(id).clone().sub(fitted.f.get(id)),
  fitted.fm.get(id).clone().sub(fitted.f.get(id)),
  fitted.mm.get(id).clone().sub(fitted.m.get(id)),
]));

// Nearest skin or restored-body vertex for every other mesh, in rest pose.
const cloud=[...vertices.map(v=>new Vector3(...v.p)),...order.map(id=>fitted.f.get(id))];
assert.ok(cloud.length<65536);
const cell=.02,grid=new Map();
const cellKey=(x,y,z)=>`${x},${y},${z}`;
cloud.forEach((p,i)=>{
  const k=cellKey(...p.toArray().map(n=>Math.floor(n/cell)));
  if(!grid.has(k)) grid.set(k,[]);
  grid.get(k).push(i);
});
function closest(p) {
  const c=p.toArray().map(n=>Math.floor(n/cell));
  for(let r=1;r<12;r++) {
    let best=-1,distance=Infinity;
    for(let x=-r;x<=r;x++) for(let y=-r;y<=r;y++) for(let z=-r;z<=r;z++)
      for(const i of grid.get(cellKey(c[0]+x,c[1]+y,c[2]+z))??[]) {
        const d=cloud[i].distanceToSquared(p);
        if(d<distance) {distance=d;best=i;}
      }
    if(best>=0 && Math.sqrt(distance)<r*cell) return best;
  }
  throw Error("No nearby skin");
}
const followers=meshes.filter(m=>m!==body);
const follow=followers.map(m=>{
  const p=m.geometry.attributes.position;
  return Uint16Array.from({length:p.count},(_,i)=>closest(nearest.fromBufferAttribute(p,i)));
});

// Pair the authored left and right sculpts. Store one displacement per
// source vertex. UV duplicates and both pieces of every limb seam inherit
// exactly the same movement. Local edits operate on top of the macroshape.
const directory="mpfb2-"+revision+"/src/mpfb/data/targets/";
const local=archive(process.argv[3],mpfbHash,path=>path.startsWith(directory) &&
  /^(arms|torso|legs|stomach|pelvis|head|macrodetails)\//.test(path.slice(directory.length)) &&
  /(-incr|-averagemuscle-maxweight)\.target\.gz$/.test(path));
const pair=(group,name)=>["l","r"].map(side=>group+"/"+side+"-"+name+"-incr");
const regions={
  deltoids:pair("arms","upperarm-shoulder-muscle"),
  biceps:pair("arms","upperarm-muscle"),
  forearms:pair("arms","lowerarm-muscle"),
  pectorals:["torso/torso-muscle-pectoral-incr"],
  back:["torso/torso-muscle-dorsi-incr"],
  abdominals:["stomach/stomach-tone-incr"],
  quads:pair("legs","upperleg-muscle"),
  calves:pair("legs","lowerleg-muscle"),
  softArms:[...pair("arms","upperarm-fat"),...pair("arms","lowerarm-fat")],
  softLegs:[...pair("legs","upperleg-fat"),...pair("legs","lowerleg-fat")],
  softFace:["head/head-fat-incr"],
  softFemale:["macrodetails/universal-female-young-averagemuscle-maxweight"],
  softMale:["macrodetails/universal-male-young-averagemuscle-maxweight"],
};
const sourceIds=[...vertices.map(v=>v.base),...order];
const details=Object.entries(regions).map(([region,stems])=>{
  const delta=new Map();
  for(const stem of stems) {
    const file=directory+stem+".target.gz";
    assert.ok(local[file],file);
    for(const line of gunzipSync(local[file]).toString().split("\n")) if(/^\d/.test(line)) {
      const [id,x,y,z]=line.trim().split(/\s+/).map(Number);
      if(!delta.has(id)) delta.set(id,new Vector3());
      delta.get(id).add(new Vector3(.11*x,.105*y,.108*z));
    }
  }
  const zero=new Vector3();
  const read=id=>delta.get(id)??zero;
  const fit=/^soft(Male|Female|Arms)$/.test(region) ? wristFit(read) : read;
  return ["form:"+region,morph(sourceIds.map(fit))];
});

const blocks=[
  ...details,
  ["position",Float32Array.from(attrs.position)],
  ["uv",Float32Array.from(attrs.uv)],
  ["skinIndex",Uint16Array.from(attrs.skinIndex)],
  ["skinWeight",Float32Array.from(attrs.skinWeight)],
  ["proximity",Uint8Array.from(attrs.proximity)],
  ["index",Uint16Array.from(indices)],
  ["bodyMorph",bodyMorph],
  ["skinMorph",skinMorph],
  ...followers.map((m,i)=>["follow:"+m.material.name,follow[i]]),
];
const header={
  format:"npc-training-1",
  credit:"MPFB base mesh, rig weights and shape targets (CC0), makehumancommunity/mpfb2@232321450cb8",
  vertices:order.length,skin:vertices.length,unit,
};
writeAsset("training.bin",header,blocks);
