import assert from "node:assert/strict";
import { it } from "node:test";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { Bone, BufferGeometry, Float32BufferAttribute, Group, Matrix4, Skeleton, SkinnedMesh, Uint16BufferAttribute, Vector3, Vector4, type InstancedMesh } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { parseHead } from "../../apps/web/src/npc/fitness-head.ts";
import { parseTraining } from "../../apps/web/src/npc/fitness-body.ts";
import { decodeCaptures } from "../../apps/web/src/npc/fitness-capture.ts";
import { parseCollection, footwear, daywear, tailoring } from "../../apps/web/src/npc/fitness-wardrobe.ts";
import { footingFor, pathFor, posesFor, settlePose } from "../../apps/web/src/npc/fitness-inertia.ts";
import { bindLook } from "../../apps/web/src/npc/fitness-look.ts";
import { makePose } from "../../apps/web/src/npc/pose.ts";
import { profile, sample } from "../../apps/web/src/npc/roster.ts";
import { ornaments, wireGauge } from "../../apps/web/src/npc/fitness-necklace-forms.ts";
import { necklaceSupport } from "../../apps/web/src/npc/fitness-necklace-support.ts";
import { trapeziusHeight } from "../../apps/web/src/npc/fitness-trapezius.ts";
import { drape } from "../../apps/web/src/npc/fitness-necklace-drape.ts";

const file=(name:string)=>readFileSync(new URL("../../apps/web/public/npc/"+name,import.meta.url));
const bytes=(name:string)=>Uint8Array.from(gunzipSync(file(name+".bin"))).buffer;

it("seats the links at equal arc length and releases the old fittings when changing necklaces",()=>{
  const support={
    collar:false,rise:1.511,frame:new Matrix4(),update(){},
    seatLink(_theta:number,_h:number,_p:Vector3,_normal:Vector3,_r:number,out:Vector3){return out.setScalar(0);},
    read(theta:number,h:number,v:Vector3) {
      const chest=Math.min(.21,Math.max(.083,.083+(1.443-h)*.835));
      return v.set(.076*Math.sin(theta),h,.024+chest*Math.cos(theta));
    },
  };
  const root=new Group();
  let previous=Infinity;
  for(let length=0;length<5;length++) {
    const p={...profile(0,0),necklace:1,neckLength:length,pendant:2};
    const rig=drape(support,p,wireGauge(p));
    rig.move(undefined,0,3.2,0,[]);
    const path=rig.outer;
    assert.ok(path.points[0]!.y<previous-.012);
    previous=path.points[0]!.y;
    let span=0;
    for(let i=1;i<path.points.length;i++) span+=path.points[i]!.distanceTo(path.points[i-1]!);
    assert.ok(Math.abs(span-path.target)<.002,[span,path.target].join("/"));
    if(length===2) {
      const rest=path.points[0]!.clone();
      rig.move(undefined,0,3.2,0,[{phase:0,age:.14,target:1,velocity:new Vector3(0,.86,0)}]);
      assert.ok(path.points[0]!.distanceTo(rest)>.001);
      rig.move(undefined,0,3.2,0,[]);
      assert.ok(path.points[0]!.distanceTo(rest)<1.e-9);
    }
    // Lean under gravity, then push the suspension point laterally.
    // A choker must not gain the travel of the longer chain.
    for(const load of [new Vector3(0,-.25,.96),new Vector3(.84,-.21,.5),new Vector3(.2,.3,1.24)]) {
      const length=path.move(load);
      assert.ok(Math.abs(length-path.target)<.002,[p.neckLength,length,path.target].join("/"));
    }
  }
  for(let necklace=1;necklace<=9;necklace++) {
    const p={...profile(0,0),necklace,neckGauge:necklace%4,pendant:necklace%8};
    const width=wireGauge(p),rig=drape(support,p,width);
    const piece=ornaments(root,support,rig,p,width);
    rig.move(undefined,.4,3.2,1,[]);
    piece.move();
    assert.ok(root.getObjectByName("Spring clasp"));
    assert.equal(!!root.getObjectByName("Pendant"),!!p.pendant);
    let disposed=0;
    const count=root.children.length;
    for(const part of root.children) {
      const mesh=part as InstancedMesh;
      assert.ok(mesh.isInstancedMesh && mesh.count>=1);
      assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
      const pose=new Matrix4();
      for(let i=0;i<mesh.count;i++) {
        mesh.getMatrixAt(i,pose);
        assert.ok(pose.determinant()>0,mesh.name);
      }
      for(const name of ["position","normal","uv"])
        assert.ok(mesh.geometry.getAttribute(name).array.every(Number.isFinite),mesh.name);
      mesh.geometry.addEventListener("dispose",()=>disposed++);
    }
    piece.dispose();
    assert.equal(disposed,count);
    assert.equal(root.children.length,0);
  }
});

