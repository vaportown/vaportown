import assert from "node:assert/strict";
import { it } from "node:test";
import { Bone, BufferGeometry, Float32BufferAttribute, Group, Matrix4, Quaternion, Skeleton, SkinnedMesh, Vector3, Vector4, type WebGLProgramParametersWithUniforms } from "three";
import { gripField } from "../../apps/web/src/npc/fitness-hand-contact.ts";
import { along, radial } from "../../apps/web/src/npc/fitness-forearm.ts";
import { cuffFit, sleeveLength } from "../../apps/web/src/npc/fitness-wrist-cuff.ts";
import { fabrics } from "../../apps/web/src/npc/fitness-fabric-presets.ts";
import { wristMotion, wristRotation } from "../../apps/web/src/npc/fitness-wrist.ts";

it("recovers the same axial roll and bend on either quaternion hemisphere",()=>{
  const swing=new Vector4(),q=new Quaternion(),v=new Vector3(),turn=new Quaternion();
  for(const sign of [1,-1]) {
    const forearm=new Vector3(.51*sign,-.52,.69).normalize();
    const lateral=new Vector3(1,1,0).cross(forearm).normalize();
    for(const spin of [-2.26,-1.51,-.04,0,.08,1.53,2.26]) {
      for(const bend of [-1.38,-.25,0,.23,.85]) for(const hemisphere of [1,-1]) {
        q.setFromAxisAngle(lateral,bend).multiply(turn.setFromAxisAngle(forearm,spin));
        q.set(q.x*hemisphere,q.y*hemisphere,q.z*hemisphere,q.w*hemisphere);
        const roll=wristRotation(q,forearm,swing);
        assert.ok(Math.abs(roll-spin)<1e-7);
        assert.ok(Math.abs(swing.w-Math.abs(bend))<1e-7);
        v.set(swing.x,swing.y,swing.z);
        const end=new Quaternion().setFromAxisAngle(v,swing.w).multiply(turn.setFromAxisAngle(forearm,roll));
        assert.ok(1-Math.abs(q.dot(end))<1e-7);
      }
    }
  }
});

it("carries the same forearm arc into the depth pass and restores it after an interrupted lift",()=>{
  const mesh=new SkinnedMesh();
  const bones=["Left","Right"].flatMap((side,i)=>{
    const arm=new Bone(),hand=new Bone();
    arm.name=side+"ForeArm";
    hand.name=side+"Hand";
    arm.position.set(i ? -.34 : .34,1.2,.02);
    hand.position.set(i ? -.135 : .135,-.125,.171);
    arm.add(hand);
    mesh.add(arm);
    return [arm,hand];
  });
  mesh.updateMatrixWorld(true);
  mesh.bind(new Skeleton(bones),new Matrix4());
  const motion=wristMotion(mesh);
  const shader=(depth:boolean,cuff?:{value:Vector4})=>{
    const s={vertexShader:"#include <skinbase_vertex>\n#include <defaultnormal_vertex>",uniforms:{}} as WebGLProgramParametersWithUniforms;
    motion.bind(s,depth,cuff);
    return s.uniforms;
  };
  const color=shader(false),depth=shader(true);
  const sleeve=cuffFit();
  const outer=shader(false,sleeve.fit),shadow=shader(true,sleeve.fit);
  assert.equal(outer.wristGrip,sleeve.fit);
  assert.equal(outer.wristGrip,shadow.wristGrip);
  assert.equal(color.wristGrip,undefined);
  for(const key of ["wristTurn","wristSwing","wristJoints","wristPivot","wristUnbind"]) {
    assert.ok(color[key]);
    assert.equal(color[key],depth[key]);
    assert.equal(color[key],outer[key]);
    assert.equal(color[key],shadow[key]);
  }
  mesh.position.set(2,-3,1);
  mesh.rotation.y=1.17;
  mesh.scale.set(.96,1.13,1.04);
  const hand=bones[3]!,axis=hand.position.clone().normalize();
  const side=axis.clone().cross(new Vector3(0,1,0)).normalize();
  const pose=(spin:number,bend:number)=>{
    bones[2]!.rotation.z=1.25;
    hand.quaternion.setFromAxisAngle(side,bend).multiply(new Quaternion().setFromAxisAngle(axis,spin));
    mesh.updateMatrixWorld(true);
    motion.move();
    const turn=color.wristTurn!.value as Vector4[],swing=color.wristSwing!.value as Vector4[];
    assert.ok(Math.abs(turn[0]!.w)+swing[0]!.w<1.e-7);
    assert.ok(Math.abs(turn[1]!.w-spin)<1.e-7);
    assert.ok(Math.abs(swing[1]!.w-bend)<1.e-7);
    return [...turn[1]!.toArray(),...swing[1]!.toArray()];
  };
  const lift=pose(2.18,.73);
  pose(0,0);
  pose(-1.06,1.34);
  assert.deepEqual(pose(2.18,.73),lift);
});


