import { waistPalette } from "../../apps/web/src/npc/fitness-lap.ts";
import { bindContours } from "../../apps/web/src/npc/fitness-layers.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { gunzipSync } from "node:zlib";
import { BufferAttribute, BufferGeometry, InterleavedBuffer, InterleavedBufferAttribute, MathUtils, Matrix4, SkinnedMesh, Triangle, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { parseTraining } from "../../apps/web/src/npc/fitness-body.ts";
import { garmentSurface, refineSurface } from "../../apps/web/src/npc/fitness-surface.ts";
import { envelope } from "../../apps/web/src/npc/fitness-envelope.ts";
import { footingFor, pathFor, posesFor, settlePose } from "../../apps/web/src/npc/fitness-inertia.ts";
import { parseHead } from "../../apps/web/src/npc/fitness-head.ts";
import { bindLook } from "../../apps/web/src/npc/fitness-look.ts";
import { bandAt, sections, tape } from "../../apps/web/src/npc/fitness-sew.ts";
import { neckline, panelContact } from "../../apps/web/src/npc/fitness-sew-surface.ts";
import { makePose } from "../../apps/web/src/npc/pose.ts";
import { profile, sample } from "../../apps/web/src/npc/roster.ts";

it("keeps colliding weld keys distinct and transfers padded joint attributes in draw order",()=>{
  // At 10 micrometre precision these coordinates share low bits. The UV seam at
  // index 5 is the only duplicate, with a separate texture address.
  const xyz=new Float32Array([
    0,1,0, .032,1,0, .032,1.032,0, 0,1.032,0, -.032,1,0, .000003,1,0,
  ]);
  const g=new BufferGeometry().setIndex([0,1,2,2,3,5,5,3,4]);
  const pos=new BufferAttribute(xyz,3),n=pos.count;
  g.setAttribute("position",pos);
  g.setAttribute("uv",new BufferAttribute(Float32Array.from({length:n*2},(_,i)=>i/n),2));
  g.setAttribute("segmentOffset",pos.clone());
  g.setAttribute("proximity",pos.clone());
  const indices=new Uint16Array(n*4),loads=new Uint8Array(n*4);
  for(let j=0;j<n;j++) {
    indices.set([j+1,7,j+10,0],4*j);
    loads.set([97,80,78,0],4*j);
  }
  g.setAttribute("skinIndex",new BufferAttribute(indices,4));
  g.setAttribute("skinWeight",new BufferAttribute(loads,4,true));
  const base=garmentSurface(g,()=>.72);
  const {near,rim,rep}=refineSurface(g,()=>.72);
  assert.deepEqual(rep,[0,1,2,3,4,0]);
  assert.deepEqual([...near[0]!],[1,2,3,4]);
  assert.deepEqual([...rim[0]!],[1,4]);
  const interleaved=new Uint16Array(6*n);
  for(let j=0;j<n;j++) interleaved.set([31,...indices.subarray(4*j,4*j+4),32],6*j);
  g.setAttribute("skinIndex",new InterleavedBufferAttribute(new InterleavedBuffer(interleaved,6),4,1));
  const data=new Uint8Array(7*n);
  for(let j=0;j<n;j++) data.set([125,127,...loads.subarray(4*j,4*j+4),128],7*j);
  g.setAttribute("skinWeight",new InterleavedBufferAttribute(new InterleavedBuffer(data,7),4,2,true));
  const padded=garmentSurface(g,()=>.72);
  for(const key of ["skinIndex","skinWeight","position","uv","normal"])
    assert.deepEqual(padded.geometry.getAttribute(key).array,base.geometry.getAttribute(key).array);
});

it("welds seam midpoints across split UVs with stable joint ranking after a fit edit",()=>{
  const g=new BufferGeometry().setIndex([0,1,2,3,4,5]);
  const p=new BufferAttribute(new Float32Array([
    0,1,0,.1,1,0,0,.9,.013, .000003,.9,.013,.1,1,0,.1,.9,-.007,
    2.62144,1,0, 0,3.62144,0, 0,1,1.31072, .000006,1,0,
  ]),3);
  g.setAttribute("position",p);
  g.setAttribute("uv",new BufferAttribute(Float32Array.from({length:2*p.count},(_,i)=>.025*i),2));
  const joints=new Uint16Array(4*p.count),w=new Uint8Array(joints.length);
  for(let i=0;i<p.count;i++) {
    joints[i*4]=[8,3,4,7,12,5][i]??1;
    w[i*4]=255;
  }
  g.setAttribute("skinIndex",new BufferAttribute(joints,4));
  g.setAttribute("skinWeight",new BufferAttribute(w,4,true));
  g.setAttribute("segmentOffset",p.clone());
  g.setAttribute("proximity",new BufferAttribute(new Uint8Array(p.count*3).fill(51),3,true));
  const {rep,rows}=refineSurface(g,()=>1);
  assert.deepEqual(rep,[0,1,2,2,1,5,6,7,8,9]);
  const left=p.count+1,right=p.count+3;
  assert.deepEqual(rows[left],[[1,.375],[2,.375],[0,.125],[5,.125]]);
  const surface=garmentSurface(g,()=>1),out=surface.geometry;
  assert.equal(surface.weld[left],surface.weld[right]);
  const uv=out.getAttribute("uv");
  assert.notEqual(uv.getX(left),uv.getX(right));
  for(const id of [left,right]) {
    const row=(name:string)=>Array.from(out.getAttribute(name).array.slice(id*4,id*4+4));
    assert.deepEqual(row("skinIndex"),[3,4,5,8]);
    assert.deepEqual(row("skinWeight"),[.375,.375,.125,.125]);
    assert.equal(out.getAttribute("proximity").getX(id),Math.fround(.2));
  }
  const at=(i:number)=>new Vector3().fromBufferAttribute(out.getAttribute("position"),i);
  assert.deepEqual(at(left),at(right));
  p.setZ(0,.048);
  surface.update();
  assert.deepEqual(at(left),at(right));
  assert.ok(Math.abs(at(left).z-(.375*.013+.125*(.048-.007)))<1e-8);
  // Three triangles share the edge. There is no unique pair of opposites.
  g.setIndex([0,1,2,3,4,5,1,2,6]);
  assert.deepEqual(refineSurface(g,()=>1).rows[left],[[1,.5],[2,.5]]);
});

it("finds the nearest lining across cell boundaries and clears the normal on a miss",()=>{
  const plane=(z:number)=>new BufferGeometry().setIndex([0,1,2,2,1,3,3,3,3])
    .setAttribute("position",new BufferAttribute(new Float32Array([
      -.09,.7,z, .09,.7,z, -.09,.95,z, .09,.95,z,
    ]),3));
  const query=envelope([plane(.083),plane(.041)]),n=new Vector3();
  for(const x of [-.082,-.041,.001,.041,.082]) for(const y of [.737,.82,.86]) {
    for(const z of [.004,.042,.059,.069,.118]) {
      const expected=z-Math.fround(z>.062 ? .083 : .041);
      assert.ok(Math.abs(query(new Vector3(x,y,z),n)-expected)<1e-9);
      assert.ok(n.z>.9999);
    }
    assert.equal(query(new Vector3(x,y,.132),n),Infinity);
    assert.equal(n.lengthSq(),0);
  }
});

it("bridges hollows between contact points and measures the same girth after cutting a UV seam",()=>{
  const radius=.123;
  const circle=Array.from({length:96},(_,i)=>({
    x:radius*Math.sin(i*Math.PI/48),z:radius*Math.cos(i*Math.PI/48)+.038,
  }));
  const band=tape([...circle,circle[4]!,{x:0,z:.026},{x:.09,z:.055}])!;
  assert.ok(Math.abs(band.girth-2*Math.PI*radius)<.00016);
  assert.ok(Math.abs(band.origin-.038)<1.e-6);
  for(let i=0;i<=96;i++) {
    assert.ok(Math.abs(band.radii[i]!-radius)<1.e-6);
    assert.ok(Math.abs(band.length[i]!-i*band.girth/96)<1.e-6);
  }
  assert.equal(tape([{x:0,z:0},{x:0,z:0},{x:.02,z:.01}]),undefined);
  assert.equal(tape(circle,1),undefined);
});

it("sizes a tapered panel from plane intersections even when no vertex lands on the tape",()=>{
  const points:Vector3[]=[],indices:number[]=[];
  for(const [x,z] of [[1,1],[-1,1],[-1,-1],[1,-1]] as const) {
    points.push(new Vector3(.08*x,.95,.06*z),new Vector3(.14*x,1.35,.10*z));
  }
  for(let i=0;i<8;i+=2) {
    const j=(i+2)%8;
    indices.push(i,j,j+1,i,j+1,i+1);
  }
  const rings=sections(points,indices,1.01,1.31,.033);
  assert.ok(rings.length>8);
  const probe=bandAt(rings);
  const p=new Vector3(0,1.15,.06);
  const ring=probe(p)!;
  assert.ok(Math.abs(ring.girth-.76)<.0001);
  assert.ok(Math.abs(ring.offset-.02)<.0001);
  assert.ok(Math.abs(ring.length)<.0001);
  assert.throws(()=>sections(points,indices,1,.95,.01),RangeError);
  assert.throws(()=>sections(points,indices,1,1.3,0),RangeError);
  assert.throws(()=>sections(points,indices,1,1.3,NaN),RangeError);
});

const file=(name:string)=>readFileSync(new URL(`../../apps/web/public/npc/${name}`,import.meta.url));
const binary=(name:string)=>Uint8Array.from(gunzipSync(file(name))).buffer;
async function wearer() {
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  const pose=makePose(scene);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(binary("training.bin")),parseHead(binary("head.bin")));
  const piece=(name:string)=>scene.getObjectByName(name)! as SkinnedMesh;
  return {scene,pose,look,piece};
}

