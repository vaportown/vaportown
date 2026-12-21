import assert from "node:assert/strict";
import { it } from "node:test";
import { BufferGeometry, Float32BufferAttribute, type Mesh, type MeshStandardMaterial } from "three";
import { along, forearmStation, radial, side } from "../../apps/web/src/npc/fitness-forearm.ts";
import { bare } from "../../apps/web/src/npc/fitness-jewelry-presets.ts";
import { wristRoom, wristStation, wristTilt } from "../../apps/web/src/npc/fitness-jewelry-size.ts";
import { braceletGeometry } from "../../apps/web/src/npc/fitness-jewelry-bracelets.ts";
import { sleeveLength } from "../../apps/web/src/npc/fitness-wrist-cuff.ts";

it("reserves each bracelet's proximal extent while fitting both reflective stripes above the cuff",()=>{
  assert.equal(wristRoom(undefined,0),0);
  assert.equal(wristRoom({...bare,rightWristSize:2},1),0);
  for(let style=1;style<=12;style++)for(let size=0;size<4;size++) {
    const p={...bare,leftWrist:style,leftWristSize:size};
    const room=wristRoom(p,0);
    assert.equal(wristRoom(p,1),0);
    assert.ok(.25-room>.132+.0215+.032);
    // Check the geometry at the two ends of the width scale. Include
    // clasps, the watch rim, and the full set of turns on the wrap.
    if(size!==1 && size!==3)continue;
    const width=size===1 ? 24.4 : 36.2;
    const cfg={style,size,metal:0,finish:1,gem:0};
    const group=braceletGeometry("Bracelet",cfg,{x:width,y:.687*width});
    let proximal=0;
    for(const mesh of group.children as Mesh<BufferGeometry,MeshStandardMaterial>[]) {
      const v=mesh.geometry.getAttribute("position");
      for(let i=0;i<v.count;i++)proximal=Math.max(proximal,-v.getZ(i));
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    const gap=1000*(room-wristStation(style,size))-proximal;
    assert.ok(gap>4.8,[style,size,"opening reserve (mm)",gap].join(" "));
  }
});

// Two sleeves with a full turned return, on a tapered forearm.
const sections=18,axis=[-.186,-.16,-.139,-.118,-.095,-.068,-.049,-.02,0,.011,.022,.024,.023,.018];
function pair(skin=false) {
  const v:number[]=[];
  for(const sign of [1,-1])for(const [row,z] of axis.entries())for(let i=0;i<sections;i++) {
    const a=i*Math.PI*2/sections;
    const thick=.039-z*.061-(skin ? .011 : row>=12 ? .002 : 0);
    const h=thick*Math.cos(a),w=.842*thick*Math.sin(a);
    const component=(j:0|1|2)=>along[j]*z+radial[j]*h+side[j]*w;
    v.push(sign*(.48022+component(0)),1.07843+component(1),.19063+component(2));
  }
  return new BufferGeometry().setAttribute("position",new Float32BufferAttribute(v,3));
}

it("takes up length only on the decorated wrist, preserving the last facing and the opposite sleeve",()=>{
  const skin=pair(true);
  const plain=pair(),left=pair(),right=pair();
  const p={...bare,leftWrist:9,leftWristSize:3};
  sleeveLength(plain,skin)();
  sleeveLength(left,skin,p)();
  sleeveLength(right,skin,{...bare,rightWrist:9,rightWristSize:3})();
  const a=plain.getAttribute("position"),b=left.getAttribute("position"),c=right.getAttribute("position");
  const offset=sections*axis.length;
  let min=Infinity,max=-Infinity;
  for(let j=0;j<offset;j++) {
    for(let k=0;k<3;k++) {
      assert.equal(a.getComponent(j,k),c.getComponent(j,k));
      assert.equal(a.getComponent(offset+j,k),b.getComponent(offset+j,k));
      assert.equal(b.getComponent(j,k),(k===0 ? -1 : 1)*c.getComponent(offset+j,k));
    }
    const z=(i:number)=>forearmStation(b.getX(i),b.getY(i),b.getZ(i));
    max=Math.max(max,z(j));
    if(j>=sections && j<12*sections) min=Math.min(min,z(j)-z(j-sections));
    if(j>=10*sections) {
      const l=Math.floor(j/sections);
      assert.ok(Math.abs(z(j)-z(11*sections+j%sections)-(axis[l]!-axis[11]!))<2.e-6);
    }
  }
  assert.ok(min>.0008,"sleeve course foldback "+min);
  assert.ok(Math.abs(max+wristRoom(p,0))<2.e-6);
});


it("aligns each band with the moving wrist tangent through flexion and release",()=>{
  const u=-wristStation(9,3);
  for(const bend of [0,.3,.81,1.47,.81,.3,0]) {
    const angle=(x:number)=>{
      const t=(x+.05)/.084;
      return bend*t*t*(3-2*t);
    };
    // Independently differentiate the pivot path over a 2 micron arc.
    const centre=(x:number)=>[x*Math.cos(angle(x)),x*Math.sin(angle(x))] as const;
    const a=centre(u-.000001),b=centre(u+.000001);
    const tangent=Math.atan2(b[1]-a[1],b[0]-a[0])-angle(u);
    const tilt=wristTilt(u,bend);
    assert.ok(Math.abs(tilt)<=Math.abs(tangent)+1.e-9);
    assert.ok(Math.abs(tilt-tangent)<.32*Math.abs(tangent)+1.e-9);
    assert.ok(Math.abs(tilt)<.35);
  }
  assert.equal(Math.abs(wristTilt(-.06,1.472)),0);
});
