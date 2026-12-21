import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { gunzipSync } from "node:zlib";
import { Float32BufferAttribute, Group, Quaternion, Ray, SkinnedMesh, Triangle, Vector3, Vector4, BufferGeometry } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { parseTraining } from "../../apps/web/src/npc/fitness-body.ts";
import { decodeCaptures } from "../../apps/web/src/npc/fitness-capture.ts";
import { footingFor, pathFor, posesFor, settlePose } from "../../apps/web/src/npc/fitness-inertia.ts";
import { parseHead } from "../../apps/web/src/npc/fitness-head.ts";
import { patellaSpan } from "../../apps/web/src/npc/fitness-knee-light.ts";
import { thighShare } from "../../apps/web/src/npc/fitness-kinetic-adductors.ts";
import { legCoverage, legEvaluator } from "../../apps/web/src/npc/fitness-kinetic-leg.ts";
import { bindContours } from "../../apps/web/src/npc/fitness-layers.ts";
import { bindLook } from "../../apps/web/src/npc/fitness-look.ts";
import { ankleCuff } from "../../apps/web/src/npc/fitness-muscle-fit";
import { shoeRack } from "../../apps/web/src/npc/fitness-shoes";
import { footwear, mannequin, parseCollection } from "../../apps/web/src/npc/fitness-wardrobe";
import { cycleSeconds } from "../../apps/web/src/npc/fitness-motion.ts";
import { legActivation, legShape } from "../../apps/web/src/npc/fitness-muscle-leg.ts";
import { tissueSurface } from "../../apps/web/src/npc/fitness-tissue-field.ts";
import { makePose } from "../../apps/web/src/npc/pose.ts";
import { profile, sample } from "../../apps/web/src/npc/roster.ts";

const file=(name:string)=>readFileSync(new URL("../../apps/web/public/npc/"+name,import.meta.url));
const bytes=(name:string)=>Uint8Array.from(gunzipSync(file(name+".bin"))).buffer;
async function model() {
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  return (await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"")).scene;
}

it("distinguishes a supported heel raise from a squat, swing, and kneeling bend",async()=>{
  const scene=await model(),slot=new Group();
  slot.add(scene);
  const pose=makePose(scene),field=bindContours(scene);
  const at=(name:string,t:number)=>{
    pose(name,sample(name,t),.86);
    slot.updateMatrixWorld(true);
    field.update();
    return field.load.value.clone();
  };
  const rest=at("calf",0),raised=at("calf",.5),squat=at("squat",.5),kneel=at("hero",.5);
  assert.ok(raised.z>.8 && raised.w>.8 && rest.z<.08 && rest.w<.08);
  assert.ok(squat.z<.08 && squat.x>.85 && raised.x<.06);
  assert.ok(kneel.x<.45 && kneel.z<.45);
  slot.position.set(.2,.45,-.3);
  slot.rotation.y=1.55;
  slot.scale.setScalar(.91);
  const rotated=at("calf",.5);
  assert.ok(rotated.sub(raised).length()<1e-6);
  const compare=new Vector4();
  legActivation(compare,0,1.1,.68,.111,.01);
  legActivation(compare,1,1.1,.68,.304,.22);
  assert.ok(compare.x>3*compare.y && compare.z>3*compare.w);
});

// Intersect a horizontal fan of rays with both bind surfaces. Sample the
// shins, the transition around each kneecap and the lower thigh. The apron
// at the ankle and the common waistband use separate attachment rules.
function crossSection(geometry:BufferGeometry,h:number) {
  const p=geometry.getAttribute("position"),ix=geometry.index!;
  const faces:Triangle[]=[];
  for(let t=0;t<Math.min(ix.count,geometry.drawRange.count);t+=3) {
    const i=ix.getX(t),j=ix.getX(t+1),k=ix.getX(t+2);
    if(h<Math.min(p.getY(i),p.getY(j),p.getY(k)) || h>=Math.max(p.getY(i),p.getY(j),p.getY(k))) continue;
    const f=new Triangle();
    f.a.fromBufferAttribute(p,i);
    f.b.fromBufferAttribute(p,j);
    f.c.fromBufferAttribute(p,k);
    faces.push(f);
  }
  const hit=new Vector3();
  return (ray:Ray)=>{
    let best=Infinity;
    for(const {a,b,c} of faces) if(ray.intersectTriangle(a,b,c,false,hit))
      best=Math.min(best,ray.origin.distanceTo(hit));
    assert.ok(Number.isFinite(best));
    return best;
  };
}

