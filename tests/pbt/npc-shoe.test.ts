import assert from "node:assert/strict";
import { it } from "node:test";
import { Bone, BufferGeometry, Float32BufferAttribute, Skeleton, Vector3, Vector4, type WebGLProgramParametersWithUniforms } from "three";
import { atlasShoes, bootCut, madeShoes, shoes, shoeOption } from "../../apps/web/src/npc/fitness-shoes.ts";
import { raisedCut, sandalCut } from "../../apps/web/src/npc/fitness-footwear.ts";
import { makePair } from "../../apps/web/src/npc/fitness-sole-factory.ts";
import { heelSeat } from "../../apps/web/src/npc/fitness-foot-seat.ts";
import { pumpOpening } from "../../apps/web/src/npc/fitness-sole-pump.ts";
import { shoeLast, seatFoot } from "../../apps/web/src/npc/fitness-sole-last.ts";
import { shoeDyes } from "../../apps/web/src/npc/fitness-sole-light.ts";
import { profile, traits } from "../../apps/web/src/npc/roster.ts";

const rig=new Skeleton(["Left","Right"].flatMap(side=>["Leg","Foot","ToeBase"].map(joint=>{
  const b=new Bone();
  b.name=side+joint;
  return b;
})));
const base=profile(0,0);
const settings=["shoeColor","shoeAccent","soleColor","soleStyle","shoeMaterial","lacing","heelHeight"] as const;

it("retains saved pairs and exposes only controls used by each shoe",()=>{
  assert.deepEqual(shoes.slice(0,7),["Barefoot","Trainers","Court shoes","Oxfords","Leather shoes","Ankle boots","Flats"]);
  assert.deepEqual(shoes.slice(atlasShoes.length+1),madeShoes);
  assert.equal(shoes.length,40);
  assert.deepEqual(traits.footwear,shoes);
  assert.equal(new Set(shoes).size,shoes.length);
  for(const key of settings) {
    assert.equal(base[key],0);
    assert.ok(traits[key].length>3);
    assert.ok(!shoeOption(key,{...base,footwear:0}));
    assert.ok(!shoeOption(key,{...base,footwear:7,surface:1}));
  }
  for(let footwear=1;footwear<shoes.length;footwear++) {
    const p={...base,footwear};
    assert.ok(shoeOption("shoeColor",p) && shoeOption("soleColor",p));
    assert.equal(shoeOption("heelHeight",p),(footwear>=27 && footwear<=31) || footwear===39);
    assert.equal(shoeOption("soleStyle",p),footwear>=7 && !raisedCut(footwear));
  }
});

it("restores atlas colours without colouring the sock or fitting another last",()=>{
  const colors=shoeDyes();
  const shader={uniforms:{},fragmentShader:""} as unknown as WebGLProgramParametersWithUniforms;
  colors.shader(shader);
  const upper=shader.uniforms.upperTint!.value as Vector4,sole=shader.uniforms.soleTint!.value as Vector4;
  colors.apply({...base,shoeColor:16,soleColor:8});
  assert.ok(upper.z>upper.x && sole.x>sole.z && upper.w && sole.w);
  colors.apply(base);
  assert.ok(!upper.w && !sole.w);
});

it("plants the two ends of every sole on both rigs with finite weights",()=>{
  for(const sex of [0,1]) for(let footwear=7;footwear<shoes.length;footwear++) {
    const p={...base,sex,footwear};
    const {geometry:g,mask}=makePair(rig,p);
    const rest=shoeLast(p);
    const pos=g.getAttribute("position"),normal=g.getAttribute("normal"),chart=g.getAttribute("lastChart");
    const skin=g.getAttribute("skinWeight");
    const count=pos.count/2;
    assert.ok(Number.isInteger(count) && count>1000 && count<50000);
    assert.equal(mask<.001,sandalCut(footwear));
    if(raisedCut(footwear)) assert.ok(mask>0 && mask<.01);
    if(bootCut(footwear)) assert.ok(mask>.1);
    const ids=new Set<number>();
    let heel=Infinity,ball=Infinity,points=0,unlit=0,highest=0;
    for(let i=0;i<count;i++) {
      const z=pos.getZ(i)*1000,y=pos.getY(i)*1000;
      const depth=y+rest.rise;
      const weight=skin.getX(i)+skin.getY(i)+skin.getZ(i);
      ids.add(chart.getZ(i));
      assert.ok(Math.abs(weight-1)<2.e-6 && Number.isFinite(y+z+chart.getX(i)+chart.getY(i)));
      assert.ok(pos.getX(i)>.069 && pos.getX(i)===-pos.getX(i+count));
      const strength=normal.getX(i)**2+normal.getY(i)**2+normal.getZ(i)**2;
      assert.ok(Number.isFinite(strength));
      if(strength<.5) unlit++;
      if(depth<.15) points++;
      if(z<36) heel=Math.min(heel,depth);
      if(z>90) ball=Math.min(ball,depth);
      highest=Math.max(highest,y);
    }
    assert.ok(unlit<2,"Degenerate ring in "+shoes[footwear]);
    assert.ok(Math.abs(heel)<.15 && Math.abs(ball)<.15 && points>35,shoes[footwear]+" "+heel+" "+ball);
    assert.ok(ids.size>=5 && highest>mask*1000);
    g.dispose();
  }
});

