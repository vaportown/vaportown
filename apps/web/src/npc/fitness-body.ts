import { torsoFilter } from "./fitness-muscle-surface";
import type { Profile } from "./roster";
import { checkForms } from "./fitness-physique";
import { loadAsset, parseAsset, type Asset } from "./fitness-data";
import * as T from "three";
import { bindShoulders } from "./pose";

// Reads training.bin from scripts/npc-body.mjs: the torso and legs that the
// clothed source rig omits, plus per-vertex shape offsets for every mesh.
export type Training=Asset;

export function parseTraining(bytes:ArrayBuffer):Training {
  const header=parseAsset(bytes,"npc-training-1");
  const {blocks}=header;
  // Per-vertex blocks must match the vertex counts they describe.
  const sizes:Record<string,number>={position:3,uv:2,skinIndex:4,skinWeight:4,proximity:3,bodyMorph:9};
  for(const [name,k] of Object.entries(sizes))
    if(blocks.get(name)?.length!==header.vertices*k) throw Error("Unexpected "+name+" size");
  if(blocks.get("skinMorph")?.length!==header.skin*9) throw Error("Unexpected skinMorph size");
  checkForms(header);
  return header;
}

export async function loadTraining(url="/npc/training.bin") {
  // An earlier training.bin at this URL lacks the regional shape
  // targets. Revalidate that file before binding the current rig.
  return parseTraining(await loadAsset(url,"no-cache"));
}

function block(data:Training,name:string) {
  const b=data.blocks.get(name);
  if(!b) throw Error("Missing "+name);
  return b;
}

// Bound to the same skeleton as the skin. One geometry per athlete, because
// shape edits rewrite positions on the CPU.
export function trainingMesh(data:Training,skin:T.SkinnedMesh) {
  const g=new T.BufferGeometry();
  const n=data.vertices;
  const position=block(data,"position"), index=block(data,"index");
  if(position.length!==n*3) throw Error("Unexpected body size");
  g.setAttribute("position",new T.BufferAttribute(Float32Array.from(position),3));
  g.setAttribute("uv",new T.BufferAttribute(Float32Array.from(block(data,"uv")),2));
  g.setAttribute("skinIndex",new T.BufferAttribute(Uint16Array.from(block(data,"skinIndex")),4));
  g.setAttribute("skinWeight",new T.BufferAttribute(Float32Array.from(block(data,"skinWeight")),4));
  g.setAttribute("proximity",new T.BufferAttribute(Uint8Array.from(block(data,"proximity")),3,true));
  g.setIndex(new T.BufferAttribute(Uint16Array.from(index),1));
  for(let i=0;i<index.length;i++) if(index[i]!>=n) throw Error("Body index out of range");
  const bones=skin.skeleton.bones.length;
  const joints=g.getAttribute("skinIndex");
  for(let i=0;i<joints.array.length;i++) if(joints.array[i]!>=bones) throw Error("Body joint out of range");
  g.computeVertexNormals();
  const mesh=new T.SkinnedMesh(g,new T.MeshStandardMaterial({name:"Human.training"}));
  mesh.name="Training body";
  mesh.frustumCulled=false;
  mesh.bind(skin.skeleton,skin.bindMatrix);
  // Match the shoulder weights makePose gives the skin and suit, so the
  // rings stay closed when the arms move. It depends on position alone.
  bindShoulders(mesh);
  skin.parent!.add(mesh);
  return mesh;
}

const smooth=T.MathUtils.smoothstep;

