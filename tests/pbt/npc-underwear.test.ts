import { firstCutTop, firstCutBottom } from "../../apps/web/src/npc/fitness-cut-book.ts";
import { poseLink, readPose } from "../../apps/web/src/npc/fitness-link.ts";
import { braFor, bras, briefs, firstBra, firstBrief, supportFit } from "../../apps/web/src/npc/fitness-underwear.ts";
import { dynamics, textileTies } from "../../apps/web/src/npc/fitness-inertia.ts";
import { seatSupport } from "../../apps/web/src/npc/fitness-tissue-seat.ts";
import { patterns } from "../../apps/web/src/npc/fitness-patterns.ts";
import { alternatives, dress, profile, traits } from "../../apps/web/src/npc/roster.ts";
import { bindLook, coverage } from "../../apps/web/src/npc/fitness-look.ts";
import { parseHead } from "../../apps/web/src/npc/fitness-head.ts";
import { parseTraining } from "../../apps/web/src/npc/fitness-body.ts";
import { makePose } from "../../apps/web/src/npc/pose.ts";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { Vector3, type SkinnedMesh, type MeshPhysicalMaterial, type BufferGeometry } from "three";
import { it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

it("compares cuts on one moving wearer without changing the textile or fit",()=>{
  const person=Object.freeze({...dress(profile(0,0),"Halter dress"),motion:11,wind:3,adiposity:3,support:1});
  assert.deepEqual(traits.top.slice(firstBra,firstCutTop),bras.map(c=>c.name));
  assert.deepEqual(traits.bottom.slice(firstBrief,firstCutBottom),briefs.map(c=>c.name));
  const ids=new Set<number>();
  for(const mode of ["bras","briefs","shorts"]) {
    const options=alternatives(person,mode);
    assert.equal(options.length,3);
    for(const {profile:p,name} of options) {
      for(const key of Object.keys(traits) as (keyof typeof traits)[])
        if(key!=="top" && key!=="bottom") assert.equal(p[key],person[key],key);
      assert.equal(patterns(p).complete,false);
      if(mode==="bras") {
        assert.equal(braFor(p.top)?.name,name);
        assert.equal(p.bottom,person.bottom);
      } else {
        assert.equal(traits.bottom[p.bottom],name);
        ids.add(p.bottom);
      }
    }
  }
  assert.equal(ids.size,briefs.length);
  assert.equal(person.top,16);
  assert.equal(coverage(person).suitBottom,false);
});

it("compares trim on the current cut and carries a coordinated set through a pose link",()=>{
  const owner=Object.freeze({...profile(7,2),top:firstBra+3,bottom:firstBrief+5,palette:11});
  const cuts=alternatives(owner,"trim");
  assert.equal(cuts.length,3);
  assert.equal(new Set(cuts.map(x=>x.profile.trim)).size,3);
  for(const {profile:p} of cuts) {
    assert.deepEqual(p,{...owner,trim:p.trim});
    assert.deepEqual(readPose("#"+poseLink("detail",7,2,0,p,.46,.51))!.profile,p);
  }
  for(const {profile:p} of alternatives(dress(owner,"Halter dress"),"trim")) {
    assert.ok(braFor(p.top));
    assert.equal(p.bottom,firstBrief);
  }
});

it("uses panel extension and coverage for motion, and respects an explicit level of support",()=>{
  const base={...profile(1,0),sex:0,softness:3,support:0,top:firstBra,bottom:firstBrief};
  const read=(which:number,support=0)=>{
    const p={...base,top:firstBra+which,support};
    const springs=dynamics(p);
    return [supportFit(p),springs[0]!.gain,textileTies(p,springs)[0]!.tie.linear.y] as const;
  };
  const contour=read(0),rib=read(1),longline=read(2);
  assert.ok(rib[0]<contour[0] && contour[0]<longline[0]);
  assert.ok(rib[1]>contour[1] && contour[1]>longline[1]);
  assert.ok(rib[2]<contour[2] && contour[2]<longline[2]);
  for(const support of [1,2,3]) assert.deepEqual(read(1,support),read(2,support));
  const boxer={...base,bottom:firstBrief+2};
  assert.ok(seatSupport(boxer)>seatSupport(base));
  assert.ok(seatSupport({...boxer,ease:1})>seatSupport({...boxer,ease:3}));
  assert.ok(seatSupport(base)>seatSupport({...base,bottom:firstBrief+5}));
});

// Follow directed boundary edges of the face, ignoring the six
// independent courses of the rolled elastic. Check the worn mesh
// rather than the original patterns, including the nested outer cut.
function audit(g:BufferGeometry,holes:number,lower:boolean) {
  const p=g.getAttribute("position"),c=g.getAttribute("pattern"),w=g.getAttribute("skinWeight");
  const knit=g.getAttribute("knitCut"),index=g.index!,widths=g.getAttribute("tapeWidth");
  const count=c.count;
  const edges=new Set<number>();
  let folded=0,band=0;
  for(let i=0;i<count;i++) {
    assert.ok(Number.isFinite(p.getX(i)+p.getY(i)+p.getZ(i)));
    assert.ok(Math.abs(w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i)-1)<1.e-5);
    assert.ok(Number.isFinite(knit.getX(i)+knit.getY(i)+knit.getZ(i)+knit.getW(i)));
    if(c.getW(i)<0) {folded++;continue;}
    assert.equal(c.getW(i),Math.min(widths.getX(i),widths.getY(i)));
    if(knit.getZ(i)<.001) band++;
    // Adjacent cloth panels used to exchange sides in this hollow.
    if(lower && c.getZ(i)<-.045 && c.getY(i)>.866 && Math.abs(c.getX(i))>.0009)
      assert.ok(c.getX(i)*p.getX(i)>0,g.name+" crossed the rear seam");
  }
  for(let i=0;i<index.count;i+=3) {
    if(c.getW(index.getX(i))<0) continue;
    for(let j=0;j<3;j++) {
      const a=index.getX(i+j),b=index.getX(i+(j+1)%3);
      if(!edges.delete(b*count+a)) edges.add(a*count+b);
    }
  }
  const next=new Map<number,number>();
  for(const e of edges) next.set(Math.floor(e/count),e%count);
  assert.equal(folded,6*edges.size);
  assert.equal(next.size,edges.size);
  assert.equal(new Set(next.values()).size,next.size);
  assert.ok(band>50);
  let loops=0;
  while(next.size) {
    const origin=next.keys().next().value!;
    let id=origin;
    do {
      assert.ok(c.getW(id)<.00001);
      const after=next.get(id);
      assert.ok(after!==undefined);
      next.delete(id);
      id=after;
    } while(id!==origin);
    loops++;
  }
  assert.equal(loops,holes,g.name);
}

