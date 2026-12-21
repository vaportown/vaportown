import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { gunzipSync } from "node:zlib";
import { BufferGeometry, InterleavedBuffer, InterleavedBufferAttribute, Matrix4, Vector3 } from "three";
import { cuts, fibres, firstCut, generatedCuts, hairLengths, hanging, longWaveStyle, shavedStyle, thinningStyle, panels, parseHair } from "../../apps/web/src/npc/fitness-hair.ts";
import { guidedHair, restGuides, solveGuides } from "../../apps/web/src/npc/fitness-tresses.ts";
import { alternatives, label, profile, traits } from "../../apps/web/src/npc/roster.ts";

const source=()=>Uint8Array.from(gunzipSync(readFileSync(new URL("../../apps/web/public/npc/hair.bin",import.meta.url)))).buffer;
const hair=parseHair(source());

it("rejects broken card topology, incomplete files, and invalid strand locations",()=>{
  const buffer=source();
  assert.throws(()=>parseHair(buffer.slice(0,-20)));
  for(const name of ["index:6","roots:2"]) {
    const data=buffer.slice(0);
    const block=parseHair(data).blocks.get(name)!;
    new Uint8Array(data,block.byteOffset,2).fill(255);
    assert.throws(()=>parseHair(data));
  }
  const sites=parseHair(buffer).blocks.get("roots:8")!;
  new Uint8Array(buffer,sites.byteOffset+2,2).fill(180);
  assert.throws(()=>parseHair(buffer));
});

it("keeps both rigs in the correct hair atlas tile at each subdivision level",()=>{
  assert.deepEqual(traits.style.slice(firstCut,longWaveStyle),cuts);
  assert.deepEqual(traits.style.slice(longWaveStyle),generatedCuts);
  for(let id=0;id<cuts.length;id++) for(const sex of [0,1]) {
    const p={...profile(0,0),sex,style:id+firstCut,density:sex*3,length:2*sex};
    const g=panels(hair,id,p);
    assert.equal(g.index!.count,4*hair.blocks.get("index:"+id)!.length);
    const uv=g.getAttribute("uv"),pos=g.getAttribute("position");
    assert.equal(pos.count,uv.count);
    assert.ok(g.getAttribute("normal").array.every(Number.isFinite));
    for(let i=0;i<pos.count;i++) {
      assert.equal(Math.floor(uv.getX(i)*4)+4*Math.floor(uv.getY(i)*3),id);
      assert.ok(pos.getY(i)>.94 && pos.getY(i)<1.85);
    }
    if(sex || ![1,4,6].includes(id)) continue;
    const strands=fibres(g,hair,id);
    assert.ok(strands.getAttribute("position").count>6000);
    assert.ok(strands.getAttribute("position").array.every(Number.isFinite));
  }
});

it("fits the back, preserves segment lengths, and repeats the same hair pose after a seek",()=>{
  const config={top:1.56,bottom:.994,columns:5,bound:false,braid:false};
  const rest=restGuides(config);
  const path={indices:new Map([["Head",0],["Spine2",1]]),distance:1.1,
    frames:Array.from({length:96},(_,i)=>{
      const theta=i*Math.PI/48;
      const spine=new Matrix4().makeRotationX(.4-.4*Math.cos(theta));
      const head=spine.clone().multiply(new Matrix4().makeTranslation(0,1.56,0))
        .multiply(new Matrix4().makeRotationX(-.2+.2*Math.cos(theta)))
        .multiply(new Matrix4().makeTranslation(0,-1.56,0));
      return [head,spine];
    })};
  const wall=Array.from({length:30},(_,j)=>({
    point:new Vector3(0,.855+.023*j,-.096),links:[["Spine2",1] as [string,number]],
  }));
  assert.throws(()=>solveGuides(path,wall,config,NaN));
  const sequence=solveGuides(path,wall,config,2.4);
  const faster=solveGuides(path,wall,config,1.2);
  assert.ok(sequence[12]!.at(-1)!.distanceTo(faster[12]!.at(-1)!)>.01);
  let travel=0;
  for(const frame of sequence) for(let i=0;i<frame.length;i++) {
    const p=frame[i]!,base=rest[i]!,j=i-config.columns;
    if(j<0) assert.ok(p.distanceTo(base)<1e-6);
    else {
      const gap=p.distanceTo(frame[j]!);
      assert.ok(Math.abs(gap-base.distanceTo(rest[j]!))<1e-6);
      travel=Math.max(travel,p.distanceTo(base));
    }
  }
  assert.ok(travel>.12);
  const g=panels(hair,6,{...profile(0,0),length:0});
  const guide=guidedHair(g,config);
  guide.fit(wall);
  const p=g.getAttribute("position"),original=p.array.slice();
  guide.sample(path,.5,2.4);
  const bent=p.array.slice();
  assert.notDeepEqual(bent,original);
  const toBack=path.frames[48]![1]!.clone().invert().multiply(path.frames[48]![0]!);
  const point=new Vector3();
  let lower=0;
  for(let i=0;i<p.count;i++) {
    point.fromBufferAttribute(p,i).applyMatrix4(toBack);
    if(point.y>1.46 || point.y<.94 || Math.abs(point.x)>.142) continue;
    lower++;
    assert.ok(point.z<=-.096);
  }
  assert.ok(lower>500);
  guide.sample(path,.8,2.4);
  guide.sample(path,.5,2.4);
  assert.deepEqual(p.array,bent);
  guide.sample(undefined,0,2.4);
  assert.deepEqual(p.array,original);
});

