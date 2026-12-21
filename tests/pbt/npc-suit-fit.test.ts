import assert from "node:assert/strict";
import { it } from "node:test";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { Group, SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { parseTraining } from "../../apps/web/src/npc/fitness-body.ts";
import { decodeCaptures } from "../../apps/web/src/npc/fitness-capture.ts";
import { forearmStation, radial, side } from "../../apps/web/src/npc/fitness-forearm.ts";
import { parseHead } from "../../apps/web/src/npc/fitness-head.ts";
import { pathFor, posesFor, settlePose } from "../../apps/web/src/npc/fitness-inertia.ts";
import { wristRoom } from "../../apps/web/src/npc/fitness-jewelry-size.ts";
import { bindLook } from "../../apps/web/src/npc/fitness-look.ts";
import { panelContact } from "../../apps/web/src/npc/fitness-sew-surface.ts";
import { weltGrade } from "../../apps/web/src/npc/fitness-sew-welts.ts";
import { Piece } from "../../apps/web/src/npc/fitness-sew-canvas.ts";
import { parseCollection, footwear, daywear, tailoring } from "../../apps/web/src/npc/fitness-wardrobe.ts";
import { makePose } from "../../apps/web/src/npc/pose.ts";
import { castMember, profile, sample } from "../../apps/web/src/npc/roster.ts";

const file=(name:string)=>readFileSync(new URL("../../apps/web/public/npc/"+name,import.meta.url));
const bytes=(name:string)=>Uint8Array.from(gunzipSync(file(name+".bin"))).buffer;
async function jacket() {
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  const clips=decodeCaptures(JSON.parse(gunzipSync(file("motion.bin")).toString()));
  const prop=new Group();
  scene.add(prop);
  const pose=makePose(scene,clips,prop);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(bytes("training")),
    parseHead(bytes("head")),{
      footwear:parseCollection(bytes("footwear"),footwear),
      daywear:parseCollection(bytes("daywear"),daywear),tailoring:parseCollection(bytes("tailoring"),tailoring),
    });
  return {scene,pose,look,mesh:scene.getObjectByName("Upper garment") as SkinnedMesh};
}

function opening(mesh:SkinnedMesh,sign:number,piece:Piece,depth=.15) {
  const g=mesh.geometry,cut=g.getAttribute("panelCut"),p=g.getAttribute("position");
  const a=new Vector3(...radial),b=new Vector3(...side),q=new Vector3();
  const points:{i:number;u:number;x:number;y:number}[]=[];
  for(let i=0;i<p.count;i++) {
    if(Math.round(cut.getW(i))!==piece || sign*p.getX(i)<.32) continue;
    const u=forearmStation(p.getX(i),p.getY(i),p.getZ(i));
    if(u< -depth) continue;
    q.set(sign*p.getX(i)-.48022,p.getY(i)-1.07843,p.getZ(i)-.19063);
    points.push({i,u,x:q.dot(a),y:q.dot(b)});
  }
  const end=Math.max(...points.map(v=>v.u));
  const diameters=(lo:number,hi:number)=>{
    const band=points.filter(q=>q.u>=end-hi && q.u<=end-lo);
    if(!band.length) return [0,0];
    return ["x","y"].map(axis=>{
      const values=band.map(v=>axis==="x" ? v.x : v.y);
      return Math.max(...values)-Math.min(...values);
    });
  };
  return {end,points,rim:diameters(0,.021),above:diameters(.046,.073)};
}

it("tapers the suit to the wrist and shows the turned shirt cuff inside its opening",async()=>{
  const {look,mesh}=await jacket();
  const base={...profile(1,0),top:7,bottom:6,build:1,frame:1,style:0};
  for(const person of [base,{...base,sex:0,build:2,frame:2},{...base,leftWrist:9}]) {
    look.apply(person);
    for(const sign of [1,-1]) {
      const jacket=opening(mesh,sign,Piece.Sleeve),shirt=opening(mesh,sign,Piece.Shirt);
      const retreat=wristRoom(person,sign>0 ? 0 : 1);
      assert.ok(jacket.rim.every((width,i)=>width<jacket.above[i]!+.006),"Flared wrist "+jacket.rim);
      assert.ok(shirt.points.length>50);
      assert.ok(shirt.rim.every((width,i)=>width>.048 && width<jacket.rim[i]!-.003),"Cuff width "+shirt.rim);
      assert.ok(shirt.end>jacket.end+.006 && shirt.end<jacket.end+.019,"Visible cuff length");
      assert.ok(shirt.end<=.005-retreat && shirt.end>-.009-retreat,"Watch clearance");
    }
  }
});

it("keeps the four dinner sleeve buttons below a tapered forearm",async()=>{
  const {look,mesh}=await jacket();
  look.apply({...castMember(6,7,0),top:8,bottom:6,style:0});
  const uv=mesh.geometry.getAttribute("uv");
  for(const sign of [1,-1]) {
    const {points}=opening(mesh,sign,Piece.Sleeve,.23);
    const span=(values:number[])=>Math.max(...values)-Math.min(...values);
    const width=span(points.filter(v=>Math.abs(v.u+.180)<.014).map(v=>v.x));
    assert.ok(width>.106 && width<.126,"Dinner forearm width "+width);
    const buttons=points.filter(v=>uv.getX(v.i)*4-3>.7).map(v=>v.u).sort((a,b)=>a-b);
    const rows=buttons.filter((v,i)=>!i || v-buttons[i-1]!>.00022);
    assert.equal(rows.length,4);
    assert.ok(span(buttons)>.023 && span(buttons)<.031);
  }
});

