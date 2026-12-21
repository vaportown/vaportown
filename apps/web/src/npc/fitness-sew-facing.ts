import { BufferAttribute, BufferGeometry, type Color, DoubleSide, MeshStandardMaterial, SkinnedMesh,
  Uint16BufferAttribute, Vector3 } from "three";
import { contourShader, type bindContours } from "./fitness-layers";

type Field=ReturnType<typeof bindContours>;

// A view down the sleeve can pass between the arm and its aperture.
// Roll the edge over and sew a tapered facing on the inside. The first
// course shares the cuff's exact position, joints, and skin weights.
export function sleeveFacing(tee:SkinnedMesh,field:Field,tint:Color) {
  let facing:ReturnType<typeof turn>|undefined;
  return (visible:boolean)=>{
    if(facing) facing.mesh.visible=visible;
    if(!visible) return;
    facing??=turn(tee,field);
    facing.fit(tint);
  };
}

const roll=[
  [0,0,1],[.0007,.00073,1.05],[.00155,.0004,.96],
  [.00196,-.0007,.85],[.00143,-.0021,.67],[-.0045,-.0033,.51],
  [-.012,-.0074,.35],[-.022,-.0165,.27],
] as const;

const belt=[
  [0,0,.84],[.00067,.00027,.88],[.00122,-.00004,.84],
  [.00141,-.00111,.74],[.00106,-.00254,.68],[.00041,-.00375,.59],
  [-.00212,-.00551,.53],[-.0077,-.00736,.42],
] as const;

type Opening="sleeve"|"waist"|"jacket";
export function cuffEdges(base:BufferGeometry,mode:Opening="sleeve") {
  const p=base.getAttribute("position"),uv=base.getAttribute("uv");
  const cut=base.getAttribute("binding"),ix=base.index!.array;
  const opening=(i:number)=>cut.getX(i)===0 && (mode==="jacket"
    ? uv.getY(i)<.431 && p.getY(i)>.91 && p.getY(i)<1.14 : mode==="waist"
    ? uv.getY(i)>.431 && p.getY(i)>.943 && p.getY(i)<1.13
    : uv.getY(i)>.461 && p.getY(i)>1.14 && Math.abs(p.getX(i))>.14);
  const edges=new Map<number,[number,number]>();
  for(let j=0;j<ix.length;j++) {
    const a=ix[j]!,b=ix[j%3===2 ? j-2 : j+1]!;
    if(!opening(a) || !opening(b)) continue;
    const key=Math.min(a,b)*p.count+Math.max(a,b);
    if(!edges.delete(key)) edges.set(key,[a,b]);
  }
  return edges;
}

export function waistFacing(tee:SkinnedMesh,field:Field) {return turn(tee,field,"waist");}
export function jacketFacing(tee:SkinnedMesh,field:Field) {return turn(tee,field,"jacket");}