// Coincident vertices, keyed in the rest pose to 10 µm: texture seams
// inside the restored body and its rings against the skin. Shape edits
// move coincident vertices together, so the groups stay valid.
export function seams(body:T.BufferGeometry,skin:T.BufferGeometry) {
  const bp=body.getAttribute("position"), sp=skin.getAttribute("position");
  const key=(p:T.BufferAttribute|T.InterleavedBufferAttribute,i:number)=>
    `${Math.round(p.getX(i)*1e5)},${Math.round(p.getY(i)*1e5)},${Math.round(p.getZ(i)*1e5)}`;
  const ids=new Map<string,number>(), canonical=new Uint32Array(bp.count), members:number[][]=[];
  for(let i=0;i<bp.count;i++) {
    const k=key(bp,i);
    let id=ids.get(k);
    if(id===undefined) {ids.set(k,id=members.length);members.push([]);}
    canonical[i]=id;
    members[id]!.push(i);
  }
  const outside=members.map(()=>[] as number[]);
  for(let i=0;i<sp.count;i++) {
    const id=ids.get(key(sp,i));
    if(id!==undefined) outside[id]!.push(i);
  }
  const rings=outside.filter(list=>list.length).length;
  if(rings<100) throw Error("Body rings do not meet the skin");
  const ix=body.index!;
  const near=members.map(()=>new Set<number>());
  for(let i=0;i<ix.count;i+=3) for(let k=0;k<3;k++) {
    const a=canonical[ix.getX(i+k)]!, b=canonical[ix.getX(i+(k+1)%3)]!;
    near[a]!.add(b);
    near[b]!.add(a);
  }
  // Edge hops from the nearest ring. Edits that only the restored body
  // receives fade in over six rows so the rings stay closed.
  const hops=new Float32Array(members.length).fill(Infinity);
  let front=outside.flatMap((list,id)=>list.length ? [id] : []);
  for(const id of front) hops[id]=0;
  for(let step=1;front.length;step++) {
    const next:number[]=[];
    for(const id of front) for(const j of near[id]!) if(hops[j]===Infinity) {hops[j]=step;next.push(j);}
    front=next;
  }
  const fade=Float32Array.from(canonical,id=>smooth(hops[id]!,0,6));
  body.setAttribute("fade",new T.BufferAttribute(fade,1));
  const cavity=new T.BufferAttribute(new Float32Array(bp.count),1);
  body.setAttribute("cavity",cavity);
  const groups=members.flatMap((list,id)=>list.length>1 || outside[id]!.length ? [id] : []);
  // Texture seams inside the skin itself, away from the rings.
  const skinIds=new Map<string,number[]>();
  for(let i=0;i<sp.count;i++) {
    const k=key(sp,i);
    if(ids.has(k)) continue;
    const list=skinIds.get(k);
    if(list) list.push(i); else skinIds.set(k,[i]);
  }
  const skinGroups=[...skinIds.values()].filter(list=>list.length>1);
  const n=new T.Vector3(), m=new T.Vector3(), mean=new T.Vector3(), p=new T.Vector3(), q=new T.Vector3();
  // Limit collapse at concave folds (knee and axilla) when several
  // independent sculpts accumulate. Project a signed-area inequality
  // along its exact three vertex gradients. Rings stay pinned and UV
  // duplicates receive the same correction. No work during animation.
  const area=new Float32Array(ix.count);
  const ab=new T.Vector3(),ac=new T.Vector3(),ga=new T.Vector3(),gb=new T.Vector3(),gc=new T.Vector3();
  function edges(t:number) {
    p.fromBufferAttribute(bp,ix.getX(t));
    ab.fromBufferAttribute(bp,ix.getX(t+1)).sub(p);
    ac.fromBufferAttribute(bp,ix.getX(t+2)).sub(p);
  }
  for(let t=0;t<ix.count;t+=3) {
    edges(t);
    n.crossVectors(ab,ac).toArray(area,t);
  }
  function shift(id:number,d:T.Vector3,k:number) {
    if(outside[id]!.length) return;
    q.fromBufferAttribute(bp,members[id]![0]!).addScaledVector(d,k);
    for(const i of members[id]!) bp.setXYZ(i,q.x,q.y,q.z);
  }
  const relax=torsoFilter(body,canonical,members,near,fade);
  function preserveAreas(profile:Profile) {
    relax(profile);
    for(let pass=0;pass<6;pass++) {
      let changed=false;
      for(let t=0;t<ix.count;t+=3) {
        edges(t);
        n.fromArray(area,t);
        const error=.18*n.lengthSq()-n.dot(m.crossVectors(ab,ac));
        if(error<=1e-15) continue;
        const a=canonical[ix.getX(t)]!,b=canonical[ix.getX(t+1)]!,c=canonical[ix.getX(t+2)]!;
        gb.crossVectors(ac,n);
        gc.crossVectors(n,ab);
        ga.addVectors(gb,gc).negate();
        const norm=(outside[a]!.length ? 0 : ga.lengthSq())+(outside[b]!.length ? 0 : gb.lengthSq())+
          (outside[c]!.length ? 0 : gc.lengthSq());
        if(norm<1e-22) continue;
        const scale=error/norm;
        shift(a,ga,scale);
        shift(b,gb,scale);
        shift(c,gc,scale);
        changed=true;
      }
      if(!changed) break;
    }
    bp.needsUpdate=true;
    body.computeVertexNormals();
  }
  // Local curvature relaxation under a fitted, padded front. Use the
  // same displacement on every UV copy and leave the limb rings pinned.
  // The contact surface changes with support before cutting the lining.
  const cushion=members.flatMap((list,id)=>{
    const i=list[0]!,y=bp.getY(i);
    const gain=fade[i]!*smooth(bp.getZ(i),.08,.142)*smooth(y,1.163,1.213)*(1-smooth(y,1.289,1.334))*
      (.38+.62*smooth(Math.abs(bp.getX(i)),.012,.061));
    return gain ? [{id,i,gain,delta:new T.Vector3()}] : [];
  });
  function cushionFront(pressure:number) {
    for(let pass=0;pass<6;pass++) {
      for(const {id,i,gain,delta} of cushion) {
        p.fromBufferAttribute(bp,i);
        delta.setScalar(0);
        let weight=0;
        for(const j of near[id]!) {
          q.fromBufferAttribute(bp,members[j]![0]!).sub(p);
          const w=1/Math.max(.003,q.length());
          delta.addScaledVector(q,w);
          weight+=w;
        }
        // Concentrate the strain normal to the front of the torso.
        delta.x*=.39;
        delta.y*=.27;
        delta.multiplyScalar(gain*(.41+.36*pressure)/weight);
      }
      for(const {id,delta} of cushion) shift(id,delta,1);
    }
  }
  const raw=new Float32Array(members.length), shade=new Float32Array(members.length);
  return {
    fade,preserveAreas,cushionFront,
    // Average normals across each group after both meshes recompute theirs.
    stitch() {
      const bn=body.getAttribute("normal"), sn=skin.getAttribute("normal");
      for(const id of groups) {
        n.set(0,0,0);
        for(const i of members[id]!) n.add(m.fromBufferAttribute(bn,i));
        for(const i of outside[id]!) n.add(m.fromBufferAttribute(sn,i));
        n.normalize();
        for(const i of members[id]!) bn.setXYZ(i,n.x,n.y,n.z);
        for(const i of outside[id]!) sn.setXYZ(i,n.x,n.y,n.z);
      }
      for(const list of skinGroups) {
        n.set(0,0,0);
        for(const i of list) n.add(m.fromBufferAttribute(sn,i));
        n.normalize();
        for(const i of list) sn.setXYZ(i,n.x,n.y,n.z);
      }
      bn.needsUpdate=sn.needsUpdate=true;
    },
    // Concavity along the normal relative to the local edge length, after
    // one smoothing pass. It darkens grooves between muscle groups.
    cavity(strength:number) {
      const position=body.getAttribute("position"), normal=body.getAttribute("normal");
      members.forEach((list,id)=>{
        p.fromBufferAttribute(position,list[0]!);
        mean.set(0,0,0);
        let edge=0;
        for(const j of near[id]!) {
          q.fromBufferAttribute(position,members[j]![0]!);
          mean.add(q);
          edge+=q.distanceTo(p);
        }
        const count=near[id]!.size||1;
        mean.divideScalar(count).sub(p);
        raw[id]=mean.dot(n.fromBufferAttribute(normal,list[0]!))/Math.max(1e-6,edge/count);
      });
      members.forEach((_,id)=>{
        let sum=raw[id]!;
        for(const j of near[id]!) sum+=raw[j]!;
        shade[id]=sum/(near[id]!.size+1);
      });
      for(let i=0;i<bp.count;i++) {
        const id=canonical[i]!;
        cavity.setX(i,Math.min(1,Math.max(0,shade[id]!*strength))*fade[i]!);
      }
      cavity.needsUpdate=true;
    },
  };
}