it("keeps the collar stand sewn to the entire neck opening when sizing, bending, and reaching",async()=>{
  const {pose,look,piece,scene}=await wearer();
  const jacket=piece("Jacket"),collar=piece("Collar");
  const rim=neckline(jacket.geometry);
  assert.ok(rim.length>=32 && rim.length%2===0);
  const p=jacket.geometry.getAttribute("position"),d=jacket.geometry.getAttribute("draped");
  const flat=new BufferAttribute(new Float32Array(p.count*3),3);
  const v=new Vector3(),q=new Vector3(),n=new Vector3(0,0,1);
  for(const sex of [0,1]) {
    const base={...profile(0,0),top:3,bottom:3,sex,build:2,frame:2,definition:2,fabric:4};
    look.apply(base);
    assert.ok(collar.visible);
    for(let i=0;i<p.count;i++) {
      v.fromBufferAttribute(p,i).add(q.fromBufferAttribute(d,i));
      flat.setXYZ(i,v.x,v.y,v.z);
    }
    const at=panelContact(jacket.geometry,flat,1.14,1.42,.18);
    const depths=[1.264,1.28,1.296].map(y=>at(new Vector3(0,y,.18),n)!.point.z);
    assert.ok(depths[1]!-(depths[0]!+depths[2]!)/2<.0045,"Unexpected crease across the placket");
    for(const move of ["raise","squat"]) {
      pose(move,sample(move,.5),.86);
      look.move(.5,move);
      scene.updateMatrixWorld(true);
      const positions=collar.geometry.getAttribute("position"),w=collar.geometry.getAttribute("skinWeight");
      const sewn:Vector3[]=[];
      for(let i=0;i<positions.count;i++) {
        assert.ok(Math.abs(w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i)-1)<1.e-6);
        sewn.push(collar.getVertexPosition(i,new Vector3()));
      }
      for(const i of rim) {
        jacket.applyBoneTransform(i,q.fromBufferAttribute(flat,i));
        assert.ok(sewn.some(p=>p.distanceToSquared(q)<1.e-11),"Neckband left an open seam");
      }
    }
  }
});

it("fits a full training singlet over the waistband and keeps its seams attached on reselection",async()=>{
  const {look,piece}=await wearer();
  const base={...profile(0,0),top:2,bottom:2,sex:1,frame:2,build:2,definition:2};
  look.apply({...base,sex:0});
  look.apply(base);
  const shirt=piece("Training singlet");
  const snapshot=()=>shirt.geometry.getAttribute("position").array.slice();
  const original=snapshot();
  for(const volume of [0,3]) {
    look.apply({...base,volume,waist:volume,hips:volume,adiposity:volume});
    assert.ok(shirt.visible && !piece("Training top").visible);
    const shorts=piece("Compression shorts").geometry;
    const inner=bandAt(sections(shorts.getAttribute("position"),shorts.index!.array,.951,1.012,.009));
    const p=shirt.geometry.getAttribute("position"),cut=shirt.geometry.getAttribute("pattern");
    const uv=shirt.geometry.getAttribute("knitCut");
    let below=0,maxGap=-Infinity;
    const v=new Vector3();
    for(let i=0;i<p.count;i++) if(cut.getW(i)>=0) {
      assert.ok(Number.isFinite(uv.getX(i)+uv.getY(i)));
      if(cut.getW(i)===0 && cut.getY(i)<1.04) {
        v.fromBufferAttribute(p,i);
        const sample=inner(v)!;
        maxGap=Math.max(maxGap,sample.offset);
        below+=Number(v.y<1.01);
      }
    }
    assert.ok(below>40);
    assert.ok(maxGap<.0015,`Waistband extends ${Math.round(maxGap*1000)} mm beyond the singlet`);
  }
  look.apply({...base,sex:0});
  assert.ok(!shirt.visible && piece("Training top").visible);
  look.apply(base);
  assert.deepEqual(snapshot(),original);
});

