import { loadTexture } from "./fitness-texture";
import type { Hair } from "./fitness-hair";
import * as T from "three";
import { loadAsset, parseAsset, type Asset } from "./fitness-data";
import type { Training } from "./fitness-body";
import type { Profile } from "./roster";

export type PatternSet={key:string;columns:number;rows:number;tile:number};
export type Collection=Asset & PatternSet & {diffuse?:T.Texture;detail?:T.Texture};
export const tailoring={key:"tailoring",columns:4,rows:3,tile:896};
export const daywear={key:"daywear",columns:3,rows:2,tile:768};
export const footwear={key:"footwear",columns:3,rows:2,tile:768};

export function parseCollection(bytes:ArrayBuffer,set:PatternSet):Collection {
  const data=parseAsset(bytes,"npc-"+set.key+"-1");
  if(data.vertices!==set.columns*set.rows || data.unit!==15000) throw Error("Unexpected wardrobe dimensions");
  for(let i=0;i<data.vertices;i++) {
    const entry=(name:string)=>data.blocks.get(name+":"+i);
    const p=entry("position"),uv=entry("uv"),index=entry("index"),panel=entry("panel");
    const anchor=entry("anchor"),load=entry("load");
    if(!(p instanceof Int16Array) || !p.length || p.length%6 ||
      !(anchor instanceof Uint16Array) || anchor.length*3!==p.length*2 ||
      !(load instanceof Uint8Array) || load.length!==anchor.length ||
      !(panel instanceof Uint16Array) || !panel.length || panel.length>=65536 ||
      !(uv instanceof Uint16Array) || uv.length!==panel.length*2 ||
      !(index instanceof Uint16Array) || !index.length || index.length%3) throw Error("Invalid garment panels");
    for(let j=0;j<load.length;j+=4) {
      if(load[j]!+load[j+1]!+load[j+2]!+load[j+3]! !==255) throw Error("Invalid garment weights");
    }
    for(const j of panel) if(j>=p.length/6) throw Error("Invalid garment vertex");
    for(const j of index) if(j>=panel.length) throw Error("Invalid garment triangle");
    const mask=entry("inside");
    if(mask && (!(mask instanceof Uint8Array) || mask.length<=data.skin || mask.some(x=>x>1)))
      throw Error("Invalid clothing coverage");
    const lower=entry("lower");
    if(lower || (set.key==="tailoring" && [0,1,2,3,4,6,7].includes(i))) {
      if(!(lower instanceof Uint8Array) || lower.length*6!==p.length ||
        !lower.includes(1) || !lower.includes(0) || lower.some(x=>x>1)) throw Error("Invalid pattern split");
      for(let j=0;j<index.length;j++) if(lower[panel[index[j]!]!]!==lower[panel[index[j-j%3]!]!])
        throw Error("Pattern crosses a panel seam");
    }
  }
  return {...set,...data};
}

export async function loadCollection(set:PatternSet):Promise<Collection> {
  const url="/npc/"+set.key;
  const [bytes,diffuse,detail]=await Promise.all([
    loadAsset(url+".bin"),loadTexture(url+".webp"),loadTexture(url+"-detail.webp"),
  ]);
  const data=parseCollection(bytes,set);
  for(const map of [diffuse,detail]) {
    if(map.image.width!==set.tile*set.columns || map.image.height!==set.tile*set.rows)
      throw Error("Invalid garment texture");
    map.anisotropy=8;
  }
  diffuse.colorSpace=T.SRGBColorSpace;
  return {...data,diffuse,detail};
}

// A material detail tile packs two tangent normal components in RG and
// roughness in B. Both maps follow the panel UVs through the deformation.
export function garmentMaps(shader:T.WebGLProgramParametersWithUniforms) {
  shader.fragmentShader=shader.fragmentShader
    .replace("#include <roughnessmap_fragment>",T.ShaderChunk.roughnessmap_fragment
      .replace("texelRoughness.g","texelRoughness.b"))
    .replace("#include <normal_fragment_maps>",T.ShaderChunk.normal_fragment_maps
      .replace("mapN.xy *= normalScale;",`
        mapN.z=sqrt(max(.001,1.-dot(mapN.xy,mapN.xy)));
        mapN.xy*=normalScale;`));
}

