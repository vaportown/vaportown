import { loadTexture } from "./fitness-texture";
import { type Texture, type BufferGeometry } from "three";
import { faceFit } from "./fitness-face-fit";
import { portraitMix } from "./fitness-portrait";
import { loadAsset, parseAsset, type Asset } from "./fitness-data";
import { traits, type Profile } from "./roster";

// The sparse channels are keyed by the same profile fields as the UI.
// Each entry is [skin vertex, dx, dy, dz] in 10-micrometre units.
const controls=["face","forehead","tip","nostrils","philtrum","corners","orbit","opening","jaw","chin","cheeks","nose","bridge","lips","eyelids","brows","ears","asymmetry","age","expression"] as const;
export const sounds=["open","round","wide","press","draw","breath","arch"] as const;
export const headKey=(p:Profile)=>[p.sex,p.spacing,...controls.map(key=>p[key])].join(",");
export type Head=Asset & {complexions?:Texture;relief?:Texture;scanAlbedo?:Texture;scanSurface?:Texture;knuckles?:Texture;limbs?:Texture};

export function parseHead(bytes:ArrayBuffer):Head {
  const head=parseAsset(bytes,"npc-head-1");
  if(head.unit!==100000 || head.skin>32768 || !head.skin || !head.vertices) throw Error("Unexpected head scale");
  const required=controls.flatMap(key=>traits[key].flatMap((_,i)=>key==="face" || i ? [key+":"+i] : []));
  for(const key of [...required,...sounds.map(s=>"sound:"+s)]) {
    const data=head.blocks.get(key);
    if(!(data instanceof Int16Array) || !data.length || data.length%4) throw Error("Missing head shape "+key);
    for(let j=0;j<data.length;j+=4) {
      if(data[j]!<0 || data[j]!>=head.skin || (j>0 && data[j]!<=data[j-4]!)) throw Error("Unexpected head vertex");
    }
  }
  for(const [key,indices] of head.blocks) if(key.startsWith("triangle:")) {
    const weights=head.blocks.get("weights:"+key.slice(9));
    if(!(indices instanceof Uint16Array) || !(weights instanceof Uint8Array) || weights.length!==indices.length*2)
      throw Error("Unexpected head attachment");
    for(let i=0;i<indices.length;i++)
      if(indices[i]!>=head.vertices || weights[i*2]!+weights[i*2+1]!>255) throw Error("Invalid head attachment");
  }
  return head;
}

export function addPortraits(head:Head,bytes:ArrayBuffer):Head {
  const detail=parseAsset(bytes,"npc-portraits-1");
  if(detail.vertices!==head.vertices || detail.skin!==head.skin || detail.unit!==head.unit || detail.blocks.size!==8)
    throw Error("Unexpected portrait topology");
  const blocks=new Map(head.blocks);
  for(let i=0;i<8;i++) {
    const key="surface:"+i,values=detail.blocks.get(key);
    if(!(values instanceof Int16Array) || values.length===0 || values.length%4) throw Error("Missing portrait field");
    for(let j=0;j<values.length;j+=4) {
      if(values[j]!<0 || values[j]!>=head.skin || (j>0 && values[j-4]!>=values[j]!)) throw Error("Invalid portrait vertex");
      for(let k=1;k<=3;k++) if(Math.abs(values[j+k]!)>950) throw Error("Invalid portrait displacement");
    }
    blocks.set(key,values);
  }
  return {...head,blocks};
}

export async function loadHead(url="/npc/head.bin") {
  const [bytes,complexions,relief,scanAlbedo,scanSurface,knuckles,limbs,fields]=await Promise.all([
    loadAsset(url),loadTexture("/npc/complexions.webp"),loadTexture("/npc/skin-relief.webp"),
    loadTexture("/npc/portraits.webp"),loadTexture("/npc/portraits-detail.webp"),
    loadTexture("/npc/knuckles.webp"),loadTexture("/npc/limbs.webp"),loadAsset("/npc/portraits.bin"),
  ]);
  for(const texture of [complexions,relief,scanAlbedo,scanSurface,knuckles,limbs]) {
    texture.anisotropy=4;
  }
  return {...addPortraits(parseHead(bytes),fields),complexions,relief,scanAlbedo,scanSurface,knuckles,limbs};
}

export function bindHead(head:Head,skin:BufferGeometry) {
  const topology=skin.index;
  if(!topology || topology.count!==head.vertices*3 || skin.getAttribute("position").count!==head.skin)
    throw Error("Head and rig do not match");
  const offsets=new Float32Array(head.skin*3);
  const fit=faceFit(head,skin);
  function add(key:string,amount:number) {
    const data=head.blocks.get(key);
    if(!data) return;
    for(let i=0;i<data.length;i+=4) {
      const j=3*data[i]!;
      offsets[j]=offsets[j]!+amount*data[i+1]!/head.unit;
      offsets[j+1]=offsets[j+1]!+amount*data[i+2]!/head.unit;
      offsets[j+2]=offsets[j+2]!+amount*data[i+3]!/head.unit;
    }
  }
  return {
    apply(profile:Profile) {
      offsets.fill(0);
      for(const key of controls) add(key+":"+profile[key],1);
      const [a,b,mix]=portraitMix(profile);
      add("surface:"+a,1-mix);
      add("surface:"+b,mix);
    },
    fit(){return fit(skin.getAttribute("position"),offsets);},
    attachment(name:string,count:number) {
      if(name.endsWith(".body")) return (source:Float32Array=offsets)=>source;
      if(!/eyebrows|eyelashes/.test(name)) return;
      const indices=head.blocks.get("triangle:"+name),weights=head.blocks.get("weights:"+name);
      if(!indices || !weights || indices.length!==count) throw Error("Missing face attachment "+name);
      const result=new Float32Array(count*3);
      return (source:Float32Array=offsets)=>{
        for(let i=0;i<count;i++) {
          const t=3*indices[i]!;
          const a=3*topology.getX(t),b=3*topology.getX(t+1),c=3*topology.getX(t+2);
          const u=weights[i*2]!/255,v=weights[i*2+1]!/255;
          for(let k=0;k<3;k++) result[3*i+k]=u*source[a+k]!+v*source[b+k]!+(1-u-v)*source[c+k]!;
        }
        return result;
      };
    },
  };
}