it("fits both legging panels to the changing calf, knee, and thigh surfaces",async()=>{
  const scene=await model();
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(bytes("training")),parseHead(bytes("head")));
  const body=(scene.getObjectByName("Skin surface") as SkinnedMesh).geometry;
  const kit=(scene.getObjectByName("Humanfemale_casualsuit01") as SkinnedMesh).geometry;
  const base={...profile(0,0),sex:0,top:2,bottom:0,definition:2,frame:1,build:1,volume:0,
    quads:3,calves:3,adiposity:1,thighs:0,ease:0};
  for(const p of [base,{...base,sex:1,top:0},{...base,volume:3,adiposity:4,thighs:3,definition:1}]) {
    look.apply(p);
    const gap:number[]=[];
    const ray=new Ray();
    for(const h of [.173,.224,.271,.342,.383,.442,.478,.511,.544,.59,.644,.724]) {
      const leg=crossSection(body,h),cloth=crossSection(kit,h);
      for(const sign of [-1,1]) for(let i=0;i<32;i++) {
        const angle=i*Math.PI/16;
        ray.origin.set(sign*(.151-.1*(h-.513)),h,.048-.072*Math.abs(h-.513));
        ray.direction.set(Math.sin(angle),0,Math.cos(angle));
        gap.push(cloth(ray)-leg(ray));
      }
    }
    gap.sort((a,b)=>a-b);
    const median=gap[gap.length/2]!;
    assert.ok(median>.002 && median<.008);
    assert.ok(gap[Math.floor(.04*gap.length)]!>0 && gap[Math.floor(.99*gap.length)]!<.015);
  }
});

// The ankle edge and the rest of the leg sit on two source meshes.
// Inspect both at the contact height and at maximum plantar flexion.
it("keeps both ankle hems close to the foot ring through heel raises",async()=>{
  const scene=await model(),pose=makePose(scene);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(bytes("training")),parseHead(bytes("head")));
  const mesh=scene.getObjectByName("Humanfemale_casualsuit01") as SkinnedMesh;
  const p=mesh.geometry.getAttribute("position"),index=mesh.geometry.index!;
  const targets=[scene.getObjectByName("Human") as SkinnedMesh,look.body];
  const a=new Vector3(),b=new Vector3();
  for(const sex of [0,1]) {
    look.apply({...profile(0,0),sex,top:0,bottom:0,footwear:0,definition:2,frame:1,build:1,ratio:1});
    const welded=new Map<string,number>(),edges=new Map<number,number>();
    const canonical=Array.from({length:p.count},(_,i)=>{
      const key=a.fromBufferAttribute(p,i).toArray().map(x=>Math.round(x*1e5)).join(",");
      if(!welded.has(key)) welded.set(key,i);
      return welded.get(key)!;
    });
    for(let k=0;k<index.count;k+=3) for(let j=0;j<3;j++) {
      const u=canonical[index.getX(k+j)]!,v=canonical[index.getX(k+(j+1)%3)]!;
      if(p.getY(u)>.15 || p.getY(v)>.15) continue;
      const key=Math.min(u,v)*p.count+Math.max(u,v);
      edges.set(key,(edges.get(key)??0)+1);
    }
    const rim=new Set<number>();
    for(const [key,count] of edges) if(count===1) {
      rim.add(Math.floor(key/p.count));
      rim.add(key%p.count);
    }
    for(const [action,t] of [["calf",0],["calf",.5],["squat",.5]] as const) {
      pose(action,sample(action,t),.86);
      scene.updateMatrixWorld(true);
      const patch:Triangle[]=[];
      for(const target of targets) {
        const pos=target.geometry.getAttribute("position"),tri=target.geometry.index!;
        const sites=Array.from({length:pos.count},(_,i)=>{
          if(pos.getY(i)>.17 || pos.getY(i)<.027) return;
          return target.getVertexPosition(i,new Vector3());
        });
        for(let k=0;k<tri.count;k+=3) {
          const i=sites[tri.getX(k)],j=sites[tri.getX(k+1)],l=sites[tri.getX(k+2)];
          if(i && j && l) patch.push(new Triangle(i,j,l));
        }
      }
      let count=0,smallest=Infinity,largest=0;
      for(const i of rim) {
        mesh.getVertexPosition(i,a);
        let gap=Infinity;
        for(const tri of patch) gap=Math.min(gap,tri.closestPointToPoint(a,b).distanceTo(a));
        count++;
        smallest=Math.min(smallest,gap);
        largest=Math.max(largest,gap);
      }
      assert.ok(count>=50);
      assert.ok(smallest>.0004 && largest<.0056,action+" ankle gap "+smallest+", "+largest);
    }
  }
});

