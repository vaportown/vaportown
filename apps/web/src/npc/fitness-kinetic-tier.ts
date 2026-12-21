import { Vector3, type Matrix4, type SkinnedMesh } from "three";
import { waistPalette, type LapPose } from "./fitness-lap";

// The widest points on a deep flounce need not coincide with its side
// seam. A sphere through a ruffle's outermost point would push a wrist
// almost as far out several rows above it. Fit horizontal sections to
// the posed pattern and find the nearest separating direction instead.
const directions=32,step=.014,round=.023;
const x=new Float64Array(directions),z=new Float64Array(directions);
for(let i=0;i<directions;i++) {
  x[i]=Math.cos(i*2*Math.PI/directions);
  z[i]=Math.sin(i*2*Math.PI/directions);
}
export function tierContact(mesh:SkinnedMesh) {
  const p=mesh.geometry.getAttribute("cutPosition")??mesh.geometry.getAttribute("position");
  // Retain one support point per angle and height in the neutral cut.
  // The woven cut carries its own joint indices, so a step moves the
  // flare with the skirt, independently of the width of the thigh.
  const sectors=new Map<number,number>();
  const radius=(i:number)=>p.getX(i)**2+p.getZ(i)**2;
  for(let i=0;i<p.count;i++) {
    const y=p.getY(i);
    if(y<.536 || y>1.135)continue;
    const theta=Math.atan2(p.getZ(i),p.getX(i));
    const index=Math.round(theta*48/(2*Math.PI))+64*Math.round(y/.012);
    const q=sectors.get(index);
    if(q===undefined || radius(i)>radius(q)) sectors.set(index,i);
  }
  const vertices=Array.from(sectors.values());
  const temp=new Vector3(),n=108;
  const neutral=(i:number)=>mesh.applyBoneTransform(i,temp.fromBufferAttribute(p,i)).applyMatrix4(mesh.matrixWorld);
  const sections=new Float32Array(n*directions);
  function moving(pose:LapPose) {
    const palette=waistPalette(mesh.skeleton,pose);
    const surface=palette.select(mesh.geometry,.536,true,Infinity);
    return {pose,update:palette.update,point:surface.articulated};
  }
  let live:ReturnType<typeof moving>|undefined;
  function project(point:(i:number)=>Vector3) {
    sections.fill(-Infinity);
    for(const i of vertices) {
      const v=point(i);
      const lo=Math.max(0,Math.ceil((v.y-round)/step));
      const hi=Math.min(n-1,Math.floor((v.y+round)/step));
      // A rounded vertical kernel covers the gap between courses
      // and shrinks the allowance near a free edge. The 16 mm
      // target includes room for the moving weave and the fingers.
      for(let row=lo;row<=hi;row++) {
        const dy=row*step-v.y;
        const pad=Math.sqrt(Math.max(0,round*round-dy*dy))-.007;
        for(let a=0,j=row*directions;a<directions;a++,j++)
          sections[j]=Math.max(sections[j]!,x[a]!*v.x+z[a]!*v.z+pad);
      }
    }
  }
  return {
    update(){project(neutral);},
    drape(pose:LapPose,inverse:Matrix4) {
      if(live?.pose!==pose) live=moving(pose);
      live.update(inverse);
      project(live.point);
    },
    depth(point:Vector3,normal:Vector3,loft=0) {
      const y=point.y/step,j=Math.floor(y),t=y-j;
      if(j<0 || j>=n-1 || !Number.isFinite(sections[j*directions]!+sections[(j+1)*directions]!)) return 0;
      let distance=-Infinity,axis=0;
      for(let a=0,i=j*directions;a<directions;a++,i++) {
        const radius=sections[i]!*(1-t)+sections[i+directions]!*t;
        const gap=x[a]!*point.x+z[a]!*point.z-radius-loft;
        if(gap>=0)return 0;
        if(gap>distance) {distance=gap;axis=a;}
      }
      if(!Number.isFinite(distance))return 0;
      normal.set(x[axis]!,0,z[axis]!);
      return -distance;
    },
  };
}