function turn(tee:SkinnedMesh,field:Field,mode:Opening="sleeve") {
  const jacket=mode==="jacket",waist=mode==="waist";
  const base=tee.geometry,p=base.getAttribute("position");
  const edges=cuffEdges(base,mode),course=waist ? belt : roll;
  const slots=new Map<string,number>(),rows=course.length;
  const vertices:number[]=[],triangles:number[]=[];
  function add(i:number) {
    const key=[p.getX(i),p.getY(i),p.getZ(i)].map(t=>Math.round(t*1.e5)).join("/");
    if(!slots.has(key)) {
      slots.set(key,rows*vertices.length);
      vertices.push(i);
    }
    return slots.get(key)!;
  }
  for(const [a,b] of edges.values()) {
    const i=add(a),j=add(b);
    if(i===j) continue;
    for(let k=0;k<rows-1;k++) triangles.push(j+k,i+k,i+k+1,j+k,i+k+1,j+k+1);
  }
  const count=vertices.length*rows,geometry=new BufferGeometry().setIndex(triangles);
  const float=(n:number)=>new BufferAttribute(new Float32Array(count*n),n);
  const position=float(3),shade=float(3),joints=new Uint16BufferAttribute(new Uint16Array(count*4),4);
  const weight=float(4),proximity=float(3);
  geometry.setAttribute("position",position);
  geometry.setAttribute("color",shade);
  geometry.setAttribute("skinIndex",joints).setAttribute("skinWeight",weight);
  geometry.setAttribute("proximity",proximity).setAttribute("segmentOffset",float(3));
  const outerJoint=base.getAttribute("skinIndex"),outerLoad=base.getAttribute("skinWeight");
  const source=base.getAttribute("proximity");
  const material=new MeshStandardMaterial({roughness:.84,vertexColors:true,side:DoubleSide});
  const drape=jacket ? float(3) : undefined,delta=jacket ? float(3) : undefined;
  if(drape && delta) {
    geometry.setAttribute("draped",drape).setAttribute("clothDelta",delta);
    material.onBeforeCompile=shader=>{
      contourShader(shader,field);
      shader.vertexShader="attribute vec3 draped,clothDelta;\n"+
        shader.vertexShader.replace("#include <skinning_vertex>",
          "transformed+=draped;\n#include <skinning_vertex>\ntransformed+=clothDelta;");
    };
  } else material.onBeforeCompile=shader=>contourShader(shader,field);
  const mesh=new SkinnedMesh(geometry,material);
  mesh.name=jacket ? "Jacket facing" : waist ? "Waistband facing" : "Sleeve facings";
  mesh.bind(tee.skeleton,tee.bindMatrix);
  mesh.receiveShadow=true;
  mesh.frustumCulled=false;
  tee.parent!.add(mesh);
  const {bones,boneInverses}=tee.skeleton;
  const pivot=(name:string)=>new Vector3().setFromMatrixPosition(
    boneInverses[bones.findIndex(b=>b.name===name)]!.clone().invert());
  const arms=["Left","Right"].map(side=>{
    const root=pivot(side+"Arm"),axis=pivot(side+"ForeArm").sub(root).normalize();
    return {root,axis};
  });
  const point=new Vector3(),direction=new Vector3(),q=new Vector3(),up=new Vector3(0,jacket ? -1 : 1,0);
  const relaxed=jacket ? float(3) : undefined;
  const copy=(target:BufferAttribute,name:string)=>{
    const attr=base.getAttribute(name);
    for(let j=0;j<vertices.length;j++) {
      const i=vertices[j]!,x=attr.getX(i),y=attr.getY(i),z=attr.getZ(i);
      for(let k=0;k<rows;k++) target.setXYZ(j*rows+k,x,y,z);
    }
    target.needsUpdate=true;
  };
  return {mesh,move() {
    if(delta && mesh.visible) copy(delta,"clothDelta");
  },fit(tint:Color) {
    material.color.copy(tint);
    if(jacket) material.color.multiplyScalar(.61);
    if(drape) copy(drape,"draped");
    vertices.forEach((id,slot)=>{
      point.fromBufferAttribute(p,id);
      const arm=arms[Number(point.x<0)]!;
      const axis=waist || jacket ? up : arm.axis;
      if(waist || jacket) direction.fromBufferAttribute(base.getAttribute("normal"),id);
      else direction.subVectors(point,arm.root);
      direction.addScaledVector(axis,-direction.dot(axis)).normalize();
      for(let k=0;k<rows;k++) {
        const [length,depth,value]=course[k]!,i=rows*slot+k;
        q.copy(point).addScaledVector(axis,length).addScaledVector(direction,depth);
        position.setXYZ(i,q.x,q.y,q.z);
        if(drape && relaxed) relaxed.setXYZ(i,q.x+drape.getX(i),q.y+drape.getY(i),q.z+drape.getZ(i));
        shade.setXYZ(i,value,value,value);
        for(let j=0;j<4;j++) {
          joints.setComponent(i,j,outerJoint.getComponent(id,j));
          weight.setComponent(i,j,outerLoad.getComponent(id,j));
        }
        proximity.setXYZ(i,source.getX(id),source.getY(id),source.getZ(id));
      }
    });
    for(const attr of [position,shade,joints,weight,proximity]) attr.needsUpdate=true;
    if(relaxed) geometry.setAttribute("position",relaxed);
    geometry.computeVertexNormals();
    if(relaxed) geometry.setAttribute("position",position);
  }};
}
