import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { gunzipSync } from "node:zlib";
import fc from "fast-check";
import { Bone, BufferGeometry, Float32BufferAttribute, Skeleton, Uint16BufferAttribute } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { parseTraining } from "../../apps/web/src/npc/fitness-body.ts";
import { parseHead } from "../../apps/web/src/npc/fitness-head.ts";
import { poseLink, readPose } from "../../apps/web/src/npc/fitness-link.ts";
import { bindLook } from "../../apps/web/src/npc/fitness-look.ts";
import { fitOption, fitOptions, gradeEase } from "../../apps/web/src/npc/fitness-size.ts";
import { daywear, footwear, parseCollection, tailoring } from "../../apps/web/src/npc/fitness-wardrobe.ts";
import { makePose } from "../../apps/web/src/npc/pose.ts";
import { costumeOption } from "../../apps/web/src/npc/fitness-costume-book.ts";
import { alternatives, dress, profile, traits, type Profile } from "../../apps/web/src/npc/roster.ts";

const base={...profile(0,0),sex:0,stature:1,build:1,frame:1,top:0,bottom:0};
const axes=["chestEase","waistEase","hipEase"] as const;
it("compares the same wearer in three sizes and preserves their choice of support",()=>{
  for(const name of ["Puff-sleeve dress","Pleated midi"]) {
    const p=dress({...base,bra:2,waistEase:5,hipEase:6,chestEase:1},name);
    assert.equal(p.bra,2);
    assert.deepEqual(axes.map(k=>p[k]),[0,0,0]);
    const options=alternatives(p,"sizing");
    assert.deepEqual(options.map(q=>q.name),["−4 cm","By cut","+4 cm"]);
    assert.deepEqual(options.map(q=>q.profile),[1,0,4].map(size=>({
      ...p,chestEase:size,waistEase:size,hipEase:size,
    })));
  }
  const tee={...base,hipEase:7};
  assert.deepEqual(alternatives(tee,"sizing").map(q=>q.profile.hipEase),[7,7,7]);
  assert.deepEqual(alternatives({...tee,top:2},"sizing"),[]);
  assert.deepEqual(alternatives({...base,surface:1},"sizing"),[]);
});

it("exposes the contrasting sleeve color on a bodice even with no waistband or edge trim",()=>{
  const p=dress(base,"Puff-sleeve dress");
  assert.ok(costumeOption("costumeAccent",p));
  assert.ok(costumeOption("costumeAccent",{...p,costumeAccent:22}));
  assert.equal(costumeOption("costumeDetail",p),false);
  assert.equal(costumeOption("costumeAccent",{...p,top:0}),false);
  assert.equal(costumeOption("costumeAccent",{...p,surface:1}),false);
});

it("round-trips room at each landmark and rejects a malformed size group as a unit",()=>{
  const step=fc.integer({min:0,max:fitOptions.chestEase.length-1});
  fc.assert(fc.property(step,step,step,(chestEase,waistEase,hipEase)=>{
    const p={...base,chestEase,waistEase,hipEase};
    const params=poseLink("one",0,0,0,p,.2,0);
    assert.equal(params.get("e1")?.length,3);
    assert.deepEqual(readPose("#"+params)!.profile,p);
    params.set("waistEase","0");
    assert.deepEqual(readPose("#"+params)!.profile,{...p,waistEase:0});
  }));
  for(const bad of ["14","1111","1z2","8!1","-12"]) {
    const p=readPose("#view=one&set=0&e1="+encodeURIComponent(bad))!.profile;
    assert.deepEqual(axes.map(k=>p[k]),[0,0,0]);
  }
});

