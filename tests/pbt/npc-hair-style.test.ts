import assert from "node:assert/strict";
import { it } from "node:test";
import { SphereGeometry, Vector3, type Vector4, type WebGLProgramParametersWithUniforms } from "three";
import { hairLengths, hanging, mohawkStyle, shapedCuts, dyeColors, dyePatterns, hairOption } from "../../apps/web/src/npc/fitness-hair.ts";
import { dyeSwatches } from "../../apps/web/src/npc/fitness-hair-dye.ts";
import { sideGrowth } from "../../apps/web/src/npc/fitness-hair-styles.ts";
import { scalpCenter, scalpGrid } from "../../apps/web/src/npc/fitness-follicles.ts";
import { comb, crownAllowance, needsHairContact } from "../../apps/web/src/npc/fitness-locks.ts";
import { strands } from "../../apps/web/src/npc/fitness-strands.ts";
import { profile, label } from "../../apps/web/src/npc/roster.ts";

const grid=scalpGrid(new SphereGeometry(1,64,48).scale(.079,.1,.104).translate(...scalpCenter.toArray()));
const person={...profile(0,0),face:3,age:1,length:0,density:0};
const top=(style:number,crest:number,length=0)=>{
  const p={...person,style,crest,length};
  const {locks}=comb(grid,p,0);
  const d=new Vector3();
  let rise=0;
  for(const l of locks) {
    if(l.kind!=="sweep") continue;
    for(const v of l.rest) {
      d.subVectors(v,scalpCenter).normalize();
      const below=grid(Math.atan2(d.x,d.z),Math.acos(d.y));
      rise=Math.max(rise,d.dot(v.clone().sub(below)));
    }
  }
  assert.ok(rise<crownAllowance(p),"Crown clears the fitted overhead grip");
  return rise;
};

it("keeps the first 21 IDs and fits each new cut on both rigs",()=>{
  assert.equal(mohawkStyle,21);
  for(const sex of [0,1]) for(const [i,name] of shapedCuts.entries()) {
    const style=mohawkStyle+i,p={...person,style,sex};
    assert.equal(label("style",p)[style],name);
    assert.ok(hairLengths(p) && hairOption("crest",p) && hairOption("sideFade",p));
    assert.equal(hanging(p),[22,25,28].includes(style));
    assert.equal(needsHairContact(p),[22,25,26,27,28].includes(style));
    const shape=comb(grid,p,0);
    assert.ok(shape.locks.length>120);
    for(const l of shape.locks) {
      const root=l.rest[0]!,v=root.clone().sub(scalpCenter).normalize();
      assert.ok(root.distanceTo(grid(Math.atan2(v.x,v.z),Math.acos(v.y)))<.002);
      assert.ok(l.rest.every(x=>Number.isFinite(x.x+x.y+x.z)));
    }
  }
});

it("grades the ridge, side, and rear lengths independently",()=>{
  for(const style of [21,22,23,24,25,26,27,28]) {
    assert.ok(top(style,3)>top(style,1)+.004,"Crest on style "+style);
    const side=(sideFade:number)=>sideGrowth({...person,style,sideFade},.99,.035,.087);
    assert.ok(side(1)>side(2) && side(2)>side(3));
    if(!hanging({...person,style})) continue;
    const hem=(length:number)=>Math.min(...comb(grid,{...person,style,length},0).locks.filter(l=>l.kind==="fall").map(l=>l.rest.at(-1)!.y));
    assert.ok(hem(0)+.065<hem(1) && hem(1)+.045<hem(2),"Layered length on style "+style);
  }
});

it("offers length on the short layered cuts and curls, and hides it for fixed styles",()=>{
  for(const sex of [0,1]) {
    const p={...person,sex};
    assert.ok(!hairLengths({...p,style:2}));
    assert.ok(!hairLengths({...p,style:19}));
    for(const style of [6,7,8,9,10]) {
      assert.ok(hairLengths({...p,style}),label("style",p)[style]);
      assert.deepEqual(label("length",{...p,style}),["Grown out","Trimmed","Close"]);
      const guides=(length:number)=>comb(grid,{...p,style,length},0).locks;
      const long=guides(0),short=guides(2);
      assert.equal(long.length,short.length);
      assert.ok(long.some((l,i)=>l.rest.at(-1)!.distanceTo(short[i]!.rest.at(-1)!)>.003),label("style",p)[style]);
    }
  }
});

it("ignores a previous cut's length when the editor hides the control",()=>{
  for(const [sex,style] of [[0,2],[1,2],[1,1],[0,19],[1,19]] as const) {
    const p={...person,sex,style};
    assert.ok(!hairLengths(p));
    const guides=(length:number)=>comb(grid,{...p,length},0).locks;
    const long=guides(0),short=guides(2);
    assert.equal(long.length,short.length);
    assert.ok(long.every((l,i)=>l.rest.every((v,j)=>v.equals(short[i]!.rest[j]!))),label("style",p)[style]);
  }
});

