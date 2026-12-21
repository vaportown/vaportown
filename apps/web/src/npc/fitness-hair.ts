import { longWaveStyle, shavedStyle, thinningStyle } from "./fitness-follicles";
import { shapedCuts } from "./fitness-hair-presets";
import { trailingCut } from "./fitness-hair-styles";
import { loadTexture } from "./fitness-texture";
import { fiberFrame } from "./fitness-light";
import { guidedHair, type backProfile } from "./fitness-tresses";
import type { RigPath } from "./fitness-inertia";
import { refineSurface } from "./fitness-surface";
import * as T from "three";
import { loadAsset, parseAsset, type Asset } from "./fitness-data";
import type { Profile } from "./roster";

export { crestHeights, sideFades, grooming, hairTextures, dyeColors, dyePatterns, dyeAmounts,
  hairOption, mohawkStyle, shapedCuts } from "./fitness-hair-presets";

export const cuts=["Short layers","Textured cut","Swept fringe","Side part","Afro","Straight bob",
  "Long layers","Long braid","Inverted bob","Blunt bangs","Curled bob","Curled bangs"];
export const firstCut=6;
// The atlas contains the fixed set of twelve card cuts. Additional
// combed styles have no corresponding tile or stored control points.
export { longWaveStyle, shavedStyle, thinningStyle };
export const generatedCuts=["Long waves","Shaved scalp","Thinning crown",...shapedCuts];
export const hairLengths=(p:Profile)=>p.style<firstCut ? !p.sex || p.style===0 || p.style>=3 :
  p.style>=firstCut+5 && p.style!==shavedStyle;
export const hanging=(p:Profile)=>!p.surface && ((!p.sex && p.style<2) ||
  p.style===firstCut+6 || p.style===firstCut+7 || p.style===longWaveStyle || trailingCut(p.style));
export type Hair=Asset & {atlas?:T.Texture};

export function parseHair(bytes:ArrayBuffer):Hair {
  const data=parseAsset(bytes,"npc-hair-1");
  if(data.vertices!==cuts.length || data.unit!==15000) throw Error("Unexpected hairstyle count or scale");
  for(let i=0;i<cuts.length;i++) {
    const p=data.blocks.get("cut:"+i),uv=data.blocks.get("uv:"+i),index=data.blocks.get("index:"+i);
    if(!(p instanceof Int16Array) || !p.length || p.length%6 || !(uv instanceof Uint16Array) || uv.length*3!==p.length ||
      !(index instanceof Uint16Array) || !index.length || index.length%3) throw Error("Invalid hair panels");
    const sites=data.blocks.get("roots:"+i);
    if(!(sites instanceof Uint8Array) || !sites.length || sites.length%6 || sites.length>4200*6)
      throw Error("Invalid hair roots");
    for(let j=0;j<sites.length;j+=6) if(3*(sites[j]!+sites[j+1]!*256)>=index.length || sites[j+2]!+sites[j+3]!>255)
      throw Error("Unknown hair root");
    for(const v of index) if(v>=p.length/6) throw Error("Invalid hair triangle");
  }
  return data;
}

export async function loadHair():Promise<Hair> {
  const [bytes,atlas]=await Promise.all([loadAsset("/npc/hair.bin"),loadTexture("/npc/hair.webp")]);
  if(atlas.image.width!==3072 || atlas.image.height!==2304) throw Error("Invalid hair texture");
  atlas.anisotropy=8;
  return {...parseHair(bytes),atlas};
}