// The atlas shares torso and leg panels in a few entries. Collect
// each visible UV corner in first-use order, including split corners
// at the same 3D position. Only the layout is shared across wearers.
const cuts=new WeakMap<Collection,Map<number,{source:Uint16Array;faces:Uint16Array;uv:Float32Array}>>();
function panelSource(collection:Collection,id:number,lower:boolean) {
  let set=cuts.get(collection);
  if(!set) {set=new Map();cuts.set(collection,set);}
  const parts=collection.blocks.get("lower:"+id);
  const key=2*id+Number(!!parts && lower);
  const cached=set.get(key);
  if(cached) return cached;
  const panel=collection.blocks.get("panel:"+id) as Uint16Array;
  const index=collection.blocks.get("index:"+id) as Uint16Array;
  const uv=collection.blocks.get("uv:"+id) as Uint16Array;
  const {columns,rows}=collection;
  const coord=(i:number)=>T.MathUtils.clamp(uv[i]!/65535,.002,.998);
  const chosen=parts ? index.filter(j=>parts[panel[j]!]===Number(lower)) : index;
  const source=new Uint16Array(panel.length),map=new Float32Array(uv.length);
  let count=0;
  const setVertex=(i:number)=>{
    source[count]=panel[i]!;
    map[2*count]=(id%columns+coord(2*i))/columns;
    map[2*count+1]=(Math.floor(id/columns)+coord(2*i+1))/rows;
    return count++;
  };
  if(parts) {
    const next=new Int32Array(panel.length).fill(-1);
    for(let j=0;j<chosen.length;j++) {
      const i=chosen[j]!;
      if(next[i]!<0) next[i]=setVertex(i);
      chosen[j]=next[i]!;
    }
  } else for(let i=0;i<panel.length;i++) setVertex(i);
  const result={source:source.subarray(0,count),faces:chosen,uv:map.subarray(0,2*count)};
  set.set(key,result);
  return result;
}