// Three offsets per vertex, in metres: masculine shape, then one step of
// muscle for the female and the male shape.
export function shapeChannels(data:Training,node:T.Mesh,kind:"skin"|"body"|"follow",name="") {
  const count=node.geometry.getAttribute("position").count;
  const skin=block(data,"skinMorph"), body=block(data,"bodyMorph");
  const out=new Float32Array(count*9);
  const row=(i:number)=>i<data.skin ? [skin,i] as const : [body,i-data.skin] as const;
  const copy=(target:number,source:number)=>{
    const [table,i]=row(source);
    for(let k=0;k<9;k++) out[target*9+k]=table[i*9+k]!/data.unit;
  };
  if(kind==="skin" || kind==="body") {
    if(count!==(kind==="skin" ? data.skin : data.vertices)) throw Error("Unexpected skin size");
    for(let i=0;i<count;i++) copy(i,kind==="skin" ? i : data.skin+i);
    return out;
  }
  const follow=block(data,"follow:"+name);
  if(follow.length!==count) throw Error("Unexpected "+name);
  for(let i=0;i<count;i++) {
    if(follow[i]!>=data.skin+data.vertices) throw Error("Follower out of range");
    copy(i,follow[i]!);
  }
  // Eyes, teeth and tongue move as rigid pieces. Average per side for eyes.
  const rigid=name.includes("high-poly") ? 2 : /teeth|tongue/.test(name) ? 1 : 0;
  if(rigid) {
    const p=node.geometry.getAttribute("position");
    const sums=[new Float64Array(9),new Float64Array(9)], counts=[0,0];
    const side=(i:number)=>rigid===2 && p.getX(i)<0 ? 1 : 0;
    for(let i=0;i<count;i++) {
      const s=side(i);
      counts[s]!++;
      for(let k=0;k<9;k++) sums[s]![k]!+=out[i*9+k]!;
    }
    for(let i=0;i<count;i++) {
      const s=side(i);
      for(let k=0;k<9;k++) out[i*9+k]=sums[s]![k]!/counts[s]!;
    }
  }
  return out;
}