it("carries each shirt cuff through a curl and restores the cut after a sleeve change",async()=>{
  const {look,mesh,scene,pose}=await jacket();
  const base={...profile(1,0),top:7,bottom:6,build:1,frame:1,style:0};
  look.apply(base);
  const cut=Float32Array.from(mesh.geometry.getAttribute("cutPosition").array);
  const sleeves=[1,-1].map(sign=>({sign,shirt:opening(mesh,sign,Piece.Shirt),coat:opening(mesh,sign,Piece.Sleeve)}));
  const path=pathFor(scene,pose,"curl",0,0,look,0);
  for(const t of [.12,.5]) {
    pose("curl",sample("curl",t),.86);
    settlePose(scene,look,posesFor(path),t);
    scene.updateMatrixWorld(true);
    look.move(t,"curl",-1,path,3.2);
    scene.updateMatrixWorld(true);
    const inverse=mesh.matrixWorld.clone().invert();
    for(const {sign,shirt,coat} of sleeves) {
      const name=sign>0 ? "Left" : "Right";
      const joint=(part:string)=>mesh.skeleton.bones.find(b=>b.name===name+part)!
        .getWorldPosition(new Vector3()).applyMatrix4(inverse);
      const wrist=joint("Hand"),axis=joint("ForeArm").sub(wrist).normalize(),q=new Vector3();
      const end=(piece:typeof shirt)=>{
        const row=piece.points.filter(v=>v.u>=piece.end-.004);
        return row.reduce((sum,v)=>sum+mesh.getVertexPosition(v.i,q).sub(wrist).dot(axis),0)/row.length;
      };
      const lip=end(shirt),show=end(coat)-lip;
      assert.ok(Math.abs(lip)<.015,"Cuff detached from "+name+" wrist "+lip);
      assert.ok(show>.004 && show<.021,"Shirt reveal during curl "+show);
    }
  }
  look.apply({...base,sleeveShape:5});
  assert.equal(opening(mesh,1,Piece.Shirt).points.length,0);
  look.apply(base);
  const restored=mesh.geometry.getAttribute("cutPosition").array;
  assert.ok(cut.length===restored.length && cut.every((x,i)=>x===restored[i]));
});

it("rolls the lapel over the coat front without a step across the chest",async()=>{
  const {look,mesh}=await jacket();
  for(const [top,build] of [[7,1],[8,2]] as const) {
    look.apply({...profile(1,0),top,bottom:6,build,frame:1,style:0});
    const g=mesh.geometry,p=g.getAttribute("cutPosition"),panel=g.getAttribute("panelCut");
    const patch=(piece:Piece)=>panelContact(g,p,1.18,1.43,.19,i=>Math.round(panel.getW(i))===piece);
    const facing=patch(Piece.Facing),shell=patch(Piece.Shell);
    const q=new Vector3(),forward=new Vector3(0,0,1);
    for(const sign of [-1,1]) {
      const width=(y:number)=>{
        for(let x=.13;x>.025;x-=.0005) if(facing(q.set(sign*x,y,.18),forward)) return x;
        throw Error("Missing lapel at "+y);
      };
      const edge=width(1.29);
      const step=Math.abs(edge-(width(1.27)+width(1.31))*.5);
      assert.ok(step<.0035,"Lapel step "+step+" on cut "+top);
      for(const y of [1.291,1.31,1.329]) {
        q.set(sign*(width(y)-.005),y,.18);
        const outer=facing(q,forward),inner=shell(q,forward);
        assert.ok(outer && inner);
        const gap=outer.point.z-inner.point.z;
        assert.ok(gap>.001 && gap<.012,"Lapel clearance "+gap);
      }
    }
  }
});

it("locates the dinner pockets on the sewn jets and below the pocket square",async()=>{
  const {look,mesh}=await jacket();
  for(const sex of [0,1]) {
    look.apply({...profile(1,0),sex,top:8,bottom:6,build:2,frame:1,style:0});
    const g=mesh.geometry,p=g.getAttribute("cutPosition"),uv=g.getAttribute("uv");
    const frames=weltGrade(g);
    assert.equal(frames?.length,3);
    for(const [row,f] of frames!.entries()) {
      const points:number[]=[];
      for(let i=0;i<p.count;i++) {
        const u=uv.getX(i)*4-3,v=uv.getY(i)*3;
        if(u<.17 || u>.31 || v<.378 || v>.43 || (p.getX(i)<0)!==(row===0)) continue;
        if((p.getY(i)>1.16)===(row===2)) points.push(i);
      }
      assert.ok(points.length>100);
      const mean=(value:(i:number)=>number)=>points.reduce((sum,i)=>sum+value(i),0)/points.length;
      assert.ok(Math.abs(mean(i=>p.getY(i))-Math.abs(f.w))<.004,"Second pocket at another height");
      assert.ok(Math.abs(mean(i=>Math.atan2(Math.abs(p.getX(i)),p.getZ(i)-.027))-f.x)<.064,
        "Pocket and jet are offset");
    }
  }
});
