import * as T from "three";
import { loadAsset, parseAsset } from "./fitness-data";

const width=512,height=256;
const fields=["studio_small_08","artist_workshop","ferndale_studio_08","studio_country_hall",
  "modern_buildings_2","machine_shop_02","events_hall_interior","ballawley_park"] as const;
export type Probe=typeof fields[number];

export function lightFields(bytes:ArrayBuffer) {
  const {vertices,skin,unit,blocks}=parseAsset(bytes,"npc-lighting-1");
  if(vertices!==width || skin!==height || unit!==12 || blocks.size!==fields.length)
    throw Error("Invalid lighting capture header");
  const samples=width*height;
  const values=new Map<Probe,Uint8Array>();
  for(const name of fields) {
    const data=blocks.get(name);
    if(!(data instanceof Uint8Array) || data.length!==3*samples)
      throw Error("Invalid lighting capture");
    values.set(name,data);
  }
  const lut=Uint16Array.from({length:256},(_,i)=>i ? T.DataUtils.toHalfFloat(2**((i-111)/unit)) : 0);
  const decoded=new Map<Probe,T.DataTexture>();
  return (name:Probe)=>{
    const cached=decoded.get(name);
    if(cached) return cached;
    const codes=values.get(name)!;
    const data=new Uint16Array(4*samples);
    let i=0;
    for(let c=0;c<3;c++) for(let y=0;y<height;y++) {
      let last=0;
      for(let x=0;x<width;x++) {
        last=(last+codes[i++]!)&255;
        data[(width*y+x)*4+c]=lut[last]!;
      }
    }
    for(let j=3;j<data.length;j+=4) data[j]=0x3c00;
    const texture=new T.DataTexture(data,width,height,T.RGBAFormat,T.HalfFloatType);
    texture.mapping=T.EquirectangularReflectionMapping;
    texture.minFilter=texture.magFilter=T.LinearFilter;
    texture.colorSpace=T.LinearSRGBColorSpace;
    texture.flipY=true;
    texture.needsUpdate=true;
    decoded.set(name,texture);
    return texture;
  };
}

export async function loadLighting() {
  return lightFields(await loadAsset("/npc/lighting.bin"));
}
