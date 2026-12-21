import assert from "node:assert/strict";
import { it } from "node:test";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { Bone, BufferGeometry, Color, Skeleton, Vector4, Float32BufferAttribute, Matrix4, Vector3, Uint16BufferAttribute, type SkinnedMesh, type MeshPhysicalMaterial } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { bindContours, segmentField } from "../../apps/web/src/npc/fitness-layers.ts";
import { parseTraining, trainingMesh } from "../../apps/web/src/npc/fitness-body.ts";
import { clipLine } from "../../apps/web/src/npc/fitness-cut-edge.ts";
import { cutOption, cutOptions, cutTops, cutBottoms, firstCutTop, firstCutBottom } from "../../apps/web/src/npc/fitness-cut-book.ts";
import { mannequin, parseCollection, tailoring, daywear } from "../../apps/web/src/npc/fitness-wardrobe.ts";
import { setIn, armPiece } from "../../apps/web/src/npc/fitness-cut-setin.ts";
import { trimPins } from "../../apps/web/src/npc/fitness-cut-tape.ts";
import { legEdge, cutEdge, gradeLegs } from "../../apps/web/src/npc/fitness-cut-grade.ts";
import { drafting } from "../../apps/web/src/npc/fitness-cut-draft.ts";
import { outerPattern } from "../../apps/web/src/npc/fitness-cut-style.ts";
import { details, upperPattern } from "../../apps/web/src/npc/fitness-cut-details.ts";
import { hemContact } from "../../apps/web/src/npc/fitness-cut-guard.ts";
import { cutLayers } from "../../apps/web/src/npc/fitness-cut-layers.ts";
import { waistGores } from "../../apps/web/src/npc/fitness-cut-gores.ts";
import { cutPrint } from "../../apps/web/src/npc/fitness-fabric-print.ts";
import { flowingTrim } from "../../apps/web/src/npc/fitness-sew-bodice.ts";
import { grain } from "../../apps/web/src/npc/fitness-weave.ts";
import { closeDarts, finishOpening, pressGathers } from "../../apps/web/src/npc/fitness-cut-bodice.ts";
import { shapeSleeves } from "../../apps/web/src/npc/fitness-cut-sleeve.ts";
import { sleeveAxis } from "../../apps/web/src/npc/fitness-panels.ts";
import { envelope } from "../../apps/web/src/npc/fitness-envelope.ts";
import { garmentSurface } from "../../apps/web/src/npc/fitness-surface.ts";
import { tucked } from "../../apps/web/src/npc/fitness-hem.ts";
import { patterns } from "../../apps/web/src/npc/fitness-patterns.ts";
import { profile } from "../../apps/web/src/npc/roster.ts";

it("shares the cut point on an edge while preserving UV islands and joint identity",()=>{
  const g=new BufferGeometry().setIndex([0,1,2,0,2,3,4,5,6]);
  const xyz=[0,0,0, 1,0,0, 1,1,0, 0,1,0, 0,0,0, 1,1,0, 0,1,0];
  const pos=new Float32BufferAttribute(xyz,3);
  g.setAttribute("position",pos);
  g.setAttribute("uv",new Float32BufferAttribute([0,0,1,0,1,1,0,1,1,0,2,1,1,1],2));
  const index=new Uint16BufferAttribute(new Uint16Array(pos.count*4),4);
  const weight=new Float32BufferAttribute(new Float32Array(pos.count*4),4);
  for(let i=0;i<pos.count;i++) {
    index.setXYZW(i,pos.getY(i) ? 8 : 2,5,0,0);
    weight.setXYZW(i,.75,.25,0,0);
  }
  g.setAttribute("skinIndex",index).setAttribute("skinWeight",weight);
  const cut=clipLine(g,i=>pos.getY(i)-.5);
  assert.equal(cut.index!.count,15);
  const p=cut.getAttribute("position"),uv=cut.getAttribute("uv");
  const joints=cut.getAttribute("skinIndex"),w=cut.getAttribute("skinWeight");
  const islands:number[]=[];
  for(let i=0;i<p.count;i++) {
    assert.ok(p.getY(i)>=.5);
    if(p.getX(i)!==.5 || p.getY(i)!==.5) continue;
    islands.push(uv.getX(i));
    assert.deepEqual(Array.from(joints.array.slice(4*i,4*i+4)),[2,8,5,0]);
    assert.deepEqual(Array.from(w.array.slice(4*i,4*i+4)),[.375,.375,.25,0]);
  }
  assert.deepEqual(islands,[.5,1.5]);
  assert.equal(pos.getY(0),0);
});