it("keeps long waves available on both rigs without indexing an extra atlas tile",()=>{
  assert.equal(longWaveStyle,18);
  assert.equal(longWaveStyle-firstCut,hair.vertices);
  for(const sex of [0,1]) {
    const p={...profile(0,0),sex,style:longWaveStyle,softness:0};
    assert.equal(label("style",p)[p.style],"Long waves");
    assert.deepEqual(alternatives(p,"hair").map(row=>row.profile.style),[14,p.style,13]);
    assert.ok(hairLengths(p) && hanging(p));
    assert.ok(!hanging({...p,surface:1}));
  }
});

it("selects shaved and thinning styles on both rigs outside the card atlas",()=>{
  assert.deepEqual([shavedStyle,thinningStyle],[19,20]);
  for(const sex of [0,1]) {
    const shaved={...profile(0,0),sex,style:shavedStyle};
    const thin={...shaved,style:thinningStyle};
    assert.equal(label("style",shaved)[shaved.style],"Shaved scalp");
    assert.equal(label("style",thin)[thin.style],"Thinning crown");
    assert.ok(!hairLengths(shaved) && hairLengths(thin));
    assert.deepEqual(label("length",thin),["Grown out","Trimmed","Close"]);
    assert.equal(label("density",shaved)[1],"Sparse");
    assert.equal(label("density",thin)[3],"Dense");
    assert.equal(label("density",{...thin,style:longWaveStyle}),traits.density);
    assert.ok(!hanging(shaved) && !hanging(thin));
    assert.ok(shavedStyle>=firstCut+hair.vertices && thinningStyle>=firstCut+hair.vertices);
  }
});

it("allows both long cuts with body inertia off on either rig",()=>{
  for(const sex of [0,1]) {
    const base={...profile(0,0),sex,softness:0};
    const choices=alternatives(base,"hair");
    assert.equal(choices.length,3);
    assert.equal(choices.filter(p=>hanging(p.profile)).length,2);
    for(const {profile:p} of choices) {
      assert.deepEqual({...p,style:base.style},base);
      assert.ok(!hanging({...p,surface:1}));
    }
  }
});

it("preserves interleaved UVs and skin weights when switching from movement to portrait",()=>{
  // The exported ponytail stores positions, normals, UVs, and joint data
  // in the same vertex buffer. Only the first six floats can move.
  const g=new BufferGeometry();
  const bytes=new Float32Array(Array.from({length:12},(_,i)=>[
    .012,1.672-.021*i,-.11, .6,0,-.8, .2,.54, 0, .45,.31,.24,0,
  ]).flat());
  const buffer=new InterleavedBuffer(bytes,13);
  g.setAttribute("position",new InterleavedBufferAttribute(buffer,3,0));
  g.setAttribute("normal",new InterleavedBufferAttribute(buffer,3,3));
  const path={distance:2,indices:new Map([["Head",0],["Spine2",1]]),
    frames:Array.from({length:96},()=>[new Matrix4(),new Matrix4()])};
  const guide=guidedHair(g,{columns:1,braid:false,bound:true,top:1.68,bottom:1.40});
  const base=bytes.slice();
  guide.sample(path,.25,2);
  assert.notDeepEqual(bytes,base);
  guide.sample(undefined,0,2);
  assert.deepEqual(bytes,base);
});