it("grades each short sleeve perpendicular to the arm after shoulder and build changes",async()=>{
  const {look,piece,pose,scene}=await wearer();
  const suit=piece("Humanfemale_casualsuit01");
  const g=suit.geometry,p=g.getAttribute("position"),uv=g.getAttribute("uv");
  const bind=(name:string)=>new Vector3().setFromMatrixPosition(suit.skeleton.boneInverses[
    suit.skeleton.bones.findIndex(b=>b.name===name)]!.clone().invert());
  for(const sex of [0,1]) for(const build of [0,1,2]) {
    look.apply({...profile(0,0),top:0,bottom:0,sex,build,frame:build,style:0,definition:2,
      ...(build===2 ? {volume:3,adiposity:4,chest:3,waist:3,hips:3} : {})});
    const trim=g.getAttribute("binding");
    assert.equal(trim.count,p.count);
    pose("raise",sample("raise",.5),.86);
    look.move(.5,"raise");
    scene.updateMatrixWorld(true);
    const sewn=new Map<string,Vector3>();
    let shared=0;
    for(let i=0;i<p.count;i++) {
      if(p.getY(i)<1.15 || Math.abs(p.getX(i))<.127) continue;
      const key=[p.getX(i),p.getY(i),p.getZ(i)].map(x=>Math.round(x*1.e5)).join("/");
      const v=suit.getVertexPosition(i,new Vector3());
      if(sewn.has(key)) {
        shared++;
        assert.ok(v.distanceTo(sewn.get(key)!)<.0001,"Armhole came apart during an overhead reach");
      } else sewn.set(key,v);
    }
    assert.ok(shared>110);
    for(const side of ["Left","Right"]) {
      const centre=bind(side+"Arm");
      const axis=bind(side+"ForeArm").sub(centre).normalize();
      let n=0,low=Infinity,high=-Infinity;
      const v=new Vector3();
      for(let i=0;i<p.count;i++) {
        if(trim.getX(i)!==0 || p.getY(i)<1.149 || uv.getY(i)<.461 || p.getX(i)*Math.sign(centre.x)<.152) continue;
        const h=v.fromBufferAttribute(p,i).sub(centre).dot(axis);
        n++;
        low=Math.min(low,h);
        high=Math.max(high,h);
      }
      assert.ok(n>=26 && low>.116 && high<.176,`${side} cuff from ${low} to ${high} over ${n} points`);
      assert.ok(high-low<.009,`${side} cuff varies by ${1000*(high-low)} mm`);
    }
  }
});

it("returns the folded elastic to the lining and grades tension with support",async()=>{
  const {look,piece}=await wearer();
  const v=new Vector3(),q=new Vector3();
  const base={...profile(0,0),top:2,bottom:2,frame:2,build:2,definition:2,
    volume:3,hips:3,waist:3,chest:3,thighs:3,adiposity:4,support:1};
  function check(name:string) {
    const mesh=piece(name),g=mesh.geometry;
    assert.ok(mesh.visible);
    const cut=g.getAttribute("pattern"),p=g.getAttribute("position"),w=g.getAttribute("skinWeight");
    const chart=g.getAttribute("knitCut");
    let start=0,edge=0,load=0;
    while(start<p.count && cut.getW(start)>=0) {
      if(cut.getW(start)===0) edge++;
      load+=chart.getW(start);
      start++;
    }
    assert.ok(edge>80);
    assert.equal(p.count-start,edge*6);
    for(let i=start;i<p.count;i+=6) {
      for(let k=i;k<i+6;k++) {
        assert.ok(Number.isFinite(chart.getX(k)+chart.getY(k)+chart.getZ(k)+chart.getW(k)));
        assert.ok(Math.abs(w.getX(k)+w.getY(k)+w.getZ(k)+w.getW(k)-1)<1.e-6);
        assert.equal(cut.getX(i),cut.getX(k));
        assert.equal(cut.getY(i),cut.getY(k));
        assert.equal(cut.getZ(i),cut.getZ(k));
      }
      const thickness=v.fromBufferAttribute(p,i+2).distanceTo(q.fromBufferAttribute(p,i+5));
      assert.ok(thickness>.0027 && thickness<(name==="Training singlet" ? .0067 : .0057));
    }
    return load/start;
  }
  look.apply({...base,sex:0});
  const light=check("Training top"),leg=check("Compression shorts");
  look.apply({...base,sex:0,support:3});
  assert.ok(check("Training top")>light*1.3);
  assert.equal(check("Compression shorts"),leg);
  look.apply({...base,sex:1});
  assert.ok(check("Training singlet")>0);
  check("Compression shorts");
});

it("tracks the abdomen with the front, side, and back of the running waistband in a squat",async()=>{
  const {look,piece,pose,scene}=await wearer();
  const body=piece("Skin surface"),shorts=piece("Shorts");
  const surface=new BufferGeometry().setIndex(body.geometry.index);
  const fitted=new BufferAttribute(new Float32Array(body.geometry.getAttribute("position").count*3),3);
  surface.setAttribute("position",fitted);
  const v=new Vector3(),q=new Vector3();
  for(const sex of [0,1]) {
    look.apply({...profile(0,0),sex,top:sex ? 0 : 2,bottom:1,stature:1,frame:1,build:1,
      ratio:1,sleeves:0,definition:sex ? 2 : 1,fabric:sex ? 4 : 7});
    const motion="squat",path=pathFor(scene,pose,motion,0,0,look,0);
    const g=shorts.geometry,p=g.getAttribute("position"),uv=g.getAttribute("uv");
    const drape=g.getAttribute("draped"),delta=g.getAttribute("clothDelta");
    for(const phase of [0,.5]) {
      pose(motion,sample(motion,phase),.86,0,footingFor(look,path));
      settlePose(scene,look,posesFor(path),phase);
      scene.updateMatrixWorld(true);
      look.move(phase,motion,-1,path,3.2);
      scene.updateMatrixWorld(true);
      for(let i=0;i<fitted.count;i++) {
        body.getVertexPosition(i,v).applyMatrix4(body.matrixWorld);
        fitted.setXYZ(i,v.x,v.y,v.z);
      }
      const gap=envelope([surface],.57,1.224),rows:number[][]=[[],[],[]];
      for(let i=0;i<p.count;i++) {
        const h=p.getY(i);
        if(h<=.943 || h>=1.12 || Math.abs(p.getX(i))>.32 || uv.getY(i)<.431) continue;
        const ease=(1-.93*MathUtils.smoothstep(h,.947,1.012))*(1-MathUtils.smoothstep(h,.991,1.016));
        v.fromBufferAttribute(p,i).addScaledVector(q.fromBufferAttribute(drape,i),ease);
        shorts.applyBoneTransform(i,v).addScaledVector(q.fromBufferAttribute(delta,i),ease);
        v.applyMatrix4(shorts.matrixWorld);
        rows[p.getZ(i)>.058 ? 0 : p.getZ(i)<-.03 ? 2 : 1]!.push(gap(v,q));
      }
      for(const row of rows) {
        row.sort((a,b)=>a-b);
        assert.ok(row.length>18);
        assert.ok(row[0]!>-.004 && row[Math.floor(.9*row.length)]!<.020,
          `Waistband gap out of range for sex ${sex}, phase ${phase}, from ${row[0]} to ${row.at(-1)}`);
      }
    }
  }
});