it("slips inside a cuff as the same fabric goes from fitted to loose",()=>{
  const sleeve=cuffFit(),v=sleeve.fit.value;
  const cases=new Set<number>();
  for(let material=0;material<fabrics.length;material++) {
    let previous=1,gap=0;
    for(const fit of [-1,1,0,2,3]) {
      sleeve.set(material,fit,fit===-1);
      assert.ok(v.x<previous && v.x>.5);
      assert.ok(v.y>.75 && v.y<1);
      assert.ok(v.z>gap && v.z<.005);
      assert.ok(v.w>0 && v.w<.008);
      previous=v.x;
      gap=v.z;
      cases.add(v.w);
    }
  }
  assert.ok(cases.size>4);
});

it("measures palm height in the posed frame through a camera change and releases it for a grip",()=>{
  const slot=new Group(),model=new Group(),skin=new Group(),grip=new Group();
  model.add(skin,grip);
  slot.add(model);
  skin.position.set(-.12,.371,-.42);
  skin.rotation.z=-.083;
  model.position.set(.05,-.395,.1);
  model.rotation.x=.12;
  slot.position.set(-.77,1.2,.51);
  slot.rotation.y=1.3;
  slot.scale.set(.88,1.07,1.16);
  const contact=gripField(skin);
  const shader={vertexShader:"#include <project_vertex>",uniforms:{}} as WebGLProgramParametersWithUniforms;
  contact.bind(shader);
  const plane=shader.uniforms.supportPlane!.value as Vector4;
  const p=new Vector3(.025,.036,.12);
  for(const yaw of [1.1,0,-.54]) {
    slot.rotation.y=yaw;
    slot.updateMatrixWorld(true);
    const expected=p.clone().applyMatrix4(skin.matrix).applyMatrix4(model.matrix).y;
    contact.set(undefined,slot);
    assert.ok(Math.abs(plane.dot(new Vector4(p.x,p.y,p.z,1))-expected)<1e-7);
    contact.set(grip,slot);
    assert.equal(shader.uniforms.holdingTote!.value,true);
    assert.deepEqual(plane.toArray(),[0,0,0,1]);
    contact.set();
    assert.equal(shader.uniforms.holdingTote!.value,false);
    assert.deepEqual(plane.toArray(),[0,0,0,1]);
  }
});

it("uses the space under a moving sleeve before pressing into the forearm",()=>{
  const origin=new Vector3(.48022,1.07843,.19063).addScaledVector(new Vector3(...along),-.11);
  const normal=new Vector3(...radial);
  const ring=(radius:number)=>{
    const q=origin.clone().addScaledVector(normal,radius);
    const g=new BufferGeometry();
    g.setAttribute("position",new Float32BufferAttribute([...q.toArray(),-q.x,q.y,q.z],3));
    return g;
  };
  const coat=ring(.043),arm=ring(.038);
  const contact=sleeveLength(coat,arm);
  const attr=coat.getAttribute("position"),point=new Vector3();
  const left=new Vector3().fromBufferAttribute(attr,0);
  const right=new Vector3().fromBufferAttribute(attr,1);
  for(const mm of [3,7,-2,12,0]) {
    point.copy(left).addScaledVector(normal,-.001*mm);
    attr.setXYZ(0,point.x,point.y,point.z);
    contact();
    const fitted=new Vector3().fromBufferAttribute(attr,0);
    if(mm<=3) assert.ok(fitted.distanceTo(point)<1e-6);
    else {
      assert.ok(fitted.distanceTo(origin)>.037 && fitted.distanceTo(origin)<.041);
      assert.ok(fitted.sub(point).normalize().dot(normal)>.999);
    }
    assert.ok(point.fromBufferAttribute(attr,1).distanceTo(right)<1e-6);
  }
});

it("keeps the lining clear of the upper forearm under a loaded jacket while allowing outward folds",()=>{
  const origin=new Vector3(.48022,1.07843,.19063).addScaledVector(new Vector3(...along),-.18);
  const normal=new Vector3(...radial);
  const ring=(radius:number)=>{
    const q=origin.clone().addScaledVector(normal,radius);
    return new BufferGeometry().setAttribute("position",new Float32BufferAttribute([...q.toArray(),-q.x,q.y,q.z],3));
  };
  const coat=ring(.063),arm=ring(.055),position=coat.getAttribute("position");
  const contact=sleeveLength(coat,arm);
  const inward=origin.clone().addScaledVector(normal,.052);
  const outward=origin.clone().addScaledVector(normal,.067);
  const point=new Vector3();
  for(const side of [1,-1]) {
    const i=side>0 ? 0 : 1;
    position.setXYZ(i,side*inward.x,inward.y,inward.z);
    position.setXYZ(1-i,-side*outward.x,outward.y,outward.z);
    contact();
    point.fromBufferAttribute(position,i);
    point.x*=side;
    assert.ok(point.distanceTo(origin)>.057 && point.distanceTo(origin)<.060);
    assert.ok(point.sub(inward).normalize().dot(normal)>.999);
    point.fromBufferAttribute(position,1-i);
    point.x*=-side;
    assert.ok(point.distanceTo(outward)<1e-6);
  }
});
