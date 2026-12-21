import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { segmentField } from "./fitness-layers";

// The lineup replaces these three surfaces. Drop their color maps before
// decoding the shared rig, keeping the suit's normal map for the jersey.
export function lineupLoader() {
  const replaced=new Set(["Human.high-poly","Human.ponytail01","Human.female_casualsuit01"]);
  return new GLTFLoader().register(parser=>({
    name:"lineupMaterials",
    beforeRoot() {
      for(const material of parser.json.materials??[]) {
        if(replaced.has(material.name)) delete material.pbrMetallicRoughness?.baseColorTexture;
      }
      return null;
    },
  }));
}

export function cloneRig(template:T.Group) {
  const model=clone(template);
  let skin:T.SkinnedMesh|undefined;
  model.traverse(node=>{
    if(!(node instanceof T.SkinnedMesh)) return;
    const source=node.geometry;
    node.geometry=source.clone();
    node.material=node.material.clone();
    if(node.material.name==="Human.body") skin=node;
    // Each face can append targets. Only the imported eye, brow, and
    // lash deltas are read-only. The skin deltas change at the shoulder.
    if(/high-poly|eyebrows|eyelashes/.test(node.material.name)) {
      for(const key of ["position","normal"] as const) {
        const deltas=source.morphAttributes[key];
        if(deltas) node.geometry.morphAttributes[key]=deltas.slice();
      }
    }
  });
  if(!skin) throw Error("Missing skin");
  return {model,skin};
}

// Piecewise registration between the atlas centerline and MPFB's bind joints.
// Atlas coordinates are reference landmarks, not estimates of a person's anatomy.
export function registration(skeleton:T.Skeleton,side:"Left"|"Right") {
  const sign=side==="Left" ? 1 : -1;
  const names=["Hips",side+"UpLeg",side+"Leg",side+"Foot"];
  const ids=names.map(name=>skeleton.bones.findIndex(b=>b.name===name));
  if(ids.includes(-1)) throw Error("Missing leg joint");
  const joints=ids.map(i=>new T.Vector3().setFromMatrixPosition(skeleton.boneInverses[i]!.clone().invert()));
  const landmarks=[
    new T.Vector3(.084*sign,.861,-.017),
    new T.Vector3(.084*sign,.441,-.027),
    new T.Vector3(.085*sign,.076,-.033),
  ];
  const axis=new T.Vector3();
  function map(point:T.Vector3) {
    const i=point.y>.441 ? 0 : 1;
    const a=landmarks[i]!, b=landmarks[i+1]!;
    const t=(point.y-a.y)/(b.y-a.y);
    axis.lerpVectors(a,b,t);
    const x=point.x-axis.x,z=point.z-axis.z;
    const height=point.y;
    point.lerpVectors(joints[i+1]!,joints[i+2]!,t);
    point.x+=x;
    point.z+=z;
    if(height<.076) point.y=joints[3]!.y*height/.076;
    return point;
  }
  return {ids,landmarks,map};
}

export async function loadLegs(signal:AbortSignal) {
  const regions=await Promise.all(["legs","feet"].map(async id=>{
    const response=await fetch(`/npc/${id}.bin`,{signal});
    if(!response.ok || !response.body) throw Error("Atlas unavailable");
    const data=await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    const {scene}=await new GLTFLoader().parseAsync(data,"");
    scene.updateMatrixWorld(true);
    return scene.children;
  }));
  const unique=new Map<string,T.Mesh>();
  for(const n of regions.flat()) if(n instanceof T.Mesh && !unique.has(n.name) &&
    ["muscle","bone"].includes(n.userData.kind)) unique.set(n.name,n);
  return [...unique.values()];
}

// One draw call per layer. Reuse the same indexed bind surface when changing
// subjects; all nine rigs have identical joint order and inverse bind matrices.
export function registerLegs(parts:T.Mesh[],skeleton:T.Skeleton) {
  const left=registration(skeleton,"Left"),right=registration(skeleton,"Right");
  const geometry=new T.BufferGeometry();
  const count=parts.reduce((n,m)=>n+m.geometry.getAttribute("position").count,0);
  const positions=new T.BufferAttribute(new Float32Array(3*count),3);
  const colors=new T.BufferAttribute(new Float32Array(3*count),3);
  const joints=new T.BufferAttribute(new Uint16Array(4*count),4);
  const weights=new T.BufferAttribute(new Float32Array(4*count),4);
  const indices=new Uint32Array(parts.reduce((n,m)=>n+m.geometry.index!.count,0));
  let offset=0,cursor=0;
  const point=new T.Vector3();
  for(const part of parts) {
    const g=part.geometry, p=g.getAttribute("position"), ix=g.index!;
    const name:string=part.userData.source_name;
    const leg=name.endsWith("r") ? right : left;
    const bone=part.userData.kind==="bone";
    const color=new T.Color(bone ? 0xeadbbd : /tendon|tract|retinaculum/i.test(name) ? 0xe1cead : 0x9a3a31);
    const mirror=part.matrixWorld.determinant()<0;
    const [hips,thigh,shin,foot]=leg.ids as [number,number,number,number];
    for(let i=0;i<p.count;i++) {
      point.fromBufferAttribute(p,i).applyMatrix4(part.matrixWorld);
      const h=point.y;
      leg.map(point);
      const j=offset+i;
      positions.setXYZ(j,point.x,point.y,point.z);
      colors.setXYZ(j,color.r,color.g,color.b);
      joints.setXYZW(j,hips,thigh,shin,foot);
      if(bone) {
        const id=/Hip bone|Sacrum/.test(name) ? hips : /Femur|Patella/.test(name) ? thigh :
          /Tibia|Fibula/.test(name) ? shin : foot;
        joints.setX(j,id);
        weights.setX(j,1);
      } else {
        const hip=T.MathUtils.smoothstep(h,.755,.87);
        const knee=T.MathUtils.smoothstep(h,.357,.516);
        const ankle=T.MathUtils.smoothstep(h,.045,.117);
        weights.setXYZW(j,hip,knee-hip,ankle-knee,1-ankle);
      }
    }
    for(let i=0;i<ix.count;i+=3) {
      indices[cursor++]=offset+ix.getX(i);
      indices[cursor++]=offset+ix.getX(i+(mirror ? 2 : 1));
      indices[cursor++]=offset+ix.getX(i+(mirror ? 1 : 2));
    }
    offset+=p.count;
  }
  geometry.setAttribute("position",positions);
  geometry.setAttribute("color",colors);
  geometry.setAttribute("skinIndex",joints);
  geometry.setAttribute("skinWeight",weights);
  geometry.setIndex(new T.BufferAttribute(indices,1));
  segmentField(geometry,skeleton);
  geometry.computeVertexNormals();
  const material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.55});
  const shift={value:0};
  material.onBeforeCompile=shader=>{
    shader.uniforms.kneeShift=shift;
    shader.vertexShader="varying float restY; attribute vec3 segmentOffset; uniform float kneeShift;\n"+shader.vertexShader.replace("#include <begin_vertex>",
      "#include <begin_vertex>\nrestY=position.y;transformed+=segmentOffset*kneeShift;");
    shader.fragmentShader="varying float restY;\n"+shader.fragmentShader.replace("#include <color_fragment>",
      "#include <color_fragment>\nif(restY>.801) discard;");
  };
  const mesh=new T.SkinnedMesh(geometry,material);
  mesh.frustumCulled=false;
  return Object.assign(mesh,{shift});
}