it("covers the inside of the tee cuffs and carries the underarm normals through a reach",async()=>{
  const {look,piece,pose,scene}=await wearer();
  const tee=piece("Humanfemale_casualsuit01"),g=tee.geometry;
  const base={...profile(0,0),sex:0,top:0,sleeves:0,bottom:2,arms:3,
    frame:2,build:2,volume:3,chest:3,waist:3,hips:3,thighs:3,adiposity:4};
  const p=g.getAttribute("position"),uv=g.getAttribute("uv");
  const a=new Vector3(),b=new Vector3();
  for(const sex of [0,1]) {
    look.apply({...base,sex});
    const inner=piece("Sleeve facings");
    assert.ok(inner.visible);
    const frame=g.getAttribute("sleeveFrame"),cut=g.getAttribute("binding");
    const rim=inner.geometry.getAttribute("position");
    assert.ok(rim.count>8*40 && rim.count%8===0);
    const key=(v:Vector3)=>v.toArray().map(x=>Math.round(x*1.e6)).join("/");
    const cuff=new Map<string,number>();
    for(let i=0;i<p.count;i++) if(cut.getX(i)===0 && uv.getY(i)>.461 && p.getY(i)>1.14)
      cuff.set(key(a.fromBufferAttribute(p,i)),i);
    const anchor=Array.from({length:rim.count/8},(_,i)=>cuff.get(key(a.fromBufferAttribute(rim,8*i))));
    const phase=(at:number)=>{
      pose("raise",sample("raise",at),.86);
      scene.updateMatrixWorld(true);
      look.move(at,"raise");
      for(let i=0;i<anchor.length;i++) {
        const id=anchor[i];
        assert.notEqual(id,undefined);
        tee.getVertexPosition(id!,a);
        inner.getVertexPosition(8*i,b);
        assert.ok(a.distanceTo(b)<1.e-5);
        inner.getVertexPosition(8*i+7,b);
        assert.ok(a.distanceTo(b)>.006 && a.distanceTo(b)<.03);
      }
      const normals:Vector3[]=[];
      for(let i=0;i<frame.count;i++) if(frame.getW(i)>.98) {
        const n=new Vector3().fromBufferAttribute(frame,i);
        assert.ok(Math.abs(n.length()-1)<1.e-5);
        normals.push(n);
      }
      assert.ok(normals.length>60);
      return normals;
    };
    const rest=phase(0),part=phase(.225),above=phase(.5);
    assert.ok(above.some((n,i)=>n.distanceTo(rest[i]!)>.51));
    assert.ok(part.some((n,i)=>n.distanceTo(above[i]!)>.23));
    assert.deepEqual(phase(0),rest);
    look.apply({...base,sex,sleeves:3});
    assert.ok(!inner.visible);
    look.apply({...base,sex,top:2});
    assert.ok(!inner.visible && frame.array.every(x=>!x));
  }
});

it("seats the tee around the compression waistband at the fullest waist and hip sizes",async()=>{
  const {look,piece}=await wearer();
  const tee=piece("Humanfemale_casualsuit01"),g=tee.geometry;
  const p=g.getAttribute("position"),uv=g.getAttribute("uv");
  const a=new Vector3(),b=new Vector3();
  for(const sex of [0,1]) {
    look.apply({...profile(0,0),sex,top:0,sleeves:0,bottom:2,arms:3,frame:2,build:2,
      volume:3,chest:3,waist:3,hips:3,thighs:3,adiposity:4});
    const gap=envelope([piece("Skin surface").geometry,piece("Compression shorts").geometry],.9,1.215);
    let covered=0,hem=0;
    for(let i=0;i<p.count;i++) {
      if(uv.getY(i)>=.431 || p.getY(i)<.936 || p.getY(i)>1.12) continue;
      const d=gap(a.fromBufferAttribute(p,i),b);
      assert.ok(d>.001 && d<.024,`Tee clearance ${1000*d} mm at vertex ${i}`);
      covered++;
      if(p.getY(i)<.993) hem++;
    }
    assert.ok(covered>300 && hem>70);
  }
});

it("pins each rigid button to the moving placket and changes the closure count with the cut",async()=>{
  const {pose,look,piece,scene}=await wearer();
  const jacket=piece("Jacket"),g=jacket.geometry;
  const p=g.getAttribute("position"),d=g.getAttribute("draped"),delta=g.getAttribute("clothDelta");
  const v=new Vector3(),q=new Vector3(),target=new Vector3(),forward=new Vector3(0,0,1);
  const base={...profile(0,0),bottom:3,build:1,frame:1,definition:1};
  for(const [top,sex] of [[3,0],[5,1],[3,1]] as const) {
    look.apply({...base,sex,top,chest:sex ? 2 : 3,waist:sex ? 3 : 0});
    const buttons=piece("Shirt buttons"),h=buttons.geometry;
    const count=top===3 ? 6 : 3;
    const pin=h.getAttribute("clothPin"),travel=h.getAttribute("pinTravel");
    const per=pin.count/6;
    assert.equal(h.drawRange.count,h.index!.count*count/6);
    assert.ok(buttons.visible);
    const find=panelContact(g,p,.911,1.483,.064);
    for(const motion of ["raise","squat"]) {
      pose(motion,sample(motion,.5),.86);
      scene.updateMatrixWorld(true);
      look.move(.5,motion);
      scene.updateMatrixWorld(true);
      for(let j=0;j<count;j++) {
        const index=j*per+per-2;
        const at=find(v.fromBufferAttribute(pin,index),forward)!;
        assert.ok(at);
        target.setScalar(0);
        for(const [i,w] of [[at.i,at.weights.x],[at.j,at.weights.y],[at.k,at.weights.z]] as const) {
          v.fromBufferAttribute(p,i).add(q.fromBufferAttribute(d,i));
          jacket.applyBoneTransform(i,v);
          target.addScaledVector(v.add(q.fromBufferAttribute(delta,i)),w);
        }
        buttons.getVertexPosition(index,v).add(q.fromBufferAttribute(travel,index));
        const gap=v.distanceTo(target);
        assert.ok(gap>.0004 && gap<.005,"Button face clearance "+[sex,top,motion,j,gap]);
        for(let i=index-per+2;i<index;i++) {
          assert.equal(travel.getX(i),travel.getX(index));
          assert.equal(travel.getY(i),travel.getY(index));
          assert.equal(travel.getZ(i),travel.getZ(index));
        }
      }
    }
  }
  for(const top of [1,4,2]) {
    look.apply({...base,top});
    assert.equal(piece("Shirt buttons").visible,false);
  }
});

