import assert from "node:assert/strict";
import { it } from "node:test";
import { Group, Matrix4, Mesh, SphereGeometry, Vector3, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from "three";
import { hatCuts, headwear, hatOption, hatHeight, hatWidth, hatRoom, openCrown } from "../../apps/web/src/npc/fitness-headwear.ts";
import { hatFinish } from "../../apps/web/src/npc/fitness-headwear-finish.ts";
import { hatFrame, hatPressure, hatSeat } from "../../apps/web/src/npc/fitness-headwear-fit.ts";
import { ribbonMotion } from "../../apps/web/src/npc/fitness-headwear-sway.ts";
import { hatPart } from "../../apps/web/src/npc/fitness-headwear-pattern.ts";
import { fittedHat, millinery } from "../../apps/web/src/npc/fitness-headwear-runtime.ts";
import { scalpCenter, scalpGrid } from "../../apps/web/src/npc/fitness-follicles.ts";
import { comb, crownAllowance } from "../../apps/web/src/npc/fitness-locks.ts";
import { profile, traits } from "../../apps/web/src/npc/roster.ts";

const grid=scalpGrid(new SphereGeometry(1,64,48).scale(.079,.1,.104).translate(...scalpCenter.toArray()));
const base={...profile(0,0),face:3,age:1,length:0,density:0};
const all=["headwear","hatColor","hatAccent","hatMaterial","hatFit","hatBrim","hatTrim","hatScale"] as const;

it("retains the uncovered look and hides the brim controls when no brim is present",()=>{
  for(const key of all) {
    assert.equal(base[key],0);
    assert.ok(traits[key].length>3);
    assert.equal(hatOption(key,base),key==="headwear");
    assert.ok(!hatOption(key,{...base,surface:1}));
  }
  assert.deepEqual(headwear.slice(1),hatCuts.slice(0,headwear.length-1));
  assert.ok(hatOption("hatBrim",{...base,headwear:1}));
  assert.ok(!hatOption("hatBrim",{...base,headwear:3}));
  assert.equal(hatHeight(base),0);
  assert.equal(hatCuts.length,34);
  for(let head=1;head<=34;head++) assert.equal(hatOption("hatScale",{...base,headwear:head}),head>=29);
});

it("fits all cut panels around the skull in both coarse and tilted views",()=>{
  const q=new Vector3();
  for(let head=1;head<headwear.length;head++) for(const fit of head>=29 ? [0,1,2,3,4] : [0,3]) {
    const p={...base,headwear:head,hatFit:fit,hatScale:head>=29?fit:0,hatTrim:fit ? head%8 : 0};
    const geo=fittedHat(grid,p,fit ? 1 : 0);
    const pos=geo.getAttribute("position"),n=geo.getAttribute("normal"),chart=geo.getAttribute("hatChart");
    assert.ok(pos.count>279 && pos.count<70000,headwear[head]+" "+pos.count);
    let count=0,out=Infinity,peak=-Infinity;
    let height=0,front=0,left=0,right=0;
    for(let i=0;i<pos.count;i++) {
      q.fromBufferAttribute(pos,i).sub(scalpCenter);
      assert.ok(Number.isFinite(q.x+q.y+q.z+chart.getX(i)+chart.getY(i)+n.getX(i)+n.getY(i)+n.getZ(i)));
      assert.ok(q.length()<.347,headwear[head]+" "+q.length());
      height=Math.max(height,q.y-.1);
      front=Math.max(front,q.z-.104);
      left=Math.max(left,-q.x);
      right=Math.max(right,q.x);
      if(chart.getZ(i)===hatPart.crown) {
        const r=Math.hypot(q.x/.079,q.y/.1,q.z/.104);
        out=Math.min(out,r);
        peak=Math.max(peak,q.y);
        count++;
      }
    }
    if(!openCrown(head)) {
      assert.ok(count>100 && peak>.102);
      assert.ok(out>1.009,headwear[head]+" normalized radius "+out);
    }
    assert.ok(hatWidth(p)+.001>=left+right,headwear[head]+" width "+(left+right));
    assert.ok(hatHeight(p)+.001>=height,headwear[head]+" height "+height);
    assert.ok(crownAllowance(p)+.002>=Math.max(front,hatHeight(p)),headwear[head]+" front "+front);
    assert.ok(hatRoom(p)>=hatHeight(p));
    geo.dispose();
  }
});

it("holds the same seat through a cap change and reuses the cut on recolouring",()=>{
  const p={...base,headwear:1,hatFit:3},plane=hatSeat(p);
  const f=hatFrame(grid,p);
  const parent=new Group(),dress=millinery(parent);
  dress(grid,p,1,"skull");
  const mesh=parent.getObjectByName("Headwear") as Mesh;
  const first=mesh.geometry;
  dress(grid,{...p,hatColor:7,hatMaterial:6,hatAccent:3},1,"skull");
  assert.equal(mesh.geometry,first);
  dress(grid,{...p,hatBrim:2},1,"skull");
  assert.notEqual(mesh.geometry,first);
  dress(grid,base,1,"skull");
  assert.equal(mesh.visible,false);
  dress(grid,p,1,"skull");
  assert.ok(mesh.visible && parent.children.length===1);
  assert.deepEqual(mesh.geometry.getAttribute("position").array,first.getAttribute("position").array);
  for(let i=0;i<64;i++) {
    const q=f.rim(i*Math.PI/32).multiplyScalar(.001).add(scalpCenter);
    assert.ok(Math.abs(q.x*plane.x+q.y+q.z*plane.z+plane.w)<1.e-6);
  }
});

it("compresses loft inside a hat and lowers the tie without moving loose tips",()=>{
  for(const style of [0,2,18,21,28]) {
    const p={...base,sex:0,headwear:1,style};
    const shape=comb(grid,p,0);
    const seat=hatSeat(p);
    const height=(q:Vector3)=>q.x*seat.x+q.y+q.z*seat.z+seat.w;
    const loose=shape.locks.map(lock=>lock.rest.at(-1)!.clone());
    const {band}=hatPressure(shape,grid,p);
    assert.equal(band,0);
    let under=0,above=0;
    const d=new Vector3();
    shape.locks.forEach((lock,i)=>{
      if(lock.kind==="tail") assert.ok(height(lock.rest[0]!)<-.007);
      const free=lock.kind==="fall" || lock.kind==="fringe" || lock.kind==="curl" ? -.088 : -.032;
      if(height(loose[i]!)<free) {
        assert.deepEqual(lock.rest.at(-1),loose[i]);
        under++;
      }
      for(const point of lock.rest) {
        if(height(point)<.003) continue;
        d.subVectors(point,scalpCenter);
        const r=d.length(),a=Math.atan2(d.x,d.z),b=Math.acos(d.y/r);
        assert.ok(r-grid(a,b).distanceTo(scalpCenter)<.00271,lock.kind+" "+style);
        above++;
      }
    });
    assert.ok(above>40 && under>0);
  }
});

it("deforms loose cloth identically in light and shadow and restores a scrubbed pose",()=>{
  const cloth=hatFinish();
  const shaders=[cloth.material,cloth.depth].map(m=>{
    const shader={uniforms:{},vertexShader:"#include <begin_vertex>",fragmentShader:""} as unknown as WebGLProgramParametersWithUniforms;
    m.onBeforeCompile(shader,{} as WebGLRenderer);
    assert.ok(shader.vertexShader.includes("hatTail(transformed)"));
    return shader;
  });
  const [color,shadow]=shaders.map(s=>s.uniforms.hatFall!.value as Vector3);
  assert.equal(color,shadow);
  const turn=new Matrix4().makeRotationZ(.64);
  cloth.move(turn,.165,0,[]);
  const tilt=color!.clone();
  assert.ok(tilt.length()>.015);
  const hit={age:.086,phase:.317,velocity:new Vector3(1.5,0,0)};
  cloth.move(turn,.165,0,[hit]);
  const motion=tilt.distanceTo(color!);
  assert.ok(motion>.003);
  cloth.move(turn,.165,0,[{...hit,target:6}]);
  assert.ok(tilt.distanceTo(color!)<motion*.1);
  cloth.move(turn,.165,3,[hit]);
  const moving=color!.clone();
  cloth.move(new Matrix4(),.719,-3,[]);
  cloth.move(turn,.165,3,[hit]);
  assert.deepEqual(color,moving);
  cloth.move(new Matrix4(),0,0,[]);
  assert.equal(color!.lengthSq(),0);
});

it("carries the pulled roots over the crown, even when a helmet lowers the tie below the ears",()=>{
  for(const headwear of [1,13,23,24]) {
    const p={...base,headwear,style:2,sex:0};
    const shape=comb(grid,p,1);
    hatPressure(shape,grid,p);
    let count=0;
    for(const {kind,rest} of shape.locks) {
      if(kind!=="sweep") continue;
      for(const q of rest) if(q.z>scalpCenter.z+.043 && Math.abs(q.x)<.052) {
        assert.ok(q.y>1.648,headwear+" forehead "+q.y);
        count++;
      }
    }
    assert.ok(count>300);
  }
});

it("keeps the additional tresses rooted for all roll sizes and both rigs",()=>{
  const count=comb(grid,{...base,style:7},1).locks.length;
  for(const sex of [0,1]) for(const headwear of [31,33]) {
    const spans=[];
    for(const hatScale of [1,4]) {
      const p={...base,sex,style:7,headwear,hatScale};
      const shape=comb(grid,p,1);
      assert.ok(shape.locks.length>count+110);
      let low=0,high=0;
      for(const {kind,rest} of shape.locks) {
        if(kind!=="knot") continue;
        const {x,y,z}=rest[0]!.clone().sub(scalpCenter);
        assert.ok(Math.abs(Math.hypot(x/.079,y/.1,z/.104)-1)<.069);
        for(const q of rest) {
          low=Math.min(low,q.x);
          high=Math.max(high,q.x);
        }
      }
      spans.push(high-low);
      assert.ok(high-low<hatWidth(p));
    }
    assert.ok(spans[1]!>spans[0]!+.031);
  }
});

it("advances loose hat ties through an interrupted clip and replays the same phase",()=>{
  const path=(phase:number)=>({
    distance:.46,indices:new Map([["Head",0]]),
    frames:Array.from({length:36},(_,i)=>{
      const f=phase+Math.PI*i/18;
      const head=new Matrix4().makeRotationZ(.29*Math.sin(f));
      head.setPosition(.1*Math.cos(f),.018*Math.sin(f),0);
      return [head];
    })
  });
  const a=path(0),b=path(1.73),q=new Vector3();
  for(const hat of [13,21,22]) {
    const move=ribbonMotion();
    move(q,hat,6,a,2,1,.401,[]);
    const out=q.clone();
    assert.ok(out.length()>.002);
    const change={amount:0,age:0,phase:.401,start:.401,path:a,duration:2,from:[]};
    move(q,hat,6,b,1.473,1,.359,[],change);
    assert.ok(q.distanceTo(out)<1e-12);
    move(q,hat,6,b,1.473,1,.359,[]);
    const end=q.clone();
    assert.ok(end.distanceTo(out)>.00053);
    move(q,hat,6,b,1.473,1,.991,[]);
    move(q,hat,6,b,1.473,1,.359,[]);
    assert.deepEqual(q,end);
    move(q,hat,6,a,2,1,.401,[]);
    assert.deepEqual(q,out);
  }
});