it("keeps the garment controls scoped to pieces worn and grades longer garments in order",()=>{
  const base={...profile(0,0),top:0,bottom:0,outer:0};
  for(const key of ["neckline","hemLength","legLength","sleeveShape","outerPalette","outerLength","fastening"] as const)
    assert.equal(cutOption(key,base),false,key);
  assert.equal(cutOption("outer",base),true);
  for(let top=firstCutTop;top<firstCutTop+cutTops.length;top++) {
    const p={...base,top};
    const parts=patterns(p);
    assert.equal(parts.top?.shape,cutTops[top-firstCutTop]!.shape);
    assert.equal(cutOption("hemLength",p),!parts.complete);
    assert.equal(cutOption("legLength",p),parts.complete);
    assert.equal(cutOption("neckline",p),true);
    if(details(p)) {
      const g=upperPattern(p).geometry;
      assert.ok(g.index!.count>200);
      for(const a of Object.values(g.attributes)) assert.ok(a.array.every(Number.isFinite));
    }
  }
  for(let bottom=firstCutBottom;bottom<firstCutBottom+cutBottoms.length;bottom++) {
    const p={...base,bottom};
    const pattern=patterns(p).bottom;
    assert.equal(pattern?.shape,cutBottoms[bottom-firstCutBottom]!.shape);
    let height=Infinity;
    for(let legLength=1;legLength<cutOptions.legLength.length;legLength++) {
      const edge=legEdge(pattern,{...p,legLength});
      assert.ok(height>edge);
      height=edge;
    }
  }
  for(let outer=1;outer<cutOptions.outer.length;outer++) {
    const p={...base,outer};
    const {geometry}=outerPattern(p);
    assert.ok(geometry.index!.count>200);
    for(const a of Object.values(geometry.attributes)) assert.ok(a.array.every(Number.isFinite));
    assert.equal(cutOption("outerPalette",p),true);
    assert.equal(cutOption("outerLength",p),outer<=7);
  }
});

async function wearer() {
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const asset=(name:string)=>readFileSync(new URL("../../apps/web/public/npc/"+name,import.meta.url));
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(asset("athlete.glb")).buffer,"");
  const skin=scene.getObjectsByProperty("isSkinnedMesh",true)
    .find(n=>(n as SkinnedMesh<BufferGeometry,MeshPhysicalMaterial>).material.name.endsWith(".body")) as SkinnedMesh;
  const bytes=(name:string)=>Uint8Array.from(gunzipSync(asset(name+".bin"))).buffer;
  const training=parseTraining(bytes("training"));
  return {scene,skin,bytes,training,body:trainingMesh(training,skin)};
}