it("sews each tailored sleeve to the moving cap through elbow, shoulder, and hip flexion",async()=>{
  const {look,piece,scene,pose}=await wearer();
  const jacket=piece("Jacket"),g=jacket.geometry;
  const p=g.getAttribute("position"),d=g.getAttribute("draped"),land=g.getAttribute("clothDelta");
  const a=new Vector3(),b=new Vector3(),v=new Vector3();
  const key=(q:Vector3)=>q.toArray().map(x=>Math.round(x*1.e6)).join("/");
  for(const sex of [1,0]) {
    const base={...profile(0,0),sex,build:sex ? 1 : 2,frame:sex ? 1 : 2,top:3,sleeves:3,bottom:3};
    look.apply(base);
    const sleeve=piece("Sleeves"),tube=sleeve.geometry;
    assert.ok(sleeve.visible);
    const axis=tube.getAttribute("sleeveAxis"),stamp=tube.getAttribute("seamPoint"),delta=tube.getAttribute("seamTravel");
    const cap=new Map<string,number>();
    for(let j=0;j<p.count;j++) cap.set(key(a.fromBufferAttribute(p,j)),j);
    const joins:number[][]=[];
    for(let i=0;i<axis.count;i++) if(!axis.getZ(i)) {
      const j=cap.get(key(a.fromBufferAttribute(stamp,i)));
      assert.notEqual(j,undefined);
      joins.push([i,j!]);
    }
    assert.ok(joins.length>=72);
    for(const motion of ["hero","curl","raise","squat","curl"]) {
      pose(motion,sample(motion,.5),.86);
      scene.updateMatrixWorld(true);
      look.move(.5,motion);
      scene.updateMatrixWorld(true);
      assert.ok(delta.array.every(x=>Math.abs(x)<.085));
      for(const [i,j] of joins) {
        a.fromBufferAttribute(p,j!).add(v.fromBufferAttribute(d,j!));
        jacket.applyBoneTransform(j!,a);
        a.add(v.fromBufferAttribute(land,j!));
        sleeve.getVertexPosition(i!,b).add(v.fromBufferAttribute(delta,i!));
        assert.ok(a.distanceTo(b)<.000002,"Loose sleeve head during "+motion);
      }
      let relief=0;
      for(let i=0;i<axis.count;i++) if(axis.getZ(i)===1)
        relief=Math.max(relief,v.fromBufferAttribute(delta,i).length());
      if(motion==="curl") assert.ok(relief>.01);
      if(motion==="raise") assert.ok(relief<.005);
    }
    look.apply({...base,sleeves:0});
    assert.equal(sleeve.visible,false);
  }
});


it("turns the exposed belt into the fitted waist on leggings and shorts and releases it under a tee",async()=>{
  const {look,piece,pose,scene}=await wearer();
  const suit=piece("Humanfemale_casualsuit01"),skin=piece("Skin surface"),g=suit.geometry;
  const field=bindContours(scene),inverse=new Matrix4();
  const xyz=new BufferAttribute(new Float32Array(skin.geometry.getAttribute("position").count*3),3);
  const surface=new BufferGeometry().setIndex(skin.geometry.index).setAttribute("position",xyz);
  const v=new Vector3(),q=new Vector3();
  const base={...profile(0,0),stature:1,sex:0,build:1,frame:1,ratio:1,sleeves:0,top:0,bottom:0};
  look.apply(base);
  const original=g.getAttribute("skinWeight").array.slice();
  for(const [sex,bottom] of [[0,0],[0,1],[1,0],[1,1]] as const) {
    const full=bottom===sex ? {volume:3,build:2,hips:3,thighs:3,waist:3,adiposity:4} : {};
    look.apply({...base,sex,top:2,bottom,...full});
    field.hinge.fit(look.body);
    const facing=piece("Waistband facing");
    assert.ok(facing.visible);
    // The rigid skeleton alone folds the thigh into the abdomen at
    // maximum flexion. Match both corrective fields in contourShader.
    const palette=waistPalette(suit.skeleton,{roll:field.roll.value,hinge:field.hinge,world:skin.matrixWorld});
    const body=palette.select(skin.geometry,.52),cloth=palette.select(g),tape=palette.select(facing.geometry);
    const edge=g.getAttribute("binding"),p=g.getAttribute("position"),uv=g.getAttribute("uv");
    const ids=[];
    for(let i=0;i<p.count;i++) {
      if(uv.getY(i)>.431 && edge.getX(i)===0 && p.getY(i)>.922 && p.getY(i)<1.1) ids.push(i);
    }
    assert.ok(ids.length>40 && ids.every(i=>p.getY(i)>1.017 && p.getY(i)<1.056));
    const rim=facing.geometry.getAttribute("position");
    assert.ok(rim.count>=40*8);
    for(const motion of ["squat","raise"]) {
      pose(motion,sample(motion,.5),.86);
      scene.updateMatrixWorld(true);
      field.update();
      palette.update(inverse.copy(skin.matrixWorld).invert());
      for(let i=0;i<xyz.count;i++) {
        skin.getVertexPosition(i,v);
        xyz.setXYZ(i,v.x,v.y,v.z);
      }
      for(const {id} of body.points) {
        const point=body.articulated(id);
        xyz.setXYZ(id,point.x,point.y,point.z);
      }
      const gap=envelope([surface],.5,1.21);
      let lo=Infinity,hi=-Infinity;
      const opening=ids.map(i=>{
        v.copy(cloth.articulated(i));
        const d=gap(v,q);
        lo=Math.min(lo,d);
        hi=Math.max(hi,d);
        return v.clone();
      });
      assert.ok(lo>.0003 && hi<.006,"Belt offsets "+[sex,bottom,motion,lo,hi]);
      // A registered rim alone can conceal a lower course folded into
      // the abdomen. Check the entire strip across the front.
      for(let i=0;i<p.count;i++) {
        if(uv.getY(i)<=.431 || p.getZ(i)<.072 || p.getY(i)<.98 || p.getY(i)>1.089) continue;
        const d=gap(v.copy(cloth.articulated(i)),q);
        assert.ok(d>-.001 && d<.011,"Elastic clearance "+[sex,bottom,motion,i,d]);
      }
      for(let i=0;i<rim.count;i+=8) {
        q.copy(tape.articulated(i));
        assert.ok(opening.some(w=>w.distanceToSquared(q)<1.e-11));
      }
    }
  }
  look.apply(base);
  assert.ok(!piece("Waistband facing").visible);
  assert.deepEqual(g.getAttribute("skinWeight").array,original);
});

