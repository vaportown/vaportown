// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { unzipSync } from "fflate";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { bodyReference } from "./world/body.mjs";

export const output=new URL("../apps/web/public/npc/",import.meta.url);
export const revision="232321450cb8f1090efb30dd70465c6749dc94d6";
export const mpfbHash="d1f46f86b23b30cbbf7131773d0d849148491aa1a9ab5b09502a4c928aba7f12";
export const systemHash="b542127a8e25547c7c29c19f2d1d2adb9a664c80396ecd694095dbc8028a0107";

export function archive(path,hash,include) {
  const zip=readFileSync(path);
  assert.equal(createHash("sha256").update(zip).digest("hex"),hash,path);
  return unzipSync(zip,{filter:entry=>include(entry.name)});
}

export async function reference(folder) {
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const glb=readFileSync(new URL("athlete.glb",output));
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(glb).buffer,"");
  const meshes=scene.getObjectsByProperty("isSkinnedMesh",true);
  const skin=meshes.find(m=>m.material.name.endsWith(".body")).geometry;
  const base=bodyReference(folder), uv=skin.attributes.uv;
  const ids=Array.from({length:uv.count},(_,i)=>{
    const v={};
    base.bind(v,uv.getX(i),uv.getY(i));
    return v.base;
  });
  return {meshes,skin,ids,base};
}

// Block offsets are relative to the end of the padded JSON header. Typed
// arrays can share a single decompressed buffer across all actors.
export function writeAsset(file,header,blocks) {
  const align=b=>Buffer.concat([b,Buffer.alloc((4-b.length%4)%4)]);
  const payload=[];
  let cursor=0;
  header.blocks=blocks.map(([name,data])=>{
    const offset=cursor;
    const bytes=align(Buffer.from(data.buffer,data.byteOffset,data.byteLength));
    cursor+=bytes.length;
    payload.push(bytes);
    return {name,type:data.constructor.name,length:data.length,offset};
  });
  const json=Buffer.from(JSON.stringify(header));
  const magic=Buffer.alloc(8);
  magic.write("NPCB");
  magic.writeUInt32LE(json.length,4);
  const bytes=gzipSync(Buffer.concat([magic,align(json),...payload]),{level:9});
  writeFileSync(new URL(file,output),bytes);
  console.log(file,blocks.length,"blocks,",bytes.length,"bytes");
}