// Each vertex stores the position on the registered head and an offset to
// the other rig. Duplicate UVs have identical positions on both surfaces.
export function panels(hair:Hair,id:number,profile:Profile) {
  const p=hair.blocks.get("cut:"+id)!,tex=hair.blocks.get("uv:"+id)!;
  const positions=new Float32Array(p.length/2),uv=new Float32Array(tex.length);
  const volume=[0,-.0012,.003,.006][profile.density]!;
  const cut=id<5 ? 1 : [1,.8,.56][profile.length]!;
  for(let i=0;i<p.length/6;i++) {
    const at=(k:number)=>(p[i*6+k]!+profile.sex*p[i*6+k+3]!)/hair.unit;
    let x=at(0),y=at(1),z=at(2);
    const ease=T.MathUtils.smoothstep;
    if([2,5,7].includes(id)) {
      // Sweep the near fringe about its part and clear the eye socket.
      const front=ease(z,.099,.157)*(1-ease(x,.027,.065))*(1-ease(y,1.695,1.756));
      const angle=-(id===2 ? .29 : id===7 ? .15 : .51)*front;
      const a=x-.044,b=y-1.725;
      const u=.044+Math.cos(angle)*a-Math.sin(angle)*b;
      y=1.725+Math.sin(angle)*a+Math.cos(angle)*b+.003*front;
      x=u;
    }
    if(id===6) {
      // Follow the nape instead of trapping the inner locks in a collar.
      z-=Math.max(0,z+.059)*ease(1.597-y,0,.121)*.87;
      // Feather the lowest locks and taper the ends toward the centre.
      const lower=ease(1.525-y,0,.52);
      const layer=(.56+.44*Math.sin(91*x-32*z+2*y))*lower;
      y+=lower*cut*(.067*(x/.132)**2+.029*layer+.012*Math.sin(110*z+y));
      x=x*(1-.13*lower)+.006*layer*Math.sin(28*y);
      z+=.006*layer*Math.cos(21*y+19*x);
    }
    const loft=(.0006+volume)*T.MathUtils.smoothstep(y,1.54,1.72);
    const h=y-1.66,d=z-.057;
    const s=1+loft/Math.max(.04,Math.hypot(x,h,d));
    const trim=(id===6 || id===7) ? (1-cut)*Math.max(0,1.62-y) :
      (1-cut)*Math.max(0,1.64-y)*.54;
    positions[i*3]=x*s;
    positions[i*3+1]=1.66+h*s+trim;
    positions[i*3+2]=.057+d*s;
    uv[i*2]=(id%4+T.MathUtils.clamp(tex[i*2]!/65535,.002,.998))/4;
    uv[i*2+1]=(Math.floor(id/4)+T.MathUtils.clamp(tex[i*2+1]!/65535,.002,.998))/3;
  }
  const base=new T.BufferGeometry();
  base.setAttribute("position",new T.BufferAttribute(positions,3));
  base.setAttribute("uv",new T.BufferAttribute(uv,2));
  base.setIndex(new T.BufferAttribute(hair.blocks.get("index:"+id)! as Uint16Array,1));
  const {geometry,position}=refineSurface(base);
  geometry.computeVertexNormals();
  // Soften card boundaries without averaging across an ear or the part.
  const normal=geometry.getAttribute("normal"),n=new T.Vector3(),out=new T.Vector3();
  for(let i=0;i<normal.count;i++) {
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
    n.fromBufferAttribute(normal,i);
    out.set(x*1.28,Math.max(-.021,y-1.663),z-.055).normalize();
    if(n.dot(out)<0) n.negate();
    const blend=id===7 && y<1.6 ? .31 : id===4 ? .91 : .68;
    n.lerp(out,blend).normalize();
    normal.setXYZ(i,n.x,n.y,n.z);
  }
  return geometry;
}