it("keeps the back of the singlet fair where a shaped waistband ends in a partial arc",async()=>{
  const {look,piece,pose,scene}=await wearer();
  const broad={...profile(0,0),sex:1,frame:1,stature:1,ratio:1,top:2,bottom:2,definition:2,
    volume:0,thighs:3,chest:3,adiposity:4,softness:3,waist:3,hips:3,arms:2,support:0};
  const q=new Vector3(),v=new Vector3(),mean=new Vector3();
  for(const build of [1,2]) {
    look.apply({...broad,build});
    const top=piece("Training singlet"),g=top.geometry,ix=g.index!.array;
    const cut=g.getAttribute("pattern");
    const around=Array.from({length:cut.count},()=>new Set<number>());
    for(let k=0;k<ix.length;k++) {
      const a=ix[k]!,b=ix[k%3===2 ? k-2 : k+1]!;
      around[a]!.add(b);
      around[b]!.add(a);
    }
    pose("curl",sample("curl",.5),.86);
    scene.updateMatrixWorld(true);
    let measured=0,worst=0;
    for(let i=0;i<cut.count;i++) {
      if(cut.getW(i)<.025 || cut.getY(i)>1.139 || cut.getZ(i)>-.021) continue;
      top.getVertexPosition(i,v);
      mean.setScalar(0);
      let mass=0;
      for(const j of around[i]!) {
        top.getVertexPosition(j,q);
        const w=1/Math.max(.003,q.distanceTo(v));
        mean.addScaledVector(q,w);
        mass+=w;
      }
      worst=Math.max(worst,mean.z/mass-v.z);
      measured++;
    }
    assert.ok(measured>45 && worst<.0035,"Back of singlet "+[build,measured,worst]);
  }
});

it("gathers an above-elbow cuff without reversing its courses through a curl",async()=>{
  const {look,piece,pose,scene}=await wearer();
  const point=new Vector3(),q=new Vector3(),root=new Vector3(),up=new Vector3();
  for(const sex of [0,1]) {
    look.apply({...profile(0,0),sex,top:1,bottom:2,sleeves:1,stature:1,ratio:1,frame:1,arms:2,
      volume:3,build:2,definition:2,chest:3,waist:3,adiposity:4,hips:3});
    const sleeve=piece("Sleeves"),g=sleeve.geometry;
    const axis=g.getAttribute("sleeveAxis"),uv=g.getAttribute("uv");
    const pos=g.getAttribute("position"),delta=g.getAttribute("seamTravel");
    let folded:number[]|undefined;
    for(const motion of ["curl","raise","curl"]) {
      pose(motion,sample(motion,.5),.86);
      scene.updateMatrixWorld(true);
      look.move(.5,motion);
      scene.updateMatrixWorld(true);
      const row:number[]=[];
      for(const side of ["Left","Right"]) {
        scene.getObjectByName(side+"ForeArm")!.getWorldPosition(root);
        scene.getObjectByName(side+"Arm")!.getWorldPosition(up).sub(root).normalize();
        const previous=new Map<number,number>();
        let pairs=0;
        for(let i=0;i<pos.count;i++) {
          if((pos.getX(i)>0)!==(side==="Left") || axis.getW(i)<1 || axis.getY(i)<.88 || uv.getX(i)<-.097) continue;
          sleeve.getVertexPosition(i,point).add(q.fromBufferAttribute(delta,i)).applyMatrix4(sleeve.matrixWorld);
          const distance=point.sub(root).dot(up),slot=uv.getY(i),last=previous.get(slot);
          if(last!==undefined) {
            assert.ok(distance<last-.00024,`${side} ${motion} reversed a sleeve course by ${distance-last} m`);
            pairs++;
          }
          row.push(distance);
          previous.set(slot,distance);
        }
        assert.ok(pairs>=32);
      }
      if(motion==="curl") {
        if(folded) assert.deepEqual(row,folded);
        folded=row;
      }
    }
  }
});