it("keeps bindings closed on both rigs and removes the outer panel with its opaque liner",async()=>{
  const file=(name:string)=>readFileSync(new URL("../../apps/web/public/npc/"+name,import.meta.url));
  const bin=(name:string)=>Uint8Array.from(gunzipSync(file(name+".bin"))).buffer;
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  const pose=makePose(scene);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(bin("training")),parseHead(bin("head")));
  const actors=()=>scene.getObjectsByProperty("isSkinnedMesh",true) as SkinnedMesh<BufferGeometry,MeshPhysicalMaterial>[];
  const visible=()=>actors().filter(m=>m.visible && m.geometry.hasAttribute("knitCut"));
  const pick=(name:string)=>{
    const match=visible().filter(m=>m.geometry.name===name);
    assert.equal(match.length,1,name);
    return match[0]!;
  };
  const base={...profile(0,0),sex:0,top:firstBra,bottom:firstBrief+5,support:0,style:2};
  const v=new Vector3();
  let first:ArrayLike<number>|undefined;
  for(const sex of [0,1]) for(const i of [5,4,0,1,2,3]) {
    const j=i%bras.length,top=bras[j]!,bottom=briefs[i]!;
    const p={...base,top:firstBra+j,bottom:firstBrief+i,sex,
      build:sex ? 2 : 1,volume:i%4,adiposity:i%5,fabric:i,ease:i%4};
    look.apply(p);
    const bra=pick(top.name),layered=bottom.kind==="thong";
    const pants=pick(layered ? "Fit liner" : bottom.name);
    if(!first) first=pants.geometry.getAttribute("position").array.slice();
    audit(bra.geometry,top.kind==="bandeau" ? 2 : 4,false);
    audit(pants.geometry,3,true);
    const hardware=scene.getObjectsByProperty("name","Bra hardware") as SkinnedMesh[];
    assert.equal(hardware.length,Number(top.kind==="contour" || top.kind==="bandeau"));
    for(const mesh of hardware) {
      assert.equal(mesh.parent,bra);
      assert.equal(mesh.skeleton,bra.skeleton);
      assert.ok(mesh.customDepthMaterial);
      const weight=mesh.geometry.getAttribute("skinWeight"),n=mesh.geometry.getAttribute("normal");
      for(let k=0;k<weight.count;k++) {
        assert.ok(Math.abs(weight.getX(k)+weight.getY(k)+weight.getZ(k)+weight.getW(k)-1)<1.e-5);
        assert.ok(Math.abs(v.fromBufferAttribute(n,k).length()-1)<1.e-5);
      }
    }
    if(top.kind==="contour") {
      // Several triangles cross the strap. One interpolated minimum
      // distance would draw a diagonal line of piping through it.
      const g=bra.geometry,cut=g.getAttribute("pattern"),width=g.getAttribute("tapeWidth");
      let left=0,right=0,separate=0;
      for(let a=0;a<g.index!.count;a+=3) {
        const ids=[a,a+1,a+2].map(j=>g.index!.getX(j));
        if(ids.some(i=>cut.getY(i)<1.383 || cut.getW(i)<0)) continue;
        let x=0,y=0,nearest=0;
        for(const i of ids) {
          x+=width.getX(i);
          y+=width.getY(i);
          nearest+=cut.getW(i);
          if(width.getX(i)<.001) left++;
          if(width.getY(i)<.001) right++;
        }
        if(Math.min(x,y)-nearest>.002) separate++;
      }
      assert.ok(left>5 && right>5 && separate>0);
    }
    if(layered) audit(pick(bottom.name).geometry,3,true);
    assert.equal(visible().length,layered ? 3 : 2);
    for(const panel of visible()) {
      assert.equal(panel.material.transparent,false);
      assert.equal(panel.material.opacity,1);
      assert.ok(panel.customDepthMaterial);
    }
    for(const [motion,value] of [["squat",83],["raise",138]] as const) {
      pose(motion,value,.86);
      scene.updateMatrixWorld(true);
      for(const panel of [...visible(),...hardware]) {
        const n=panel.geometry.getAttribute("position").count;
        for(let k=0;k<n;k+=19) {
          panel.getVertexPosition(k,v);
          assert.ok(Number.isFinite(v.lengthSq()));
        }
      }
    }
  }
  look.apply({...base,top:18});
  assert.equal(scene.getObjectByName("Bra hardware"),undefined);
  assert.equal(visible().length,0);
  look.apply({...base,surface:1});
  assert.equal(visible().length,0);
  look.apply({...base,top:firstBra+1,build:1,volume:1,fabric:5,ease:1,adiposity:0});
  assert.deepEqual(pick("Fit liner").geometry.getAttribute("position").array,first);
});