it("follows both high boot shafts between the ankle and calf without changing open shoes",()=>{
  const tube=(rings:number[])=>{
    const g=new BufferGeometry();
    const values:number[]=[];
    for(const sign of [-1,1])for(let j=0;j<rings.length;j++) {
      const h=rings[j]!,r=.036+.132*(h-.126);
      for(let k=0;k<24;k++) {
        const a=k*Math.PI/12;
        values.push(sign*(.18+r*Math.cos(a)),h,.015+1.15*r*Math.sin(a));
      }
    }
    return g.setAttribute("position",new Float32BufferAttribute(values,3));
  };
  const shaft=tube([.115,.132,.143,.187,.204,.228,.255,.296,.315]);
  const g=tube([.126,.17,.23,.292,.367]);
  const pos=g.getAttribute("position");
  const before=pos.array.slice(),cuff=ankleCuff(g,()=>{});
  for(const id of [15,23,24,25,26,35,7,14,27]) {
    const high=[15,23,24,25,26,35].includes(id);
    cuff.fit({...profile(0,0),bottom:0,footwear:id},shaft);
    cuff.cover(.079);
    if(!high)assert.deepEqual(pos.array,before);
    for(let i=0;i<pos.count && high;i++) {
      const h=pos.getY(i);
      if(h>.35) {
        assert.equal(pos.getX(i),before[3*i]);
        assert.equal(pos.getZ(i),before[3*i+2]);
        continue;
      }
      const r=Math.hypot(Math.abs(pos.getX(i))-.18,(pos.getZ(i)-.015)/1.15);
      const ref=.036+.132*(h-.126);
      assert.ok(.67*ref<r && r<.839*ref,[id,h,r,ref].join(" "));
    }
    cuff.cover(0);
    assert.deepEqual(pos.array,before);
  }
});

it("tucks leggings under socks and boot collars, then restores the open ankle",async()=>{
  const scene=await model();
  const training=parseTraining(bytes("training"));
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),training,parseHead(bytes("head")));
  const skin=scene.getObjectByName("Human") as SkinnedMesh;
  const shoes=shoeRack(skin,mannequin(skin,look.body,training),parseCollection(bytes("footwear"),footwear));
  const g=(scene.getObjectByName("Humanfemale_casualsuit01") as SkinnedMesh).geometry;
  const cuff=ankleCuff(g,()=>g.computeVertexNormals());
  const pos=g.getAttribute("position");
  for(const id of [1,5,6]) {
    const p={...profile(0,0),sex:id===5 ? 1 : 0,top:0,bottom:0,footwear:id};
    look.apply(p);
    shoes.apply(p);
    cuff.fit(p,shoes.mesh.geometry);
    const before=pos.array.slice();
    cuff.cover(shoes.show("walk",true));
    const inShoe=pos.array.slice();
    let n=0;
    for(let i=0;i<pos.count;i++) if(pos.getX(i)!==before[3*i]) {
      assert.ok(pos.getY(i)<.25);
      n++;
    }
    assert.ok(id===6 ? n===0 : n>120);
    cuff.cover(shoes.show("hero",false));
    assert.deepEqual(pos.array,before);
    cuff.cover(shoes.show("walk",true));
    assert.deepEqual(pos.array,inShoe);
    cuff.cover(0);
    assert.deepEqual(pos.array,before);
  }
});

