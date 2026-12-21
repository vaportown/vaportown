// Shared little-endian block format written by the NPC asset builders.
export type Asset = {
  vertices:number;
  skin:number;
  unit:number;
  blocks:Map<string,ArrayBufferView & ArrayLike<number>>;
};

const types={Float32Array,Uint16Array,Int16Array,Uint8Array} as const;

export function parseAsset(bytes:ArrayBuffer,format:string):Asset {
  const view=new DataView(bytes);
  if(bytes.byteLength<8 || String.fromCharCode(...new Uint8Array(bytes,0,4))!=="NPCB") throw Error("Unexpected body file");
  const length=view.getUint32(4,true);
  if(8+length>bytes.byteLength) throw Error("Truncated body file");
  const header=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,8,length)));
  if(header.format!==format) throw Error("Unexpected body format");
  const count=(n:unknown)=>Number.isSafeInteger(n) && (n as number)>=0;
  if(!count(header.vertices) || !count(header.skin) || !(Number.isFinite(header.unit) && header.unit>0) ||
    !Array.isArray(header.blocks)) throw Error("Unexpected body header");
  const start=8+length+(4-length%4)%4;
  const blocks=new Map<string,ArrayBufferView & ArrayLike<number>>();
  for(const {name,type,length:size,offset} of header.blocks) {
    if(typeof name!=="string" || typeof type!=="string" || !Object.hasOwn(types,type) || blocks.has(name))
      throw Error("Unexpected block");
    const Kind=types[type as keyof typeof types];
    if(!count(size) || !count(offset) || offset%Kind.BYTES_PER_ELEMENT) throw Error("Unexpected block range");
    const at=start+offset;
    if(at+size*Kind.BYTES_PER_ELEMENT>bytes.byteLength) throw Error("Truncated body file");
    blocks.set(name,new Kind(bytes,at,size));
  }
  return {vertices:header.vertices,skin:header.skin,unit:header.unit,blocks};
}

export async function loadAsset(url:string,cache:RequestCache="default") {
  const response=await fetch(url,{cache});
  if(!response.ok || !response.body) throw Error("Missing NPC asset");
  const bytes=await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  return bytes;
}