it("trims the brushed crop at the fringe without shifting the follicles",()=>{
  const p={...person,sex:1,style:0};
  assert.ok(hairLengths(p));
  assert.deepEqual(label("length",p),["Grown out","Trimmed","Close"]);
  assert.equal(hairLengths({...p,style:1}),false);
  const roots:Vector3[]=[];
  let edge=0;
  for(const length of [0,1,2]) {
    const {locks}=comb(grid,{...p,length},1);
    const forehead:number[]=[];
    for(const [i,l] of locks.entries()) {
      if(!length) roots.push(l.rest[0]!);
      else assert.ok(roots[i]!.distanceTo(l.rest[0]!)<1e-8);
      const tip=l.rest.at(-1)!;
      if(l.kind==="sweep" && !l.fine && Math.abs(tip.x)<.035 && tip.z>.12) forehead.push(tip.y);
    }
    assert.equal(roots.length,locks.length);
    assert.ok(forehead.length>40);
    forehead.sort((a,b)=>a-b);
    const line=forehead[Math.floor(forehead.length*.2)]!;
    assert.ok(line>edge+.002,"The trim should lift the fringe");
    edge=line;
  }
});

it("keeps follicles and ties in place when changing texture",()=>{
  for(const style of [0,1,2,5,11,12,13,14,15,16,17,18,21,22,25,26,28]) {
    const cut=(hairTexture:number)=>comb(grid,{...person,style,hairTexture},0);
    const plain=cut(0);
    for(const value of [1,2,3]) {
      const other=cut(value);
      assert.equal(other.locks.length,plain.locks.length);
      let changes=0;
      for(const [k,l] of other.locks.entries()) {
        const base=plain.locks[k]!;
        assert.ok(base.rest[0]!.equals(l.rest[0]!));
        if(base.pin===plain.steps) assert.ok(base.rest.at(-1)!.equals(l.rest.at(-1)!));
        if(Math.abs(l.frizz-base.frizz)>.000015) changes++;
      }
      assert.ok(changes>30,"Texture option "+value+" on style "+style);
    }
  }
});

it("binds the dye to the comb, preserves the guide cache and restores the base colour",()=>{
  const p={...person,style:18};
  assert.equal(p.dye,0);
  assert.ok(!hairOption("dyePattern",p) && !hairOption("dyeAmount",p));
  assert.ok(!hairOption("dye",{...p,style:19}));
  assert.equal(dyeColors.length,dyeSwatches.length);
  const shape=comb(grid,p,1),hair=strands(shape,1),material=hair.mesh.material;
  const s={uniforms:{},vertexShader:"#include <project_vertex>",fragmentShader:"#include <color_fragment>\n#include <lights_fragment_maps>"} as unknown as WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(s,null!);
  assert.match(s.fragmentShader,/#ifdef USE_ENVMAP[\s\S]*getIBLRadiance\(geometryViewDir,bentNormal/);
  assert.ok(!s.fragmentShader.includes("ENVMAP_TYPE_CUBE_UV"));
  const color=s.uniforms.salonColor!.value as Vector4;
  const attribute=hair.mesh.geometry.getAttribute("section");
  const field=hair.field.image.data;
  const masks=new Set<string>();
  try {
    for(let dyePattern=0;dyePattern<dyePatterns.length;dyePattern++) {
      const q={...p,dyePattern,dye:12,dyeAmount:2};
      assert.ok(hairOption("dyePattern",q) && hairOption("dyeAmount",q));
      hair.dye(q);
      assert.equal(s.uniforms.salonPattern!.value,dyePattern);
      assert.ok(color.w>.9 && color.z>color.x);
      if(dyePattern>=4 && dyePattern<=8) {
        let high=0,low=0;
        for(let k=0;k<attribute.count;k++) {
          if(attribute.getX(k)>.69) high++;
          if(attribute.getX(k)<.15) low++;
        }
        assert.ok(high>30 && low>30,"Dye placement "+dyePattern+" needs two colours");
        masks.add(high+"/"+low);
      }
      const initial=attribute.array.slice();
      hair.dye({...q,dye:5,dyeAmount:1});
      assert.deepEqual(attribute.array,initial);
      assert.ok(color.w<.5 && color.x>color.z);
      assert.equal(hair.field.image.data,field);
    }
    assert.equal(masks.size,5);
    hair.dye(p);
    assert.equal(color.w,0);
  } finally {
    hair.dispose();
  }
});

it("supports the inner layers and rounds the bend behind each ear",()=>{
  for(const style of [22,28]) for(const sex of [0,1]) {
    const p={...person,sex,style,hairTexture:style===22 ? 1 : 0};
    const {locks,steps}=comb(grid,p,1);
    const turns:number[]=[];
    let left=0,right=0;
    const before=new Vector3(),after=new Vector3();
    for(const {kind,pin,rest} of locks) {
      if(kind!=="fall") continue;
      const start=rest[pin]!;
      before.subVectors(start,rest[pin-1]!);
      after.subVectors(rest[pin+1]!,start);
      turns.push(before.angleTo(after)*180/Math.PI);
      if(pin>.4*steps && Math.abs(start.x)>.039) {
        if(start.x>0) left++;
        else right++;
      }
    }
    turns.sort((a,b)=>a-b);
    assert.ok(Math.min(left,right)>20,"Paired underlayers on style "+style);
    assert.ok(turns[Math.floor(.5*turns.length)]!<15);
    assert.ok(turns[Math.floor(.9*turns.length)]!<(style===22 ? 25 : 35));
  }
});