it("keeps a moving overlayer on the torso, reuses it for dye edits, and removes it on a switch",async()=>{
  const {scene,skin,body}=await wearer();
  const field=bindContours(scene);
  const color=new Color(.23,.32,.47);
  const layers=cutLayers(skin,body,field,skin,body,new Color(.3,.2,.19),color);
  const p={...profile(0,0),top:2,bottom:1,outer:4,outerFabric:0,fabric:0};
  const mesh=()=>scene.getObjectByName("Outer garment") as SkinnedMesh<BufferGeometry,MeshPhysicalMaterial>;
  layers.apply(p);
  const original=mesh().geometry;
  const {bones}=skin.skeleton;
  // Deliberately exclude the jaw, eyes and fingers, as the motion
  // palette does. No garment can use their movement as an anchor.
  const names=["Hips","Neck","Spine","Spine1","Spine2","Head"];
  for(const side of ["Left","Right"]) for(const name of ["Arm","ForeArm","Hand","Shoulder","Breast","Buttock","UpLeg","Leg","Foot","ToeBase"])
    names.push(side+name);
  const indices=new Map(names.map((name,i)=>[name,i]));
  const frames=Array.from({length:12},(_,i)=>names.map(()=>new Matrix4().makeTranslation(.027*Math.sin(2*Math.PI*i/12),0,0)));
  const path={distance:0,indices,frames};
  const read=(t:number)=>{
    layers.move(path,t,1.1,1.9,[],false,true);
    return Float32Array.from(original.getAttribute("position").array);
  };
  const first=read(0),second=read(.33),restored=read(1);
  assert.ok(first.every(Number.isFinite));
  assert.deepEqual(first,restored);
  assert.ok(first.some((x,i)=>Math.abs(x-second[i]!)>.0001));
  const ids=original.getAttribute("skinIndex"),w=original.getAttribute("skinWeight");
  for(let i=0;i<w.count;i++) {
    let sum=0;
    for(let k=0;k<4;k++) {
      const value=w.getComponent(i,k);
      sum+=value;
      if(!value) continue;
      const name=bones[ids.getComponent(i,k)]!.name;
      assert.ok(indices.has(name),name);
      if(first[3*i+1]!<1.09) assert.doesNotMatch(name,/Arm|Hand/);
    }
    assert.ok(Math.abs(sum-1)<1.e-6);
  }
  color.setRGB(.428,.2,.184);
  layers.apply({...p,outerPalette:1});
  assert.equal(mesh().geometry,original);
  assert.ok(mesh().material.color.equals(color));
  layers.apply({...p,outerFabric:19});
  assert.equal(mesh().material.transparent,true);
  assert.ok(mesh().material.depthWrite===false);
  assert.notEqual(mesh().geometry,original);
  layers.apply({...p,outer:0,top:29});
  assert.equal(mesh(),undefined);
  assert.ok(scene.getObjectByName("Cut details"));
  layers.apply({...p,outer:0});
  assert.equal(scene.getObjectByName("Cut details"),undefined);
});

it("grades the flare and gathered breeches independently and registers the cuff and side tape",async()=>{
  const {skin,body,training,bytes}=await wearer();
  const fit=mannequin(skin,body,training);
  const pack=parseCollection(bytes("tailoring"),tailoring);
  const day=parseCollection(bytes("daywear"),daywear);
  function grade(bottom:number,legVolume:number,legLength:number) {
    const p={...profile(0,0),sex:0,top:0,bottom,legVolume,legLength,costumeTrim:3};
    const pattern=patterns(p).bottom!;
    const id=pattern.panel;
    const g=cutEdge(fit.geometry(id>=12 ? day : pack,id%12,p,false,true),pattern,p);
    gradeLegs(g,body.geometry,pattern,p);
    trimPins(g,skin.skeleton,pattern);
    const pin=g.getAttribute("trimPin"),pos=g.getAttribute("position");
    let rim=Infinity;
    for(let i=0;i<pos.count;i++) rim=Math.min(rim,pos.getY(i));
    const shape=(height:number)=>{
      let width=0;
      for(let i=0;i<pos.count;i++) if(Math.abs(pos.getY(i)-height)<.034)
        width=Math.max(width,Math.abs(pos.getX(i)));
      return width;
    };
    let cuff=0,seam=0;
    for(let i=0;i<pos.count;i++) {
      if(pin.getW(i)<.5) continue;
      if(pin.getX(i)<.04) cuff++;
      if(pin.getZ(i)>.6 && Math.abs(pin.getY(i))<.03) seam++;
    }
    assert.ok(cuff>=8 && seam>=8,[bottom,legLength,cuff,seam].join("/"));
    assert.ok(Math.abs(rim-legEdge(pattern,p))<.00021);
    return {shape,rim};
  }
  const flare=grade(20,4,4),narrow=grade(20,1,4);
  assert.ok(flare.shape(.196)>narrow.shape(.196)+.023);
  assert.ok(flare.shape(.196)>flare.shape(.508)+.027);
  const balloon=grade(24,4,1),trim=grade(24,1,1);
  assert.ok(balloon.shape(.76)>trim.shape(.76)+.044);
  assert.ok(balloon.shape(.76)>balloon.shape(balloon.rim)+.035);
  for(const top of [37,39]) {
    const p={...profile(0,0),sex:0,top};
    const cut=setIn(patterns(p).top,p)!;
    const g=armPiece(fit.geometry(pack,cut.panel,p));
    const pos=g.getAttribute("position");
    let right=0,left=0;
    for(let i=0;i<pos.count;i++) {
      assert.ok(Math.abs(pos.getX(i))>.092);
      if(pos.getX(i)<0) right++;
      else left++;
    }
    assert.ok(right>40 && left>40);
  }
});

