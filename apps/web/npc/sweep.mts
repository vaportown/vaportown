import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { rigStance, athlete, clasp, stretch, scanMotions } from "../src/npc/stance.ts";
import { makePose } from "../src/npc/pose.ts";

// Decode geometry without allocating the 4K texture on the test host.
Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
for (const id of [athlete,clasp,stretch,"athlete"]) {
  const data = await readFile(new URL(`../public/npc/${id}.glb`,import.meta.url));
  const {scene} = await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer,"");
  const scan = id!=="athlete";
  const rig = scan ? rigStance(scene,new Vector3(),id) : undefined;
  const pose = scan ? undefined : makePose(scene);
  const layers = scene.getObjectsByProperty("isSkinnedMesh",true) as SkinnedMesh[];
  const vertices = layers.map(mesh => {
    const position=mesh.geometry.getAttribute("position");
    const seams = new Map<string,number>();
    const samples = [];
    for(let i=0;i<position.count;i++) {
      const key=[position.getX(i),position.getY(i),position.getZ(i)].join(",");
      const peer=seams.get(key);
      if(peer===undefined) seams.set(key,i);
      if(position.getY(i)<.19 || peer!==undefined) samples.push({i,peer});
    }
    return {mesh,samples};
  });
  for (const motion of scan ? scanMotions(id) :
    ["walk","squat","heels","hero","table","cat","calf","pulse","chair","raise","curl"]) {
    let floor=Infinity, seam=0, gap=0;
    const p=new Vector3(), q=new Vector3();
    for (let frame=0;frame<=32;frame++) {
      const t=frame/32;
      rig?.update(t,motion);
      pose?.(motion,t*({raise:130,curl:115,squat:85}[motion]??100));
      let lowest=Infinity;
      for (const {mesh,samples} of vertices) {
        for (const {i,peer} of samples) {
          mesh.getVertexPosition(i,p).applyMatrix4(mesh.matrixWorld);
          lowest=Math.min(lowest,p.y);
          if(peer!==undefined) seam=Math.max(seam,p.distanceTo(mesh.getVertexPosition(peer,q).applyMatrix4(mesh.matrixWorld)));
        }
      }
      gap=Math.max(gap,lowest);
      floor=Math.min(floor,lowest);
    }
    console.log(id,motion,"lowest sampled vertex mm",(floor*1000).toFixed(2),"split mm",(seam*1000).toFixed(2));
    assert.ok(seam<.0001 && floor>=-.003 && gap<.004, `${motion}: floor ${floor}, gap ${gap}, split ${seam}`);
  }
  rig?.dispose();
}