it("separates the folded thigh and calf, preserving contact across both kneeling cycles",async()=>{
  const scene=await model(),pose=makePose(scene),field=bindContours(scene);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(bytes("training")),parseHead(bytes("head")));
  const detail=scene.getObjectByName("Skin surface") as SkinnedMesh;
  const knee=field.hinge.knee;
  const lower=detail.geometry.getAttribute("position");
  const tail=detail.geometry.index!;
  const shape={...profile(0,0),frame:1,stature:1,ratio:1,top:2,bottom:2,footwear:0,definition:2};
  const v=new Vector3(),delta=new Vector3(),hit=new Vector3();
  const joint=(name:string)=>new Vector3().setFromMatrixPosition(scene.getObjectByName(name)!.matrixWorld);
  const pressure=(key:string,t:number)=>{
    pose(key,sample(key,t),.86,0,look.reach.contact(look.footing));
    scene.updateMatrixWorld(true);
    field.update();
    return knee.frames.map(m=>m.elements.slice());
  };
  for(const sex of [0,1]) for(const size of [0,1]) {
    const p={...shape,sex,build:1+size,volume:3*size,adiposity:4*size,hips:3*size,thighs:3*size};
    look.apply(p);
    field.hinge.fit(look.body,undefined,undefined,undefined,detail);
    for(const key of ["hero","heels"]) {
      const first=pressure(key,0);
      const hip=joint("LeftUpLeg"),k=joint("LeftLeg");
      assert.ok(Math.abs(k.y-.062)<1e-5);
      const h=hip.y-k.y;
      assert.ok(h>.128 && h<.273 && (!size || h>.168));
      const frame=knee.frames[1]!;
      const origin=new Vector3().setFromMatrixColumn(frame,0);
      const along=new Vector3().setFromMatrixColumn(frame,1);
      const normal=new Vector3().setFromMatrixColumn(frame,2);
      const across=new Vector3().setFromMatrixColumn(frame,3);
      assert.ok(frame.elements[3]>.99);
      assert.ok(frame.elements[11]>.006 && frame.elements[11]<.049);
      const samples=Array.from({length:lower.count},(_,i)=>{
        const y=lower.getY(i);
        if(y<.2 || y>.8 || lower.getX(i)<.005) return;
        const ref=new Vector3().fromBufferAttribute(lower,i);
        const contact=detail.getVertexPosition(i,v).add(field.hinge.sample(ref,delta)).clone();
        const moved=knee.sample(ref,contact,delta).clone().add(contact);
        return {y,contact,moved};
      });
      // Cast parallel rays across the interface through each material
      // surface. Vertex distances alone can miss a triangle crossing.
      function gap(name:"contact"|"moved") {
        const rays=Array.from({length:42},(_,i)=>({
          ray:new Ray(origin.clone().addScaledVector(across,.012*((i%7)-3))
            .addScaledVector(along,.128+.017*Math.floor(i/7)).addScaledVector(normal,-.31),normal),
          thigh:Infinity,calf:-Infinity,
        }));
        for(let j=0;j<tail.count;j+=3) {
          const a=samples[tail.getX(j)],b=samples[tail.getX(j+1)],c=samples[tail.getX(j+2)];
          if(!a || !b || !c) continue;
          const y=(a.y+b.y+c.y)/3;
          if(y>.455 && y<.558) continue;
          for(const test of rays) if(test.ray.intersectTriangle(a[name],b[name],c[name],false,hit)) {
            const t=hit.dot(normal);
            if(y<.455) test.calf=Math.max(test.calf,t);
            else test.thigh=Math.min(test.thigh,t);
          }
        }
        return Math.min(...rays.map(r=>r.thigh-r.calf));
      }
      const baseline=gap("contact"),resolved=gap("moved");
      assert.ok(baseline<-.042,`${key} ${sex}/${size} failed to load the calf ${baseline}`);
      assert.ok(resolved>0 && resolved<.017,`${key} ${sex}/${size} separation ${resolved}`);
      pressure(key,.5);
      assert.ok(joint("LeftUpLeg").y>hip.y+.038);
      pressure("squat",.5);
      const marker=new Vector3(.127,.647,-.055);
      assert.equal(knee.sample(marker,marker,delta).length(),0);
      assert.deepEqual(pressure(key,0),first);
    }
  }
});