it("keeps the zipped rib above the shorts and both inner hems on their own leg",async()=>{
  const {scene,look,piece,pose}=await wearer();
  const p={...profile(0,0),sex:0,top:1,bottom:1,build:2,frame:1,stature:1,arms:2,volume:3,
    definition:2,softness:3,chest:3,ratio:1,hips:3,thighs:3,waist:3,adiposity:4};
  const field=bindContours(scene);
  const suit=piece("Humanfemale_casualsuit01"),jacket=piece("Jacket"),shorts=piece("Shorts");
  look.apply(p);
  field.tissue.apply(p);
  field.breath.fit(p,look.body.geometry);
  field.hinge.fit(look.body,field.tissue.surface,field.breath,suit);
  const facing=piece("Jacket facing");
  assert.ok(facing.visible);
  const {bones,boneInverses}=suit.skeleton;
  const pelvis=bones.findIndex(b=>b.name==="Hips");
  const palette=waistPalette(suit.skeleton,{roll:field.roll.value,hinge:field.hinge,world:suit.matrixWorld});
  const read=(mesh:SkinnedMesh)=>{
    const g=mesh.geometry,map=palette.select(g,.594);
    return (id:number)=>map.clothed(id,g.getAttribute("draped"),g.getAttribute("clothDelta"));
  };
  const upper=read(jacket),lower=read(shorts),turn=read(facing);
  const g=jacket.geometry,uv=g.getAttribute("uv"),cut=g.getAttribute("binding"),pos=g.getAttribute("position");
  const hem:number[]=[],strip:number[]=[];
  for(let i=0;i<pos.count;i++) {
    if(uv.getY(i)>.431 || pos.getY(i)>1.145) continue;
    if(cut.getX(i)===0) hem.push(i);
    if(cut.getX(i)>.021 && cut.getX(i)<.033 && Math.abs(pos.getX(i))<.032 && pos.getZ(i)>.091) strip.push(i);
  }
  assert.ok(hem.length>=64 && strip.length>=2);
  const legs=shorts.geometry,pants=legs.getAttribute("position"),ix=legs.index!.array;
  const inverse=new Matrix4(),a=new Vector3(),b=new Vector3();
  for(const motion of ["raise","squat"]) {
    pose(motion,sample(motion,.5),.86);
    scene.updateMatrixWorld(true);
    look.move(.5,motion);
    scene.updateMatrixWorld(true);
    field.tissue.move(undefined,.5,-1);
    field.update();
    inverse.multiplyMatrices(bones[pelvis]!.matrixWorld,boneInverses[pelvis]!).invert();
    palette.update(inverse);
    const bound=hem.map(i=>upper(i).clone());
    for(let i=0;i<facing.geometry.getAttribute("position").count;i+=8) {
      const vertex=turn(i);
      assert.ok(bound.some(v=>v.distanceToSquared(vertex)<1.e-10));
    }
    // Compare the tape with the lower edge along the moving chest
    // axis. A signed gap to the nearest open waistband is ambiguous.
    const up=scene.getObjectByName("Spine2")!.getWorldPosition(a).applyMatrix4(inverse);
    up.sub(bones[pelvis]!.getWorldPosition(b).applyMatrix4(inverse)).normalize();
    const front=bound.filter(v=>v.z>.12 && Math.abs(v.x)<.03);
    assert.ok(front.length>0);
    const start=Math.max(...front.map(v=>v.dot(up)));
    const rise=Math.min(...strip.map(i=>upper(i).dot(up)))-start;
    assert.ok(rise>.003 && rise<.045,"Flattened zipper rib "+[motion,rise]);
    let n=0,room=Infinity;
    for(let k=0;k<ix.length;k++) {
      const i=ix[k]!,j=ix[k%3===2 ? k-2 : k+1]!;
      if(Math.abs(pants.getX(i))>.118 || pants.getY(i)>.694 || pants.getY(j)<=.694) continue;
      const t=(.694-pants.getY(i))/(pants.getY(j)-pants.getY(i));
      const side=Math.sign(MathUtils.lerp(pants.getX(i),pants.getX(j),t));
      a.copy(lower(i)).lerp(lower(j),t);
      room=Math.min(room,a.x*side);
      n++;
    }
    assert.ok(n>=38 && room>.0006,"Crossed inner hem "+[motion,n,room]);
  }
  const rest=g.getAttribute("position").array.slice();
  look.apply({...p,top:0});
  assert.ok(!facing.visible && !jacket.visible);
  assert.equal(g.getAttribute("position"),suit.geometry.getAttribute("position"));
  look.apply(p);
  assert.ok(facing.visible && jacket.visible);
  assert.deepEqual(g.getAttribute("position").array,rest);
});

it("keeps the compression tape in order from the knee to the hip under deep flexion",async()=>{
  const {scene,look,piece,pose}=await wearer();
  const p={...profile(0,0),sex:0,top:2,bottom:2,build:2,frame:1,stature:1,arms:2,volume:3,
    definition:2,softness:3,chest:3,ratio:1,hips:3,thighs:3,waist:3,adiposity:4};
  const field=bindContours(scene);
  look.apply(p);
  field.tissue.apply(p);
  field.breath.fit(p,look.body.geometry);
  field.hinge.fit(look.body,field.tissue.surface,field.breath);
  const shorts=piece("Compression shorts"),g=shorts.geometry;
  const palette=waistPalette(shorts.skeleton,{roll:field.roll.value,hinge:field.hinge,world:shorts.matrixWorld});
  const strip=palette.select(g,.58);
  const skin=piece("Skin surface").geometry;
  const inside=palette.select(skin,.66);
  pose("squat",sample("squat",.5),.86);
  scene.updateMatrixWorld(true);
  look.move(.5,"squat");
  scene.updateMatrixWorld(true);
  field.tissue.move(undefined,.5,-1);
  field.update();
  palette.update(new Matrix4().copy(shorts.matrixWorld).invert());
  const ix=g.index!.array,cut=g.getAttribute("pattern");
  for(const side of [-1,1]) {
    // Intersect the fabric in material space. A sharp jump between
    // the leg and pelvis weights reverses the projected seam here.
    const samples:{rise:number,height:number}[]=[];
    for(let k=0;k<ix.length;k++) {
      const i=ix[k]!,j=ix[k%3===2 ? k-2 : k+1]!;
      if(cut.getW(i)<0 || cut.getW(j)<0 || cut.getZ(i)<.079) continue;
      const a=cut.getX(i)*side,b=cut.getX(j)*side;
      if(a>.169 || b<=.169) continue;
      const t=(.169-a)/(b-a);
      const rise=MathUtils.lerp(cut.getY(i),cut.getY(j),t);
      if(rise<.651 || rise>.744) continue;
      const height=MathUtils.lerp(strip.articulated(i).y,strip.articulated(j).y,t);
      samples.push({rise,height});
    }
    samples.sort((a,b)=>a.rise-b.rise);
    assert.ok(samples.length>=9);
    for(let k=1;k<samples.length;k++) {
      const prev=samples[k-1]!,row=samples[k]!;
      assert.ok(row.height>=prev.height-.00014,"Reversed compression tape "+[side,row.rise,row.height-prev.height]);
    }
  }
  // Follow a fixed length of the folded elastic on either side of
  // each cut point. A lost thigh influence leaves a millimetre-scale
  // V in the waist during a squat even when the rest edge is smooth.
  const loop:{angle:number;p:Vector3}[]=[];
  for(let i=0;i<cut.count;i++) {
    if(cut.getW(i)!==0 || cut.getY(i)<.965) continue;
    loop.push({angle:Math.atan2(cut.getX(i),cut.getZ(i)-.025),p:strip.articulated(i).clone()});
  }
  loop.sort((a,b)=>a.angle-b.angle);
  assert.ok(loop.length>120);
  const along=(id:number,sign:number)=>{
    let left=.014;
    for(let k=0;k<loop.length;k++) {
      const a=loop[id]!.p;
      id=(id+sign+loop.length)%loop.length;
      const b=loop[id]!.p,span=a.distanceTo(b);
      if(span>left) return a.clone().lerp(b,left/span);
      left-=span;
    }
    throw Error("Short elastic loop");
  };
  for(let i=0;i<loop.length;i++) {
    const mid=along(i,1).lerp(along(i,-1),.5);
    assert.ok(loop[i]!.p.distanceTo(mid)<.003,"Angular waistband at "+loop[i]!.angle);
  }
  // The medial part of each leg has an inward facing normal. The
  // whole-hip tape must not pull this panel into the opposite thigh.
  const source=skin.getAttribute("position"),triangles=skin.index!.array;
  const bent=new BufferAttribute(new Float32Array(source.count*3),3);
  const faces:number[]=[];
  for(const {id} of inside.points) {
    const p=inside.articulated(id);
    bent.setXYZ(id,p.x,p.y,p.z);
  }
  for(let k=0;k<triangles.length;k+=3) {
    const i=triangles[k]!;
    if(source.getY(i)>.7 && source.getY(i)<.956 && Math.abs(source.getX(i))<.129)
      faces.push(i,triangles[k+1]!,triangles[k+2]!);
  }
  const patch=new BufferGeometry().setAttribute("position",bent).setIndex(faces);
  const gap=envelope([patch],.54,1.22),normal=new Vector3();
  const pos=g.getAttribute("position");
  let contacts=0;
  for(let i=0;i<pos.count;i++) if(pos.getY(i)>.763 && pos.getY(i)<.891 && Math.abs(pos.getX(i))<.033) {
    const room=gap(strip.articulated(i),normal);
    assert.ok(room>-.00015 && room<.018,"Intersecting inner seam "+[i,room]);
    contacts++;
  }
  assert.ok(contacts>110);
  const weights=g.getAttribute("skinWeight").array.slice();
  look.apply({...p,volume:0,adiposity:0,thighs:0,frame:0});
  look.apply(p);
  assert.deepEqual(g.getAttribute("skinWeight").array,weights);
});