it("follows shirt ease, post-skin cloth travel, and a moving support bone once each",()=>{
  const model=new Group(),chest=new Bone();
  chest.name="Spine2";
  model.add(chest);
  const skeleton=new Skeleton([chest]);
  const patch=(z:number)=>new Float32BufferAttribute([1.31,1.37,1.43].flatMap(y=>
    [-.039,0,.039].flatMap(x=>[x,y,z])),3);
  const mesh=(name:string,z:number)=>{
    const g=new BufferGeometry().setAttribute("position",patch(z))
      .setIndex([0,1,3,3,1,4,1,2,4,4,2,5,3,4,6,6,4,7,4,5,7,7,5,8]);
    g.setAttribute("skinIndex",new Uint16BufferAttribute(new Uint16Array(36),4));
    g.setAttribute("skinWeight",new Float32BufferAttribute(Array(9).fill([1,0,0,0]).flat(),4));
    const part=new SkinnedMesh(g);
    part.name=name;
    part.bind(skeleton);
    model.add(part);
    return part;
  };
  const skin=mesh("Skin",.085),body=mesh("Torso",.092),shirt=mesh("Jacket",.106);
  const delta=new Float32BufferAttribute(new Float32Array(27),3);
  shirt.geometry.setAttribute("clothDelta",delta);
  const fixed={sample:(_:Vector3,out:Vector3)=>out.setScalar(0)};
  const shoulders={drive:{value:[new Vector3(),new Vector3()]}};
  const field={breath:fixed,tissue:{surface:fixed},shoulders};
  const fit=necklaceSupport(model,skin,body,field,{...profile(0,0),top:3},patch(.136));
  const read=()=>{
    model.updateMatrixWorld(true);
    fit.update();
    return fit.read(0,1.34,new Vector3());
  };
  const base=read();
  assert.ok(base.z>.136 && base.z<.138);
  const link=(p:Vector3,d:number)=>fit.seatLink(0,1.34,p,new Vector3(0,0,1),d,new Vector3());
  const testPoint=base.clone().setZ(.143);
  assert.ok(link(testPoint,.005).distanceTo(new Vector3(0,0,-.002))<1.e-6);
  assert.ok(link(base,.002).distanceTo(new Vector3(0,0,.0014))<1.e-6);
  chest.position.set(.03,.041,-.05);
  chest.rotation.set(.18,.05,.01);
  const turned=read();
  assert.ok(turned.distanceTo(base)<1e-6);
  for(let i=0;i<delta.count;i++) delta.setZ(i,.011);
  const expected=base.applyMatrix4(chest.matrixWorld).add(new Vector3(0,0,.011));
  const moved=read().applyMatrix4(fit.frame);
  assert.ok(moved.distanceTo(expected)<1e-6);
  const local=moved.applyMatrix4(fit.frame.clone().invert());
  assert.ok(link(local,.002).distanceTo(new Vector3(0,0,.0014))<1.e-6);
  assert.equal(trapeziusHeight(.134,1.456,.001,1),.0073);
  assert.equal(trapeziusHeight(.134,1.535,.001,1),0);

  // A fitted strap changes its seat on the arm between poses. The
  // backing stays still here, so the relative travel is known.
  chest.position.setScalar(0);
  chest.rotation.set(0,0,0);
  model.updateMatrixWorld(true);
  const strap=mesh("Training top",.126);
  const pos=strap.geometry.getAttribute("position");
  const tape=new Float32BufferAttribute(new Float32Array(27),3);
  const lining=new Float32BufferAttribute(new Float32Array(27),3);
  for(let i=0;i<pos.count;i++) {
    pos.setY(i,pos.getY(i)+.105);
    tape.setXYZ(i,.0019,.0025,1);
    lining.setXYZ(i,0,0,1);
  }
  strap.geometry.setAttribute("strapSeat",tape).setAttribute("lining",lining);
  const garment=necklaceSupport(model,skin,body,{...field,elastic:{value:new Vector4(.9,0,0,.5)}},
    {...profile(0,0),top:2});
  garment.update();
  const before=garment.read(0,1.45,new Vector3());
  assert.ok(before.z>.1269 && before.z<.1275,before.toArray().join("/"));
  for(let i=0;i<pos.count;i++) tape.setX(i,-.0016);
  garment.update();
  const after=garment.read(0,1.45,new Vector3());
  assert.ok(Math.abs(before.z-after.z-.0035)<1.e-6);
  for(const drive of shoulders.drive.value) drive.z=.83;
  garment.update();
  assert.ok(garment.read(0,1.45,new Vector3()).z<after.z-.00009);

});