it("turns the patellar arc continuously while retaining the anterior and posterior spans",()=>{
  const step=2e-7;
  for(const z of [.022,.043,.064]) {
    const left=(patellaSpan(z)-patellaSpan(z-step))/step;
    const right=(patellaSpan(z+step)-patellaSpan(z))/step;
    assert.ok(Math.abs(left-right)<.00005,`slope break near ${z}`);
  }
  let prev=0;
  for(let i=-120;i<=160;i++) {
    const z=i*.001;
    const t=Math.min(1,Math.max(0,(z-.014)/.064));
    const reference=Math.max(0,z-.043)*t*t*(3-2*t);
    const distance=patellaSpan(z);
    assert.ok(distance>=prev && distance>=reference-1e-12);
    assert.ok(distance-reference<.0024);
    if(z<.022 || z>.064) assert.ok(Math.abs(distance-reference)<1e-12);
    prev=distance;
  }
});

it("transfers anterior thigh load gradually into a squat and retains the deep lift contacts",()=>{
  const open=new Vector4(1,2,1,1),folded=new Vector4(1,2,0,0);
  // The row leaving the wrapped knee matches the fitted front on
  // the full thigh. Its first centimetre must not pitch into a ridge.
  let previous=1;
  for(let i=0;i<=95;i++) {
    const h=i*.001;
    const leg=1-4.23*h;
    const y=.67246+h;
    const result=thighShare(y,.22,open,leg,0);
    assert.equal(thighShare(y,.22,folded,leg,0),leg);
    assert.ok(result>=0 && result<=previous+1e-7);
    if(i===8) assert.ok(result>.985);
    assert.equal(thighShare(y,.22,open,0,leg),result);
    previous=result;
  }
});

it("spreads a full quadriceps contour along the thigh and preserves the knee tangent",()=>{
  for(const sex of [0,1]) {
    const base={...profile(0,0),sex,build:2,volume:3,adiposity:4,thighs:0};
    const full={...base,thighs:3};
    for(const sign of [-1,1]) {
      const difference=(h:number,z=.16)=>legShape(full,.11*sign,h,z,false)[1]-
        legShape(base,.11*sign,h,z,false)[1];
      assert.ok(difference(.68)<-.0018 && difference(.78)>.0018);
      assert.equal(difference(.65,-.062),0);
      let area=0;
      for(let mm=580;mm<=868;mm++) area+=difference(mm*.001)*.001;
      assert.ok(Math.abs(area)<1.e-9);
    }
  }
  // Across a loaded squat and heel seating, the front cannot switch
  // abruptly from a fixed row to the full hip weight at the knee.
  for(const bend of [.525,.805,1]) {
    const roll=new Vector4(1,2,bend,bend);
    for(const depth of [.15,.22]) {
      for(const h of [.002,.005,.008]) {
        const leg=1-3.56*h;
        const share=thighShare(.67245+h,depth,roll,leg,0);
        assert.ok(share>=1-1.08*h && share<=1);
      }
    }
  }
});