it("covers the refined elbow in the forearm sleeve during a reach, squat, and curl",async()=>{
  const {look,scene,piece,pose}=await wearer();
  const arm=piece("Arm surface"),skin=arm.geometry;
  const points=new BufferAttribute(new Float32Array(3*skin.getAttribute("position").count),3);
  const posed=new BufferGeometry().setAttribute("position",points).setIndex(skin.index);
  const a=new Vector3(),b=new Vector3();
  for(const sex of [0,1]) {
    look.apply({...profile(0,0),sex,top:0,sleeves:2,bottom:2,arms:3,frame:2,build:2,
      ratio:1,definition:2,stature:1,volume:3,chest:3,waist:3,hips:3,thighs:3,adiposity:4});
    const mesh=piece("Sleeves"),tube=mesh.geometry;
    const axis=tube.getAttribute("sleeveAxis"),delta=tube.getAttribute("seamTravel");
    for(const motion of ["raise","squat","curl"]) {
      pose(motion,sample(motion,.5),.86);
      scene.updateMatrixWorld(true);
      look.move(.5,motion);
      scene.updateMatrixWorld(true);
      for(let i=0;i<points.count;i++) {
        arm.getVertexPosition(i,a).applyMatrix4(arm.matrixWorld);
        points.setXYZ(i,a.x,a.y,a.z);
      }
      const gap=envelope([posed],0,2.45);
      let room=Infinity,n=0;
      for(let i=0;i<axis.count;i++) {
        if(axis.getW(i)<.999) continue;
        mesh.getVertexPosition(i,a).add(b.fromBufferAttribute(delta,i)).applyMatrix4(mesh.matrixWorld);
        room=Math.min(room,gap(a,b));
        n++;
      }
      assert.ok(n>1300 && room>(motion==="raise" ? .002 : .00018) && room<.009,
        "Sleeve to elbow clearance "+[sex,motion,room]);
    }
  }
});

it("seats the strap on the moving shoulder and restores contact after a jaw or outfit edit",async()=>{
  const {look,piece,pose,scene}=await wearer();
  const base={...profile(0,0),sex:1,top:19,bottom:2,face:5,headMotion:0,style:0,ratio:1,
    build:2,definition:2,frame:1,adiposity:4,volume:3,deltoids:3,arms:3,pectorals:3,cheeks:3};
  const arm=piece("Arm surface");
  const ref=arm.geometry.getAttribute("headRest"),ix=arm.geometry.index!;
  const pt=new Vector3(),near=new Vector3(),axis=new Vector3();
  function play(key:string,phase:number) {
    pose(key,sample(key,phase));
    scene.updateMatrixWorld(true);
    look.move(phase,key);
    scene.updateMatrixWorld(true);
  }
  function check(name:string) {
    const garment=piece(name),g=garment.geometry;
    const cut=g.getAttribute("pattern"),seat=g.getAttribute("strapSeat");
    const p=g.getAttribute("position"),back=g.getAttribute("lining");
    const vertices:Vector3[]=[];
    for(let i=0;i<ref.count;i++) if(ref.getY(i)>1.361 && Math.abs(ref.getX(i))<.195)
      vertices[i]=arm.getVertexPosition(i,new Vector3());
    const faces=[];
    for(let i=0;i<ix.count;i+=3) {
      const a=vertices[ix.getX(i)],b=vertices[ix.getX(i+1)],c=vertices[ix.getX(i+2)];
      if(a && b && c) faces.push(new Triangle(a,b,c));
    }
    let count=0,retained=0,largest=0;
    for(let i=0;i<cut.count;i++) {
      if(cut.getW(i)>=0) continue;
      const end=i+5;
      if(cut.getY(i)>1.418) {
        assert.ok(seat.getZ(end)>.99 && Math.abs(seat.getX(end))<=.00301);
        for(let j=i;j<end;j++) {
          assert.equal(seat.getX(j),seat.getX(end));
          assert.equal(seat.getY(j),seat.getY(end));
          assert.equal(seat.getZ(j),seat.getZ(end));
        }
        // Independently query the posed triangles. Both layers receive
        // the short-range compression in the shader after this step.
        if(count++%4===0) {
          garment.getVertexPosition(end,pt);
          garment.applyBoneTransform(end,axis.fromBufferAttribute(p,end).add(near.fromBufferAttribute(back,end)));
          pt.addScaledVector(axis.sub(pt).normalize(),seat.getX(end));
          let gap=Infinity;
          for(const tri of faces) gap=Math.min(gap,tri.closestPointToPoint(pt,near).distanceToSquared(pt));
          if(gap<.00085**2) retained++;
          largest=Math.max(largest,Math.sqrt(gap));
        }
      }
      i=end;
    }
    assert.ok(count>210 && retained>=.96*Math.ceil(count/4) && largest<.002,
      `${name} kept ${retained}/${Math.ceil(count/4)} near the shoulder, largest gap ${largest}`);
    return seat.array.slice();
  }
  look.apply(base);
  play("raise",.5);
  const first=check("Tracker vest");
  play("squat",.5);
  assert.notDeepEqual(check("Tracker vest"),first);
  look.apply({...base,face:1,chin:1,jaw:2});
  play("raise",.5);
  assert.notDeepEqual(check("Tracker vest"),first);
  for(const sex of [0,1]) {
    look.apply({...base,top:2,sex});
    play("raise",.5);
    check(sex ? "Training singlet" : "Training top");
  }
  look.apply(base);
  play("raise",.5);
  assert.deepEqual(check("Tracker vest"),first);
});