// Follow the source's strand direction, including on rotated UV islands.
// These guides lie on the subdivided surface. Hair colour, movement, and
// the camera are independent of the seed distribution.
export function fibres(g:T.BufferGeometry,hair:Hair,id:number) {
  const sites=hair.blocks.get("roots:"+id)!;
  let state=7359;
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const p=g.getAttribute("position"),uv=g.getAttribute("uv"),ix=g.index!;
  const curls=id===4;
  const steps=curls ? 12 : 7;
  const turns=curls ? 2 : 1;
  const count=sites.length/6*turns;
  const xyz=new Float32Array(count*(steps+1)*6),rgb=new Float32Array(xyz.length),normals=new Float32Array(xyz.length);
  const faces=new Uint32Array(count*steps*6);
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),axis=new T.Vector3(),width=new T.Vector3();
  const n=new T.Vector3(),root=new T.Vector3(),q=new T.Vector3(),gradient=new T.Vector3();
  let vertex=0,corner=0;
  for(let i=0;i<count;i++) {
    const k=(i*6)%sites.length;
    const index=sites[k]!+256*sites[k+1]!;
    const u=sites[k+2]!/255,v=sites[k+3]!/255,w=1-u-v;
    const triangle=u>=.5 ? 0 : v>=.5 ? 1 : w>=.5 ? 2 : 3;
    const off=12*index+3*triangle;
    const ia=ix.getX(off),ib=ix.getX(off+1),ic=ix.getX(off+2);
    a.fromBufferAttribute(p,ia);
    b.fromBufferAttribute(p,ib).sub(a);
    c.fromBufferAttribute(p,ic).sub(a);
    const t=triangle===3 ? 1-2*u : triangle===1 ? 2*v-1 : 2*v;
    const h=triangle===3 ? 1-2*v : triangle===2 ? 2*w-1 : 2*w;
    root.copy(a).addScaledVector(b,t).addScaledVector(c,h);
    const angle=(sites[k+4]!/255-.5)*Math.PI+.13*(random()-.5);
    const dx=Math.cos(angle)/4,dy=Math.sin(angle)/3;
    const gain=(j:number)=>dx*(uv.getY(j)-uv.getY(ia))-dy*(uv.getX(j)-uv.getX(ia));
    axis.copy(b).multiplyScalar(gain(ic)).addScaledVector(c,-gain(ib)).normalize();
    gradient.set(root.x*1.2,Math.max(-.013,root.y-1.66),root.z-.052).normalize();
    n.crossVectors(b,c).normalize();
    if(n.dot(gradient)<0) n.negate();
    n.lerp(gradient,.49).normalize();
    width.crossVectors(n,axis).normalize();
    if(width.lengthSq()<.8) continue;
    axis.crossVectors(width,n);
    const frequency=3.2+random()*4.3;
    const bow=.0004+random()**3*.0016;
    const arc=curls ? .0019+random()*.0022 : 0;
    const phase=random()*Math.PI*2;
    const length=curls ? .005+random()*.008 : (.013+random()*.024)*(id===0 || id===3 ? .71 : 1);
    const loft=.00065+.0009*random()+.005*random()**7;
    const tone=(.22+1.44*random()**2)*T.MathUtils.clamp(sites[k+5]!/90,.68,1.38);
    const radius=.000077+random()*.000129;
    const curvature=1.12+4.6*T.MathUtils.smoothstep(root.y,1.62,1.73);
    for(let j=0;j<=steps;j++) {
      const s=j/steps,d=(s-.5)*length,lift=Math.sin(Math.PI*s);
      const turn=phase+frequency*s*(curls ? 2.15 : 1);
      q.copy(root).addScaledVector(axis,d)
        .addScaledVector(width,(arc+bow)*Math.sin(turn)*lift)
        .addScaledVector(n,(loft+arc*(.77+Math.cos(turn)))*lift-.00019-d*d*curvature);
      const r=radius*(.15+.85*lift);
      if(j) {
        faces[corner++]=vertex-2;faces[corner++]=vertex-1;faces[corner++]=vertex;
        faces[corner++]=vertex;faces[corner++]=vertex-1;faces[corner++]=vertex+1;
      }
      for(let sign=-1;sign<=1;sign+=2) {
        const offset=vertex++*3;
        xyz[offset]=q.x+width.x*r*sign;
        xyz[offset+1]=q.y+width.y*r*sign;
        xyz[offset+2]=q.z+width.z*r*sign;
        n.toArray(normals,offset);
        rgb[offset]=rgb[offset+1]=rgb[offset+2]=tone;
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute("position",new T.BufferAttribute(xyz.subarray(0,vertex*3),3));
  geometry.setAttribute("normal",new T.BufferAttribute(normals.subarray(0,vertex*3),3));
  geometry.setAttribute("color",new T.BufferAttribute(rgb.subarray(0,vertex*3),3));
  geometry.setIndex(new T.BufferAttribute(faces.subarray(0,corner),1));
  return geometry;
}

export function rootedHair(model:T.Object3D,hair:Hair) {
  const head=model.getObjectByName("Head")!;
  const material=new T.MeshPhysicalMaterial({
    map:hair.atlas??null,side:T.DoubleSide,roughness:.49,anisotropy:.59,
    alphaToCoverage:true,alphaTest:.24,specularIntensity:.41,
  });
  // Resolve the axis of the fibres on each card. The widest dimension of
  // the specular lobe lies across the fibres. Sample coverage separately
  // so the edge of a wisp shades the surface behind it.
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader
      // The two sides of a card share the outward normal of the lock.
      .replace("#include <normal_fragment_begin>","#include <normal_fragment_begin>\nnormal*=faceDirection;")
      .replace("#include <map_fragment>",`
        vec4 lockSample=texture2D(map,vMapUv);
        diffuseColor.rgb*=clamp(lockSample.r*(255./103.),.074,2.42);
        diffuseColor.a*=lockSample.a;`)
      .replace("#include <lights_physical_fragment>",T.ShaderChunk.lights_physical_fragment.replace(
        "vec2 anisotropyV = anisotropyVector;",`
        vec2 direction=lockSample.gb*2.-1.;
        float angle=.5*atan(direction.y,direction.x);
        vec2 anisotropyV=length(anisotropyVector)*vec2(-sin(angle),cos(angle));`)+fiberFrame);
  };
  const mesh=new T.Mesh(new T.BufferGeometry(),material);
  mesh.name="Hair panels";
  mesh.frustumCulled=false;
  mesh.castShadow=mesh.receiveShadow=true;
  mesh.applyMatrix4(head.matrixWorld.clone().invert());
  head.add(mesh);
  const tint=new T.MeshStandardMaterial({
    vertexColors:true,side:T.DoubleSide,transparent:true,opacity:.72,depthWrite:false,roughness:.69,
  });
  const detail=new T.Mesh(new T.BufferGeometry(),tint);
  detail.name="Hair fibres";
  detail.visible=false;
  detail.receiveShadow=true;
  mesh.add(detail);
  let tail:ReturnType<typeof guidedHair>|undefined;
  let previous="",built="",current=0;
  return {
    apply(id:number,profile:Profile,color:number) {
      mesh.visible=id>=0 && !profile.surface;
      if(!mesh.visible) return;
      current=id;
      tint.color.setHex(color).multiplyScalar(.67);
      material.color.setHex(color).multiplyScalar(.61);
      const key=[id,profile.sex,profile.density,profile.length].join("/");
      if(previous===key) return;
      mesh.geometry.dispose();
      mesh.geometry=panels(hair,id,profile);
      tail=undefined;
      if(id===6 || id===7) {
        const length=[1,.8,.56][profile.length]!;
        tail=guidedHair(mesh.geometry,{top:1.56,bottom:1.62-(id===6 ? .626 : .485)*length,
          columns:id===6 ? 5 : 1,bound:false,braid:id===7});
      }
      previous=key;
    },
    fit(back:ReturnType<typeof backProfile>) {
      if(mesh.visible) tail?.fit(back);
    },
    move(track:RigPath|undefined,phase:number,duration:number,wind=0) {
      if(mesh.visible) tail?.sample(track,phase,duration,wind);
    },
    portrait(enabled:boolean) {
      detail.visible=enabled && mesh.visible;
      if(!detail.visible || built===previous) return;
      detail.geometry.dispose();
      detail.geometry=fibres(mesh.geometry,hair,current);
      built=previous;
    },
  };
}