it("keeps a narrow crease between thigh and calf during the twisting pickup",async()=>{
  const scene=await model(),clips=decodeCaptures(JSON.parse(gunzipSync(file("motion.bin")).toString()));
  const pose=makePose(scene,clips),field=bindContours(scene);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(bytes("training")),parseHead(bytes("head")));
  const skin=scene.getObjectByName("Skin surface") as SkinnedMesh;
  const p={...profile(0,0),sex:1,stature:1,frame:1,ratio:1,definition:2,build:1,waist:2,adiposity:4,
    chest:3,volume:3,core:3,hips:0,thighs:2,top:19,bottom:2,support:3,footwear:0};
  look.apply(p);
  field.hinge.fit(look.body,undefined,undefined,undefined,skin);
  const clip=clips.get("pickup")!,phase=.518;
  const path=pathFor(scene,pose,"pickup",0,clip.distance,look,clip.seconds);
  pose("pickup",sample("pickup",phase),.86,0,footingFor(look,path));
  settlePose(scene,look,posesFor(path),phase);
  scene.updateMatrixWorld(true);
  field.update();
  look.move(phase,"pickup",-1,path,clip.seconds,{seconds:phase*clip.seconds,speaking:false,feet:true});
  const mesh=scene.getObjectByName("Knee surface") as SkinnedMesh;
  const knee=field.hinge.knee,frame=knee.frames[0]!;
  const station=(i:number)=>new Vector3().setFromMatrixColumn(frame,i);
  const origin=station(0),along=station(1),normal=station(2),across=station(3);
  const q=new Vector3(),hit=new Vector3();
  const r=mesh.geometry.getAttribute("position"),ix=mesh.geometry.index!;
  const probes=Array.from({length:35},(_,k)=>({
    ray:new Ray(origin.clone().addScaledVector(across,-.032-.005*(k%7))
      .addScaledVector(along,.046+.010*Math.floor(k/7)).addScaledVector(normal,-.29),normal),
    thigh:Infinity,calf:-Infinity,
  }));
  const points=Array.from({length:r.count},(_,i)=>{
    const x=r.getX(i),y=r.getY(i);
    if(x>0 || y<.31 || y>.705 || r.getZ(i)>.045) return;
    const bind=new Vector3().fromBufferAttribute(r,i);
    const point=mesh.getVertexPosition(i,new Vector3());
    point.add(field.hinge.sample(bind,q));
    point.add(knee.sample(bind,point,q));
    return point;
  });
  for(let i=0;i<ix.count;i+=3) {
    const a=ix.getX(i),b=ix.getX(i+1),c=ix.getX(i+2);
    const u=points[a],v=points[b],w=points[c];
    if(!u || !v || !w) continue;
    const h=(r.getY(a)+r.getY(b)+r.getY(c))/3-frame.elements[7];
    if(Math.abs(h)<.013) continue;
    for(const test of probes) if(test.ray.intersectTriangle(u,v,w,false,hit)) {
      if(h<0) test.calf=Math.max(test.calf,hit.dot(normal));
      else test.thigh=Math.min(test.thigh,hit.dot(normal));
    }
  }
  const gaps=probes.map(q=>q.thigh-q.calf).filter(Number.isFinite).sort((a,b)=>a-b);
  assert.ok(gaps.length>=31);
  assert.ok(gaps[0]!>.002);
  assert.ok(gaps[Math.floor(gaps.length*.5)]!<.014);
});

it("moves the balance point over the forefoot before the heels leave the floor",async()=>{
  const scene=await model(),pose=makePose(scene);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(bytes("training")),parseHead(bytes("head")));
  const skin=scene.getObjectByName("Human") as SkinnedMesh;
  const position=skin.geometry.getAttribute("position");
  const sole=Array.from({length:position.count},(_,i)=>i).filter(i=>position.getY(i)<.06);
  const n=48,dt=cycleSeconds/n,tip=new Vector3();
  for(const sex of [0,1]) for(const volume of [0,3]) {
    const p={...profile(0,0),sex,top:2,bottom:2,footwear:0,volume,build:volume ? 2 : 1,
      adiposity:volume ? 4 : 0,thighs:volume,waist:volume,hips:volume,chest:volume,stature:1,ratio:1};
    look.apply(p);
    const span=Array.from({length:n},(_,i)=>{
      pose("calf",sample("calf",i/n),.86);
      scene.updateMatrixWorld(true);
      const center=look.balance.center();
      let low=Infinity,rear=Infinity,front=-Infinity;
      for(const j of sole) {
        skin.getVertexPosition(j,tip).applyMatrix4(skin.matrixWorld);
        if(tip.y<.006) {
          rear=Math.min(rear,tip.z);
          front=Math.max(front,tip.z);
        }
        low=Math.min(low,tip.y);
      }
      return {center,rear,front,low};
    });
    // Approximate the pressure center with a point mass at the fitted
    // volume centroid. This ignores variation in tissue density, sole
    // compliance, and angular momentum about the centroid.
    for(let i=0;i<n;i++) {
      const {center,rear,front,low}=span[i]!;
      const acceleration=span[(i+n-1)%n]!.center.clone().add(span[(i+1)%n]!.center)
        .addScaledVector(center,-2).divideScalar(dt*dt);
      const predicted=center.z-center.y*acceleration.z/(9.80665+acceleration.y);
      assert.ok(low>-.0001 && low<.0001);
      assert.ok(predicted>=rear-.003 && predicted<=front+.003, `${sex} ${volume} @ ${i} pressure ${predicted}, support ${rear} to ${front}`);
    }
  }
});