// Split between the two halves of the base suit.
export const garmentGLSL=`
  float waistLine(vec3 p) { return p.y-1.025+.009*smoothstep(.035,.165,abs(p.x)); }
`;

// Hairline in the source head's rest pose. The head is centred near z=.06;
// the ears stand out past |x|=.082 between z=0 and z=.1.
export const hairGLSL=`
  float hairMask(vec3 p) {
    float ax=abs(p.x), zc=p.z-.06;
    float front=1.741-.017*smoothstep(.014,.054,ax)-.067*smoothstep(.048,.079,ax);
    front+=.003*sin(92.*p.x)+.0014*sin(251.*p.x);
    float line=mix(mix(1.604,1.663,smoothstep(-.087,-.026,zc)),front,smoothstep(.03,.06,zc));
    float ear=smoothstep(.082,.085,ax)*(1.-smoothstep(1.695,1.71,p.y))*step(-.07,zc)*step(zc,.045);
    return smoothstep(line-.006,line+.011,p.y)*(1.-ear);
  }
`;

export function hairMask([x,y,z]:[number,number,number]) {
  const smooth=T.MathUtils.smoothstep, ax=Math.abs(x), zc=z-.06;
  const front=1.741-.017*smooth(ax,.014,.054)-.067*smooth(ax,.048,.079);
  const back=1.604+.059*smooth(zc,-.087,-.026);
  const line=back+(front-back)*smooth(zc,.03,.06);
  return y>line-.012 && !(ax>.085 && y<1.695 && zc>-.07 && zc<.045);
}

// A short-hair shell over the scalp triangles of the skin. It shares the
// skin's vertex buffers, so shape edits and skinning carry over.
export function hairShell(skin:T.SkinnedMesh) {
  const g=new T.BufferGeometry(), source=skin.geometry;
  for(const name of ["position","normal","skinIndex","skinWeight","headRest"]) g.setAttribute(name,source.getAttribute(name));
  const rest=source.getAttribute("headRest"), ix=source.index!;
  const keep:number[]=[];
  const at=(i:number):[number,number,number]=>[rest.getX(i),rest.getY(i),rest.getZ(i)];
  for(let i=0;i<ix.count;i+=3) {
    const tri=[ix.getX(i),ix.getX(i+1),ix.getX(i+2)];
    if(tri.some(v=>hairMask(at(v)))) keep.push(...tri);
  }
  g.setIndex(keep);
  const thickness={value:0}, tint={value:new T.Color()};
  const material=new T.MeshStandardMaterial({roughness:.78,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  material.onBeforeCompile=shader=>{
    shader.uniforms.thickness=thickness;
    shader.uniforms.tint=tint;
    shader.vertexShader=`attribute vec3 headRest; varying vec3 headP; uniform float thickness;
      ${hairGLSL}\n`+shader.vertexShader.replace("#include <skinning_vertex>",`
      headP=headRest;
      // Push out from the skull centre: split seam vertices move together.
      transformed+=normalize(headRest-vec3(0.,1.66,.06))*thickness*hairMask(headRest-vec3(0.,.018,0.))*(.4+.6*smoothstep(1.67,1.754,headRest.y));
      #include <skinning_vertex>`);
    shader.fragmentShader=`varying vec3 headP; uniform vec3 tint; uniform float thickness;
      ${hairGLSL}\n`+shader.fragmentShader.replace("#include <color_fragment>",`#include <color_fragment>
      vec3 cell=floor(vec3(headP.x*2150.,headP.y*1360.,headP.z*2150.));
      float grain=fract(sin(dot(cell,vec3(12.9898,78.233,37.719)))*43758.5453);
      float density=hairMask(headP);
      if(density<.006+.52*grain) discard;
      float tintGrain=mix(.54,grain,1.-smoothstep(.001,.003,length(fwidth(headP))));
      diffuseColor.rgb=tint*(.41+.49*tintGrain)*mix(1.5,1.,density)*(thickness<.003 ? .85 : 1.);`)
      .replace("#include <opaque_fragment>","outgoingLight-=totalSpecular*.72;\n#include <opaque_fragment>");
  };
  const mesh=new T.SkinnedMesh(g,material);
  mesh.name="Short hair";
  mesh.frustumCulled=false;
  mesh.bind(skin.skeleton,skin.bindMatrix);
  skin.parent!.add(mesh);
  return {
    apply(depth:number,color:number) {
      mesh.visible=depth>0;
      thickness.value=depth;
      tint.value.setHex(color);
    },
  };
}