it("fits a darted bodice, gathers its sleeves and joins the pleated skirt above the hip",async()=>{
  const {skin,body,training,bytes}=await wearer();
  const fit=mannequin(skin,body,training);
  const pack=parseCollection(bytes("tailoring"),tailoring);
  const p={...profile(0,0),sex:0,top:43,bottom:25,legVolume:3,legLength:1,
    neckline:0,sleeveShape:0,sleeveVolume:3,hemLength:0};
  const shirt=patterns(p).top!,skirt=patterns(p).bottom!;
  assert.ok(tucked(shirt));
  assert.equal(details(p),false);
  assert.ok(!tucked(patterns({...p,bottom:6}).top!));
  assert.ok(!tucked(patterns({...p,hemLength:4}).top!));
  const raw=fit.geometry(pack,shirt.panel,p);
  const cut=cutEdge(raw,shirt,p);
  const {skeleton}=skin;
  const contact=envelope([body.geometry,skin.geometry],.97,1.54);
  segmentField(cut,skeleton);
  const {geometry:g,weld}=garmentSurface(cut,()=>.77);
  trimPins(g,skeleton,shirt);
  closeDarts(g,body.geometry,skeleton,p,shirt.hem!,contact);
  const pos=g.getAttribute("position"),pin=g.getAttribute("trimPin");
  const baseline=Float32Array.from(pos.array);
  shapeSleeves(g,skeleton,()=>contact,shirt,p);
  pressGathers(g,weld);
  finishOpening(g,weld,contact);
  const joint=(name:string)=>new Vector3().setFromMatrixPosition(
    skeleton.boneInverses[skeleton.bones.findIndex(b=>b.name===name)]!.clone().invert());
  const q=new Vector3();
  for(const side of ["Left","Right"]) {
    const axis=sleeveAxis(joint(side+"Arm"),joint(side+"ForeArm"),joint(side+"Hand"))!;
    const sign=side==="Left" ? 1 : -1;
    const cuff:number[]=[],cap:number[]=[];
    let neck=0,rise=0;
    for(let i=0;i<pos.count;i++) {
      q.fromBufferAttribute(pos,i);
      if(sign*q.x<0) continue;
      if(Math.abs(q.x)<.048 && q.z>.049) neck=Math.max(neck,q.y);
      if(pin.getW(i)>-.81) continue;
      const radius=axis.at(axis.station(q)).origin.distanceTo(q);
      if(pin.getX(i)<.021) cuff.push(radius);
      if(pin.getX(i)>.07 && pin.getX(i)<.139) {
        cap.push(radius);
        rise=Math.max(rise,Math.abs(q.x-baseline[i*3]!));
      }
    }
    const mid=(v:number[])=>v.sort((a,b)=>a-b)[Math.floor(v.length/2)]!;

    assert.ok(cuff.length>21 && cap.length>25);
    assert.ok(mid(cuff)<.065 && mid(cap)>mid(cuff)*1.54);
    assert.ok(rise>.029 && rise<.087);
    assert.ok(neck>1.318 && neck<1.378);
  }
  const lower=waistGores(body.geometry,skeleton,p,legEdge(skirt,p),true);
  const position=lower.getAttribute("position");
  let high=0,low=1,belt=0,rim=0;
  for(let i=0;i<position.count;i++) {
    const y=position.getY(i),x=Math.abs(position.getX(i));
    high=Math.max(high,y);low=Math.min(low,y);
    if(y>1.048) belt=Math.max(belt,x);
    if(y<.682) rim=Math.max(rim,x);
  }

  assert.ok(high>shirt.hem!+.034);
  assert.ok(Math.abs(low-legEdge(skirt,p))<.028);
  assert.ok(rim>belt+.084);
  // Each gore must be a single sheet all the way to the edge, with
  // no radial crease going back through the neighbouring panel.
  const u=new Vector3(),v=new Vector3();
  for(const cut of [lower,waistGores(body.geometry,skeleton,p,.124,false)]) {
    segmentField(cut,skeleton);
    const {geometry:finished}=garmentSurface(cut,()=>.77);
    const pos=finished.getAttribute("position"),ix=finished.index!.array;
    for(let j=0;j<ix.length;j+=3) {
      q.fromBufferAttribute(pos,ix[j]!);
      u.fromBufferAttribute(pos,ix[j+1]!).sub(q);
      v.fromBufferAttribute(pos,ix[j+2]!).sub(q);
      u.cross(v);
      assert.ok(u.x*q.x+u.z*(q.z-.025)>1e-10);
    }
  }
});