it("keeps pattern width independent of the ground clearance and heel grade",()=>{
  for(const footwear of [7,8,9,10,11]) for(const soleStyle of [1,2,3]) {
    const p={...base,footwear,soleStyle};
    const a=shoeLast(p),b=shoeLast({...p,soleStyle:0});
    assert.equal(a.width(131),b.width(131));
    assert.ok(soleStyle===1 ? a.rise<b.rise : a.rise>b.rise);
    const {geometry:g}=makePair(rig,p);
    const pos=g.getAttribute("position");
    let low=Infinity;
    for(let i=0;i<pos.count;i++) low=Math.min(low,pos.getY(i));
    assert.ok(Math.abs(low*1000+a.rise)<.1);
    g.dispose();
  }
});

it("pitches the arch while the ankle stays joined and the ball stays level",()=>{
  for(const sex of [0,1]) for(const footwear of [27,28,29,30,31,39]) {
    for(const [i,rise] of [35,55,75,95].entries()) {
      const last=shoeLast({...base,sex,footwear,heelHeight:i+1});
      assert.equal(last.rise,rise);
      const {drop,plate}=last;
      const ankle=new Vector3(7,111,17);
      assert.deepEqual(seatFoot(ankle.clone(),drop),ankle);
      assert.equal(seatFoot(new Vector3(5,-rise,0),drop).y,-rise);
      assert.equal(seatFoot(new Vector3(-2,-plate,148),drop).y,-rise);
      let prior=seatFoot(new Vector3(4,2,-16),drop);
      for(let z=-15;z<=196;z++) {
        const pt=seatFoot(new Vector3(4,2,z),drop);
        assert.ok(pt.z>prior.z && pt.y<=prior.y);
        assert.ok(pt.y>=2-drop && pt.y<=2);
        prior=pt;
      }
    }
  }
});

it("holds the skin inside the graded vamp and heel even for the wider foot",()=>{
  for(const sex of [0,1]) for(const footwear of [27,28,29,30,33,34]) {
    const last=shoeLast({...base,footwear,sex,heelHeight:4});
    const edge=pumpOpening(last);
    const points=[edge[1]!,edge[19]!,edge[39]!,edge[56]!,edge[74]!,edge[92]!];
    const rest=new Float32BufferAttribute(points.flatMap(v=>[
      .196+.001*(4.1+1.154*(v.x-4.1)),.001*v.y,.001*(53+1.154*(v.z-53))
    ]),3);
    const g=new BufferGeometry();
    g.setAttribute("position",rest.clone());
    g.setAttribute("headRest",rest);
    heelSeat(g,()=>true)(last.drop,last);
    const pos=g.getAttribute("position");
    points.forEach((pt,i)=>{
      const ref=seatFoot(pt.clone(),last.drop);
      const delta=(v:Vector3)=>Math.hypot(v.x-4.1,v.z-53);
      const p=new Vector3(1000*pos.getX(i)-196,1000*pos.getY(i),1000*pos.getZ(i));
      assert.ok(delta(p)<delta(ref),shoes[footwear]+" "+sex+" point "+i);
    });
  }
});

it("fits the tall shafts above the hidden cuff and keeps the wrap around the ankle",()=>{
  for(const sex of [0,1]) {
    for(const footwear of [37,38]) {
      const p={...base,sex,footwear};
      const last=shoeLast(p);
      const {geometry:g,mask}=makePair(rig,p);
      assert.ok(bootCut(footwear) && !raisedCut(footwear));
      const pos=g.getAttribute("position"),skin=g.getAttribute("skinWeight");
      let high=0,width=0;
      for(let i=0;i<pos.count/2;i++) {
        const h=pos.getY(i);
        high=Math.max(high,h);
        if(h<mask) continue;
        assert.ok(skin.getZ(i)>.983);
        width=Math.max(width,pos.getX(i)-.196);
      }
      assert.ok(high>last.shaft*.001 && high<last.shaft*.001+.038);
      assert.ok(high>mask+.026 && width>.05);
      g.dispose();
    }
    const {geometry:g,mask}=makePair(rig,{...base,sex,footwear:39,heelHeight:4});
    assert.ok(mask>0 && mask<.001);
    const p=g.getAttribute("position");
    let n=0;
    for(let i=0;i<p.count/2;i++) {
      const h=p.getY(i);
      if(h<.114) continue;
      const x=p.getX(i)-.194+.074*(h-.114);
      const z=p.getZ(i)-.021;
      const r=Math.hypot(x,z);
      assert.ok(r>.025 && r<.058);
      n++;
    }
    assert.ok(n>1700);
    g.dispose();
  }
});
