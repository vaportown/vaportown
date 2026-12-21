import assert from "node:assert/strict";
import { it } from "node:test";
import { Vector3 } from "three";
import { profile, traits } from "../../apps/web/src/npc/roster.ts";
import { gemPattern } from "../../apps/web/src/npc/fitness-face-gems.ts";
import { makeupVisible } from "../../apps/web/src/npc/fitness-makeup-book.ts";
import { handFrame } from "../../apps/web/src/npc/fitness-camera.ts";
import { poseLink, readPose } from "../../apps/web/src/npc/fitness-link.ts";
import { printAt, solidPrint, matchPrint, blockWidth } from "../../apps/web/src/npc/fitness-print-book.ts";
import { repeatBasis } from "../../apps/web/src/npc/fitness-cloth-print.ts";
import { clothCoverage } from "../../apps/web/src/npc/fitness-cloth-design.ts";
import { getFabricIndex } from "../../apps/web/src/npc/fitness-fabric-presets.ts";
import { toneAt } from "../../apps/web/src/npc/fitness-cloth-presets.ts";

it("resolves textile overrides and independent or linked blocks on the three printed surfaces",()=>{
  const p={...profile(0,0),fabric:7,bottomFabric:21,outerFabric:19,palette:1,bottomPalette:4,outerPalette:7,
    print:31,printColor:8,printAngle:10,printSeed:7,outerPrint:matchPrint,bottomPrint:solidPrint};
  assert.equal(getFabricIndex(p,"top"),7);
  assert.equal(getFabricIndex(p,"bottom"),20);
  assert.equal(getFabricIndex(p,"outer"),18);
  assert.equal(getFabricIndex({...p,outerFabric:0},"outer"),7);
  assert.equal(toneAt(p,"outer"),toneAt({palette:6},"top"));
  assert.equal(toneAt(p,"bottom"),toneAt({palette:3},"top"));
  assert.equal(printAt(p,"bottom").active,false);
  assert.deepEqual(printAt(p,"outer"),printAt(p,"top"));
  for(const fabric of traits.fabric.keys()) {
    assert.ok(clothCoverage(fabric)>0 && clothCoverage(fabric)<=1);
  }
  for(let i=1;i<solidPrint;i++) {
    assert.ok(printAt({...p,print:i},"top").active);
    for(const angle of traits.printAngle.keys()) {
      const v=Math.hypot(...repeatBasis(i,0,angle));
      assert.ok(Math.abs(blockWidth(i)*v-1)<1.e-6);
      assert.ok(Math.abs(Math.hypot(...repeatBasis(i,2,angle))-2*v)<1.e-6);
    }
  }
});

it("keeps packed surface choices readable, rejects damaged groups and accepts named overrides",()=>{
  const p={...profile(0,0),stance:1,stanceSide:1,stanceWeight:2,waistPiece:6,tierCount:2,peplum:3,
    faceGems:8,liner:2,glitterSize:3,action:8,fanLeaf:2,neckLight:3,print:21,outerPrint:matchPrint,printSeed:12};
  const params=poseLink("one",0,0,0,p,.33,.49);
  const read=()=>readPose("#"+params)!.profile;
  assert.deepEqual(read(),p);
  for(const [group,key] of [["p1","printSeed"],["m1","faceGems"],["a1","fanLeaf"],["c1","waistPiece"],["s1","stance"]] as const) {
    const value=params.get(group)!;
    assert.ok(value);
    params.set(group,"@"+value.slice(1));
    assert.equal(read()[key],0);
    params.set(group,value);
    params.set(key,"1");
    assert.equal(read()[key],1);
    params.delete(key);
    assert.deepEqual(read(),p);
  }
});

it("keeps the crystal settings separate on one cheek, in a pair, and at enlarged scale",()=>{
  const source=profile(0,0);
  assert.deepEqual(gemPattern(source),[]);
  for(let faceGems=1;faceGems<traits.faceGems.length;faceGems++)
    for(const makeupSide of traits.makeupSide.keys()) for(const jewelScale of traits.jewelScale.keys()) {
      const p={...source,faceGems,makeupSide,jewelScale};
      assert.ok(makeupVisible("jewelColor",p));
      assert.equal(makeupVisible("jewelColor",{...p,surface:1}),false);
      const points=gemPattern(p);
      assert.ok(points.length>1);
      points.forEach(({x,y,r},i)=>{
        assert.ok(y>1.592 && y<1.706 && r>0 && r<.006);
        if(makeupSide===1) assert.ok(x>=0);
        if(makeupSide===2) assert.ok(x<=0);
        for(let j=0;j<i;j++) {
          const b=points[j]!;
          assert.ok(Math.hypot(x-b.x,y-b.y)>=r+b.r);
        }
      });
    }
});

it("frames the handle, extended fan and wand on their own hands",()=>{
  for(const [kind,tip,extent] of [[6,.206,.011],[7,.322,.055],[8,.323,.241]] as const)
    for(const side of [0,1]) {
      const {height,offset}=handFrame(kind,side,7+side)!;
      const center=new Vector3(0,offset,0);
      assert.ok(center.distanceTo(new Vector3(0,tip,0))<height/2);
      assert.ok(center.distanceTo(new Vector3(0,-.09,0))<height/2);
      assert.ok(extent<height/2);
      assert.equal(handFrame(kind,side,8-side),undefined);
    }
  assert.equal(handFrame(3,1,8),undefined);
});