it("carries a single repeat across the fronts of short and long drafted skirts",async()=>{
  const {skin,body}=await wearer();
  for(const bottom of [25,28]) for(const legLength of [1,3,5]) {
    const p={...profile(0,0),top:43,bottom,legLength,legVolume:3};
    const skirt=patterns(p).bottom!,goal=legEdge(skirt,p);
    const g=waistGores(body.geometry,skin.skeleton,p,goal,skirt.shape==="kilt");
    segmentField(g,skin.skeleton);
    grain(g);
    flowingTrim(g,false);
    cutPrint(g,skirt.panel,true);
    const pos=g.getAttribute("position"),uv=g.getAttribute("uv"),chart=g.getAttribute("panelCut");
    let stride=1;
    while(stride<uv.count && uv.getX(stride)===uv.getX(0)) stride++;
    const mid=Math.floor(stride/2);
    const a=new Vector3(),b=new Vector3();
    for(let start=0;start<pos.count;start+=stride) {
      let width=0,tape=0;
      // Repeating a small atlas fragment eight times used to cut
      // large flowers at each panel. Only the back has a join.
      for(let i=start;i<start+stride;i++) {
        assert.ok(chart.getW(i)>=-3,"A drafted skirt has no atlas restart");
        if(i===start) continue;
        a.fromBufferAttribute(pos,i);b.fromBufferAttribute(pos,i-1);
        const step=Math.hypot(chart.getX(i)-chart.getX(i-1),chart.getY(i)-chart.getY(i-1));
        assert.ok(step>.002 && step<.056);
        width+=step;
        tape+=a.distanceTo(b);
      }
      assert.ok(Math.abs(chart.getX(start+mid))<.001);
      assert.ok(width/tape>.74 && width/tape<1.28,"Print width against tape "+width/tape);
    }
    const drop=chart.getY(pos.count-stride+mid)-chart.getY(mid);
    assert.ok(drop>1.09-goal && drop<1.24-goal);
    g.dispose();
  }
});

it("retains the separate skirt rise, extends the hem and grades the waist in fit order",async()=>{
  const {skin,body}=await wearer();
  const a=new Vector3(),b=new Vector3();
  for(const bottom of [25,28]) {
    let before=0;
    for(const ease of [1,0,2,3]) {
      const p={...profile(0,0),top:0,bottom,legVolume:3,legLength:ease===1 || ease===2 ? 1 : 5,ease};
      const skirt=patterns(p).bottom!,goal=legEdge(skirt,p);
      const g=waistGores(body.geometry,skin.skeleton,p,goal,skirt.shape==="kilt");
      const pos=g.getAttribute("position"),uv=g.getAttribute("uv");
      let stay=0,min=1,max=0;
      for(let i=0;i<pos.count;i++) {
        a.fromBufferAttribute(pos,i);
        min=Math.min(min,a.y);
        max=Math.max(max,a.y);
        if(uv.getX(i)===uv.getX(0)) {
          if(i) stay+=a.distanceTo(b);
          b.copy(a);
        }
      }
      assert.ok(stay>before+.006 && stay<1.6);
      assert.ok(Math.abs(max-1.084)<.001 && Math.abs(min-goal)<.012);
      before=stay;
      g.dispose();
    }
  }
});