it("samples the visible kneecap, garment, and elastic pressure in mesh coordinates after a reseek",async()=>{
  const scene=await model(),pose=makePose(scene),field=bindContours(scene);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(bytes("training")),parseHead(bytes("head")));
  const p={...profile(0,0),sex:1,build:1,frame:1,stature:1,ratio:1,definition:2,adiposity:0,top:19,bottom:2};
  look.apply(p);
  look.move(.23,"hero",-1,undefined,3.2,{seconds:.736,speaking:false,feet:true});
  const skin=scene.getObjectByName("Skin surface") as SkinnedMesh;
  const cap=scene.getObjectByName("Knee surface") as SkinnedMesh;
  const panel=scene.getObjectByName("Compression shorts") as SkinnedMesh;
  field.tissue.apply(p);
  field.hinge.fit(look.body,field.tissue.surface,undefined,undefined,skin,p,panel);
  field.elastic.value.set(0,1,p.sex,0);
  field.definition.value=p.definition-1;
  const meshes=[skin,cap,panel],legs=meshes.map(mesh=>legEvaluator(mesh,field));
  const path=pathFor(scene,pose,"hero",0,0,look,3.2),support=footingFor(look,path);
  function move(t:number) {
    pose("hero",sample("hero",t),.86,0,support);
    settlePose(scene,look,posesFor(path),t);
    scene.updateMatrixWorld(true);
    field.tissue.move(path,t,[],3.2);
    field.update();
    for(const leg of legs) leg.prepare();
  }
  move(.23);
  const anchor=new Map<string,Vector3>();
  const samples:Array<{mesh:number,index:number,position:Vector3}>=[];
  const tmp=new Vector3(),r=new Vector3();
  let joined=0,curvature=0,pressure=0,faces=0;
  meshes.forEach((mesh,m)=>{
    const point=mesh.geometry.getAttribute("position"),leg=legs[m]!;
    for(let i=0;i<point.count;i++) {
      r.fromBufferAttribute(point,i);
      if(r.x<.057 || r.y<.425 || r.y>.749) continue;
      const at=leg.pose(i,new Vector3());
      if(r.z>.075 && r.y<.559)
        curvature=Math.max(curvature,at.distanceTo(mesh.getVertexPosition(i,tmp)));
      // Only the shared upper ring is identical. The kneecap patch
      // changes the base shape and contour below the join.
      if(r.y>.61) {
        const key=r.toArray().join("/");
        if(m===0) anchor.set(key,at);
        else if(m===1 && anchor.has(key)) {
          assert.ok(anchor.get(key)!.distanceTo(at)<.0002);
          joined++;
        }
      }
      if(m===1 && r.y>.55) {
        field.elastic.value.y=0;
        pressure=Math.max(pressure,at.distanceTo(leg.pose(i,tmp)));
        field.elastic.value.y=1;
      }
      if(m===2 && r.z>.092) faces++;
      if(i%17===0) samples.push({mesh:m,index:i,position:at});
    }
  });

  assert.ok(joined>15 && curvature>.016 && faces>150);
  assert.ok(pressure>.0006 && pressure<.003);
  move(.87);
  move(.23);
  for(const s of samples.reverse()) assert.ok(legs[s.mesh]!.pose(s.index,tmp).distanceTo(s.position)<1e-8);

  // A free skirt panel at the knee receives the baked drape. Projecting
  // it through the leg's contact map again moves it away from the hand.
  const cloth=new SkinnedMesh();
  cloth.name="Lower garment";
  cloth.bind(skin.skeleton,skin.bindMatrix);
  cloth.bindMatrixInverse.copy(skin.bindMatrixInverse);
  const g=cloth.geometry,rest=new Vector3(.133,.583,.107);
  const hip=skin.skeleton.bones.findIndex(b=>b.name==="LeftUpLeg");
  g.setAttribute("position",new Float32BufferAttribute(rest.toArray(),3));
  g.setAttribute("cutPosition",new Float32BufferAttribute(rest.toArray(),3));
  g.setAttribute("skinIndex",new Float32BufferAttribute([hip,0,0,0],4));
  g.setAttribute("skinWeight",new Float32BufferAttribute([1,0,0,0],4));
  const loose=legEvaluator(cloth,field,{...p,bottom:11});
  loose.prepare();
  assert.ok(loose.pose(0,tmp).distanceTo(cloth.getVertexPosition(0,new Vector3()))<1e-7);
  // In layered shorts both offsets matter. The first follows the joint
  // and the second is in posed coordinates, before the common knee load.
  cloth.name="Shorts";
  g.deleteAttribute("cutPosition");
  const drape=new Vector3(.002,.004,-.003),motion=new Vector3(.005,-.007,.018);
  g.setAttribute("draped",new Float32BufferAttribute(drape.toArray(),3));
  g.setAttribute("clothDelta",new Float32BufferAttribute(motion.toArray(),3));
  const shape=legEvaluator(cloth,field,{...p,bottom:1});
  shape.prepare();
  const expected=cloth.applyBoneTransform(0,rest.clone().add(drape)).add(motion);
  expected.add(field.hinge.sample(rest,tmp));
  expected.add(field.hinge.knee.sample(rest,expected,tmp));
  expected.add(field.tissue.surface.sample(rest,tmp));
  assert.ok(shape.pose(0,tmp).distanceTo(expected)<1e-7);
});

