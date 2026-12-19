import assert from "node:assert/strict";
import { readFile,writeFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { registration } from "../apps/web/src/npc/fitness-rig.ts";

// Run with node --import tsx. Bake a CC BY-SA 4.0 derivative of the
// credited lower-limb atlas. No image decoding needed for the bind skeleton.
Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
const base=new URL("../apps/web/public/npc/",import.meta.url);
async function load(file) {
  const data=await readFile(new URL(file,base));
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file.endsWith(".bin")?gunzipSync(data):data).buffer,"");
  scene.updateMatrixWorld(true);
  return scene;
}
const rig=await load("athlete.glb");
const suit=rig.getObjectsByProperty("isSkinnedMesh",true).find(m=>m.material.name.includes("casualsuit"));
const p=suit.geometry.getAttribute("position");
const layers=[/Vastus|Rectus femoris/i,/Biceps femoris|Semitendinosus|Semimembranosus/i,/Gastrocnemius|Soleus/i];
const cloud=layers.map(()=>[]);
const point=new Vector3();
const atlas=await load("legs.bin");
for(const node of atlas.children) {
  if(node.userData.kind!=="muscle") continue;
  const samples=cloud[layers.findIndex(re=>re.test(node.userData.source_name))];
  if(!samples) continue;
  const leg=registration(suit.skeleton,node.name.endsWith("_r")?"Right":"Left");
  const pos=node.geometry.getAttribute("position");
  for(let i=0;i<pos.count;i++) {
    point.fromBufferAttribute(pos,i).applyMatrix4(node.matrixWorld);
    samples.push(leg.map(point).clone());
  }
}
const weights=new Uint8Array(p.count*3);
for(const [k,samples] of cloud.entries()) {
  assert.ok(samples.length>100);
  for(let i=0;i<p.count;i++) {
    point.fromBufferAttribute(p,i);
    if(point.y<.13 || point.y>.91) continue;
    let distance=Infinity;
    for(const sample of samples) distance=Math.min(distance,sample.distanceToSquared(point));
    weights[i*3+k]=Math.round(255*Math.exp(-distance/.0018));
  }
}
await writeFile(new URL("contours.bin",base),weights);