it("keeps an overhanging front outside a passing thigh between the waist fit rays",()=>{
  const hip=new Bone();
  hip.name="Hips";
  const bones=[hip];
  for(const side of ["Left","Right"]) {
    const thigh=new Bone(),shin=new Bone();
    thigh.name=side+"UpLeg";
    shin.name=side+"Leg";
    thigh.position.set(side==="Left" ? .08 : -.08,.894,.023);
    shin.position.y=-.41;
    hip.add(thigh);
    thigh.add(shin);
    bones.push(thigh,shin);
  }
  hip.updateMatrixWorld(true);
  const skeleton=new Skeleton(bones);
  function square(x:number,y:number,h:number,z:number) {
    const g=new BufferGeometry().setIndex([0,1,2,2,3,0]);
    const pos=new Float32BufferAttribute([-x,y,z,x,y,z,x,y+h,z,-x,y+h,z],3);
    const weight=new Float32BufferAttribute(new Float32Array(16),4);
    const id=new Uint16BufferAttribute(new Uint16Array(16),4);
    for(let i=0;i<4;i++) {
      id.setX(i,pos.getX(i)>0 ? 1 : 3);
      weight.setX(i,1);
    }
    return g.setAttribute("position",pos).setAttribute("cutPosition",pos.clone())
      .setAttribute("skinWeight",weight).setAttribute("skinIndex",id);
  }
  // A front course runs over the interior of a large triangle on
  // the trousers. None of its four corners shares a rest-space cell.
  const lower=square(.143,.62,.24,.151),panel=square(.067,.731,.19,.175);
  const pose={roll:new Vector4(1,3,0,0),world:new Matrix4(),
    hinge:{sample:(_:Vector3,out:Vector3)=>out.setScalar(0)}};
  const project=hemContact(panel,skeleton,[{geometry:lower,free:false,trousers:true}],pose)!;
  const pos=panel.getAttribute("position");
  for(const angle of [0,-.574,-1.21,0]) {
    bones[1]!.rotation.x=bones[3]!.rotation.x=angle;
    hip.updateMatrixWorld(true);
    for(let i=0;i<4;i++) pos.setXYZ(i,i===1 || i===2 ? .067 : -.067,i<2 ? .731 : .921,i<2 ? .126 : .188);
    project();
    for(let i=0;i<2;i++) assert.ok(pos.getZ(i)>.158 && pos.getZ(i)<.169);
    for(let i=2;i<4;i++) assert.ok(Math.abs(pos.getZ(i)-.188)<1e-6);
  }
});

it("keeps a button round across sizes and omits piping down a continuous kurta panel",()=>{
  for(const radius of [.068,.232]) {
    const d=drafting({
      anchor(a,h,at) {
        at.point.set(radius*Math.sin(a),h,.025+radius*Math.cos(a));
      },
      updates:()=>()=>{},
    });
    d.button(0,1.29,.006,.0065);
    const count=d.count;
    const chart=d.build().getAttribute("chart");
    assert.equal(chart.count,count);
    let width=0,height=0;
    for(let i=0;i<count;i++) {
      width=Math.max(width,Math.abs(Math.sin(chart.getX(i))*(radius+chart.getZ(i))));
      height=Math.max(height,Math.abs(chart.getY(i)-1.29));
    }
    assert.ok(width>.006 && Math.abs(width-height)<.00041);
  }
  const p={...profile(0,0),top:29,bottom:19,hemLength:0,neckline:0};
  const g=upperPattern(p).geometry;
  const q=g.getAttribute("chart"),edge=g.getAttribute("border");
  let front=0;
  for(let i=0;i<q.count;i++) {
    if(q.getY(i)<.681 || q.getY(i)>.989 || Math.abs(q.getX(i))>.07) continue;
    front++;
    assert.ok(edge.getY(i)>.018);
  }
  assert.ok(front>12);
});