// Keep the shape delta separate from the two registered body anchors in
// the pack. The selected cut inherits changes to its own part of the body.
export function mannequin(skin:T.SkinnedMesh,body:T.SkinnedMesh,data:Training) {
  const n=data.skin+data.vertices;
  const meshes=[skin,body];
  // Cuffs attach to the wrist. Some authored anchors inherit a little
  // movement from finger joints near the end of the sleeve.
  const cuff=skin.skeleton.bones.map((b,i)=>{
    const parent=/^(Left|Right)Hand.+/.exec(b.name);
    return parent ? skin.skeleton.bones.findIndex(j=>j.name===parent[1]+"Hand") : i;
  });
  const neutral=new Float32Array(n*3),sex=new Float32Array(n*3);
  const position=meshes.map(m=>m.geometry.getAttribute("position"));
  const joints=meshes.map(m=>m.geometry.getAttribute("skinIndex"));
  const weights=meshes.map(m=>m.geometry.getAttribute("skinWeight"));
  for(let j=0;j<2;j++) {
    const p=position[j]!,offset=j ? data.skin : 0;
    const morph=data.blocks.get(j ? "bodyMorph" : "skinMorph")!;
    for(let i=0;i<p.count;i++) for(let k=0;k<3;k++) {
      neutral[(i+offset)*3+k]=p.getComponent(i,k);
      sex[(i+offset)*3+k]=morph[i*9+k]!/data.unit;
    }
  }
  return {geometry(collection:Collection,id:number,profile:Profile,rigid=false,lower=false) {
    if(data.skin!==collection.skin || !Number.isSafeInteger(id) || id<0 || id>=collection.vertices)
      throw Error("Incompatible garment");
    const block=(name:string)=>collection.blocks.get(name+":"+id)!;
    const rest=block("position"),refs=block("anchor"),load=block("load");
    const {source,faces,uv}=panelSource(collection,id,lower);
    const parts=block("lower");
    const fitted=new Float32Array(rest.length/2);
    const contour=new Float32Array(fitted.length);
    const muscle=body.geometry.getAttribute("proximity");
    const bones=new Uint16Array(refs.length),influence=new Float32Array(refs.length);
    const links:number[]=[],seen:number[]=[],sums:number[]=[];
    for(let i=0;i<fitted.length/3;i++) {
      const index=i*4;
      if(parts && parts[i]!==Number(lower)) {
        // Rejected anchors in the other half are errors, even when
        // that other piece is hidden by the selected outfit.
        if(!rigid) for(let j=0;j<4;j++) if(refs[index+j]!>=n) throw Error("Unknown garment anchor");
        continue;
      }
      for(let k=0;k<3;k++) fitted[i*3+k]=(rest[i*6+k]!+(rigid ? 0 : profile.sex)*rest[i*6+k+3]!)/collection.unit;
      if(rigid) continue;
      let size=0;
      for(let j=0;j<4;j++) {
        const ref=refs[index+j]!,w=load[index+j]!/255;
        if(ref>=n) throw Error("Unknown garment anchor");
        if(!w) continue;
        const s=Number(ref>=data.skin),v=ref-s*data.skin;
        for(let k=0;k<3;k++) {
          if(s) contour[i*3+k]=contour[i*3+k]!+w*muscle.getComponent(v,k);
          const delta=position[s]!.getComponent(v,k)-neutral[ref*3+k]!-profile.sex*sex[ref*3+k]!;
          fitted[i*3+k]=fitted[i*3+k]!+w*delta;
        }
        for(let k=0;k<4;k++) {
          const bone=cuff[joints[s]!.getComponent(v,k)]!;
          const f=weights[s]!.getComponent(v,k);
          if(f<=0) continue;
          if(seen[bone]!==i) {
            seen[bone]=i;
            sums[bone]=0;
            links[size++]=bone;
          }
          sums[bone]=sums[bone]!+f*w;
        }
      }
      // Merge the four anchor sets before retaining the strongest
      // four joints. Use the bone id to break exact ties.
      for(let j=1;j<size;j++) {
        const bone=links[j]!,w=sums[bone]!;
        let k=j;
        while(k>0) {
          const prev=links[k-1]!,other=sums[prev]!;
          if(w<other || w===other && bone>prev) break;
          links[k--]=prev;
        }
        links[k]=bone;
      }
      const count=Math.min(size,4);
      let sum=0;
      for(let k=0;k<count;k++) sum+=sums[links[k]!]!;
      if(sum<.01) throw Error("Empty garment rig");
      for(let j=0;j<count;j++) {
        const bone=links[j]!;
        bones[index+j]=bone;
        influence[index+j]=sums[bone]!/sum;
      }
    }
    const split=(buffer:typeof bones|typeof fitted,stride:number)=>{
      const attribute=buffer instanceof Uint16Array
        ? new T.Uint16BufferAttribute(new Uint16Array(source.length*stride),stride)
        : new T.BufferAttribute(new Float32Array(source.length*stride),stride);
      for(let i=0;i<source.length;i++) {
        for(let k=0;k<stride;k++) attribute.setComponent(i,k,buffer[source[i]!*stride+k]!);
      }
      return attribute;
    };
    const g=new T.BufferGeometry();
    g.setAttribute("position",split(fitted,3));
    if(!rigid) g.setAttribute("proximity",split(contour,3));
    g.setAttribute("skinIndex",split(bones,4));
    g.setAttribute("skinWeight",split(influence,4));
    g.setIndex(new T.BufferAttribute(faces.slice(),1));
    g.setAttribute("uv",new T.BufferAttribute(uv.slice(),2));
    g.computeVertexNormals();
    return g;
  }};
}
export type Mannequin=ReturnType<typeof mannequin>;

export type Outfits={hair?:Hair;footwear:Collection;tailoring:Collection;daywear:Collection};

export async function loadOutfits():Promise<Outfits> {
  const [foot,formal,casual]=await Promise.all([
    loadCollection(footwear),loadCollection(tailoring),loadCollection(daywear),
  ]);
  return {footwear:foot,tailoring:formal,daywear:casual};
}