it("follows the posed neckline, responds to an impulse and replays the same pendant placement",async()=>{
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  const clips=decodeCaptures(JSON.parse(gunzipSync(file("motion.bin")).toString()));
  const pose=makePose(scene,clips);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(bytes("training")),
    parseHead(bytes("head")),{
      footwear:parseCollection(bytes("footwear"),footwear),
      daywear:parseCollection(bytes("daywear"),daywear),tailoring:parseCollection(bytes("tailoring"),tailoring),
    });
  const matrix=new Matrix4();
  for(const sex of [0,1]) {
    const p={...profile(0,0),top:sex ? 7 : 2,bottom:sex ? 6 : 1,sex,build:1+sex,frame:1,stature:1,ratio:1,
      volume:sex*3,chest:sex*3,adiposity:sex*4,necklace:sex ? 6 : 1,neckGauge:2,neckLength:2,pendant:2};
    look.apply(p);
    const chain=scene.getObjectByName("Necklace")!;
    const charm=chain.getObjectByName("Pendant") as InstancedMesh;
    const path=pathFor(scene,pose,"raise",0,0,look,3.2);
    function read(t:number,impact=false) {
      pose("raise",sample("raise",t),.86,0,footingFor(look,path),{gesture:0,phase:t,broad:!!sex});
      settlePose(scene,look,posesFor(path)!,t);
      scene.updateMatrixWorld(true);
      look.move(t,"raise",impact ? [{phase:t,age:.14,target:1,velocity:new Vector3(.57,0,.65)}] : -1,path,3.2);
      scene.updateMatrixWorld(true);
      assert.ok(chain.visible && chain.matrixWorld.elements.every(Number.isFinite));
      charm.getMatrixAt(0,matrix);
      const pt=new Vector3().setFromMatrixPosition(matrix);
      assert.ok(Math.abs(pt.x)<.115 && pt.y>1.20 && pt.y<1.51 && pt.z>.053 && pt.z<.37,pt.toArray().join("/"));
      return pt;
    }
    const initial=read(.41),hit=read(.41,true);
    assert.ok(hit.distanceTo(initial)>.002);
    read(.02);
    assert.ok(initial.distanceTo(read(.41))<.00001);
    look.apply({...p,necklace:0});
    assert.equal(scene.getObjectByName("Necklace"),undefined);
    assert.equal(charm.parent,null);
  }
});
