// Unpack Meshopt offline so the browser doesn't need a WebAssembly exception.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import meshopt from "meshoptimizer";

const input = await readFile(process.argv[2]);
const region=process.argv[3];
assert.ok(region==="legs" || region==="feet");
assert.equal(createHash("sha256").update(input).digest("hex"),
  region==="legs" ? "dd23bf165eea228ae9c1847f938d0d4e503823e5ee0ab39f426e09d2600964ee" :
    "60490115ca63929e0b86fa7a45c60de7afe3144b110dd1e97d4fc78027b3ca1f");
const end = 20 + input.readUInt32LE(12);
const document = JSON.parse(input.subarray(20,end));
const payload = input.subarray(end+8);
const raw = Buffer.alloc(document.buffers[1].byteLength);
await meshopt.MeshoptDecoder.ready;
for (const view of document.bufferViews) {
  const {byteOffset=0,byteLength,count,byteStride,mode,filter} = view.extensions.EXT_meshopt_compression;
  assert.equal(view.buffer,1);
  meshopt.MeshoptDecoder.decodeGltfBuffer(raw.subarray(view.byteOffset,view.byteOffset+view.byteLength),
    count,byteStride,payload.subarray(byteOffset,byteOffset+byteLength),mode,filter);
  view.buffer=0;
  delete view.extensions;
}
document.buffers=[{byteLength:raw.length}];
document.extensionsRequired=document.extensionsUsed=["KHR_mesh_quantization"];
document.asset.copyright="Anatomy for Drawing / Souquet Consulting, Z-Anatomy / Gauthier Kervyn, BodyParts3D (c) 2008 DBCLS. CC BY-SA 4.0. Repacked by Vapor. See https://www.anatomyfordrawing.com/attribution";
const json=Buffer.from(JSON.stringify(document));
const padded=Buffer.alloc(Math.ceil(json.length/4)*4,32);
json.copy(padded);
const header=Buffer.from(input.subarray(0,20));
header.writeUInt32LE(28+padded.length+raw.length,8);
header.writeUInt32LE(padded.length,12);
const binary=Buffer.from(input.subarray(end,end+8));
binary.writeUInt32LE(raw.length);
await writeFile(`apps/web/public/npc/${region}.bin`,gzipSync(Buffer.concat([header,padded,binary,raw]),{level:9}));