it("sizes only visible cuts, keeping the leggings fixed where a tee overlaps the waistband",()=>{
  const offered=(p:Profile)=>axes.map(k=>fitOption(k,p));
  assert.deepEqual(offered(base),[true,true,false]);
  assert.deepEqual(offered({...base,top:2,bottom:5}),[false,true,true]);
  assert.deepEqual(offered({...base,top:2,bottom:2}),[false,false,false]);
  assert.deepEqual(offered({...base,top:16,bottom:2}),[true,true,true]);
  assert.deepEqual(offered({...base,surface:1}),[false,false,false]);
  const g=new BufferGeometry();
  const points=new Float32BufferAttribute([.145,1.01,.025,.142,1.01,.025],3);
  g.setAttribute("position",points);
  g.setAttribute("uv",new Float32BufferAttribute([.25,.22,.25,.65],2));
  g.setAttribute("skinWeight",new Float32BufferAttribute([1,0,0,0,1,0,0,0],4));
  g.setAttribute("skinIndex",new Uint16BufferAttribute(new Uint16Array(8),4));
  const before=points.clone();
  const skeleton=new Skeleton([new Bone()]);
  assert.equal(gradeEase(g,g,skeleton,{...base,waistEase:6}),true);
  assert.ok(points.getX(0)>before.getX(0)+.01);
  assert.equal(points.getX(1),before.getX(1));
});

async function fitReader() {
  const file=(name:string)=>readFileSync(new URL("../../apps/web/public/npc/"+name,import.meta.url));
  const bytes=(name:string)=>Uint8Array.from(gunzipSync(file(name+".bin"))).buffer;
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  makePose(scene);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(bytes("training")),parseHead(bytes("head")),{
    tailoring:parseCollection(bytes("tailoring"),tailoring),daywear:parseCollection(bytes("daywear"),daywear),
    footwear:parseCollection(bytes("footwear"),footwear),
  });
  return (p:Profile)=>{
    look.apply(p);
    return look.measure(p);
  };
}

it("follows the exposed back when measuring room on an open bodice",async()=>{
  const read=await fitReader();
  for(const name of ["Halter dress","High-low dress","Floral dress","Shift dress"]) {
    const wearer=name==="High-low dress" ? {...dress(base,"Halter dress"),top:traits.top.indexOf(name)} : dress(base,name);
    assert.equal(traits.top[wearer.top],name);
    const bust=alternatives(wearer,"sizing").map(({profile})=>read(profile)[0]!);
    assert.ok(bust.every(row=>row.site==="Bust" && row.body===bust[1]!.body && row.height===bust[1]!.height));
    const room=bust.map(row=>Math.round((row.worn!-row.body)*1000));
    assert.ok(room[0]!>0 && room[0]!<room[1]! && room[1]!<room[2]!,name+" (mm) "+room.join(", "));
    const open=name==="Halter dress" || name==="High-low dress";
    assert.ok(Math.abs(room[1]!-(open ? 31 : 73))<=1,name+" neutral (mm) "+room[1]);
  }
});

it("measures independent changes on a bodice and pleats and restores the original cut",async()=>{
  const read=await fitReader();
  const set={...base,top:43,bottom:25,legLength:1,sleeveVolume:2};
  const start=read(set);
  assert.deepEqual(start.map(x=>x.site),["Bust","Waist","Hips"]);
  for(const [slot,key] of axes.entries()) {
    const rows=read({...set,[key]:4});
    for(const [i,row] of rows.entries()) {
      const neutral=start[i]!;
      assert.equal(row.body,neutral.body);
      assert.equal(row.height,neutral.height);
      const gain=row.worn!-neutral.worn!;
      assert.ok(i===slot ? gain>.028 && gain<.047 : Math.abs(gain)<.002,
        [key,row.site,"change (mm)",gain*1000].join(" "));
    }
  }
  const close=read({...set,chestEase:1,waistEase:1,hipEase:1});
  for(const [i,row] of close.entries()) {
    assert.ok(row.worn!>=row.body && row.worn!<start[i]!.worn!);
  }
  assert.deepEqual(read(set),start);
  const tee=read(base);
  assert.ok(tee[0]!.worn!>tee[0]!.body);
  assert.equal(tee[2]!.worn,undefined);
  const trousers=read({...base,sex:1,top:2,bottom:5,hipEase:4});
  assert.equal(trousers[0]!.site,"Chest");
  assert.equal(trousers[0]!.worn,undefined);
  assert.ok(trousers[2]!.worn!>trousers[2]!.body);
  assert.deepEqual(read(set),start);
});