it("clips the redundant backing geometry at the sports hem and inside opaque layers",()=>{
  const mesh=new SkinnedMesh(),g=mesh.geometry;
  g.setAttribute("position",new Float32BufferAttribute([
    .14,.55,.06, .14,.703,.09, .221,.703,.09, .221,.73,.12, .15,.742,.04,
  ],3));
  g.setAttribute("uv",new Float32BufferAttribute([0,.8,0,.8,0,.8,0,.8,0,.4],2));
  g.setAttribute("covered",new Float32BufferAttribute([1,0,0,0,0],1));
  const ids=[0,1,2,3,4];
  const visible=(name:string,top:number,bottom:number,surface=0)=>{
    mesh.name=name;
    return ids.filter(legCoverage(mesh,{top,bottom,surface}));
  };
  // The outer hem slopes up on the lateral thigh. The last vertex
  // belongs to the other UV island of the shared source mesh.
  assert.deepEqual(visible("Shorts",0,1),[1,3]);
  assert.deepEqual(visible("Humanfemale_casualsuit01",0,1),[0,1,2,3]);
  assert.deepEqual(visible("Shorts",0,4),ids);
  assert.deepEqual(visible("Skin surface",0,1),[]);
  assert.deepEqual(visible("Knee surface",19,2),[1,2,3,4]);
  assert.deepEqual(visible("Skin surface",19,2,1),ids);
  assert.deepEqual(visible("Compression shorts",19,2),ids);
  assert.deepEqual(visible("Compression shorts",16,2),[]);
  assert.deepEqual(visible("Lower garment",16,5),[]);
  assert.deepEqual(visible("Upper garment",16,5),ids);
  mesh.visible=false;
  assert.deepEqual(visible("Upper garment",16,5),[]);
});

it("tracks moving tissue at the sampled material points through impulse and refitting",()=>{
  const surface=tissueSurface();
  surface.fit();
  const probes=surface.stencil();
  const mounts=surface.centers.map(p=>p.clone());
  const spread=mounts.map(()=>new Vector3(1.14,.87,1.22));
  const angles=mounts.map((_,i)=>new Quaternion().setFromAxisAngle(new Vector3(1,0,0),i*.17));
  const offsets=mounts.map((_,i)=>new Vector3(Math.cos(i)*.006,-.011,Math.sin(i)*.009));
  const points=Array.from({length:450},(_,i)=>mounts[i%mounts.length]!.clone().add(
    new Vector3(.13*Math.sin(.9*i),.19*Math.cos(i),.15*Math.sin(.7*i))));
  points.push(new Vector3(.146,.514,.103),new Vector3(-.8,.683,.548));
  const a=new Vector3(),b=new Vector3();
  for(const resize of [false,true]) {
    const revision=surface.revision;
    surface.fit(mounts,resize ? spread : undefined);
    assert.notEqual(revision,surface.revision);
    probes.reset();
    const keys=points.map(p=>probes.bind(p));
    for(const gain of [0,.4,-1,.4]) {
      surface.move(offsets.map(o=>o.clone().multiplyScalar(gain)),angles);
      let peak=0;
      for(let i=points.length-1;i>=0;i--) {
        surface.sample(points[i]!,a);
        probes.sample(keys[i]!,b);
        peak=Math.max(peak,b.length());
        assert.ok(a.distanceTo(b)<2e-8);
      }
      assert.ok(gain ? peak>.002 : !peak);
    }
  }
});
