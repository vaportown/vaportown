import {MathUtils, Vector3, type SkinnedMesh} from "three";
import {type contactPalette} from "./fitness-contact-palette";

const {smoothstep:smooth}=MathUtils;
const {min,max}=Math;

// In flexion the forearm can approach the biceps from outside the
// sleeve. Lift the open band towards the shoulder before the forearm
// can get between courses, sharing the shortening around the opening.
type Read=ReturnType<ReturnType<typeof contactPalette>>;
export function poloPressure(mesh:SkinnedMesh,arm:SkinnedMesh,pins:Set<number>,samples:Set<number>) {
  const g=mesh.geometry,surface=arm.geometry;
  const p=g.getAttribute("position"),cut=g.getAttribute("cutPosition"),chart=g.getAttribute("panelCut");
  const skin=surface.getAttribute("position");
  const {bones,boneInverses}=mesh.skeleton;
  const a=new Vector3(),up=new Vector3(),origin=new Vector3(),q=new Vector3();
  const sides=["Left","Right"].map(side=>{
    const sign=side==="Left" ? 1 : -1;
    const bone=(name:string)=>bones.findIndex(b=>b.name===side+name);
    const shoulder=bone("Arm"),elbow=bone("ForeArm"),wrist=bone("Hand");
    const joint=(id:number)=>new Vector3().setFromMatrixPosition(boneInverses[id]!.clone().invert());
    const pivot=joint(elbow),axis=joint(shoulder).sub(pivot).normalize();
    const lower=joint(wrist).sub(pivot).normalize();
    const targets:number[]=[],edge:number[]=[];
    for(let i=0;i<skin.count;i++) {
      if(skin.getX(i)*sign<.234) continue;
      q.fromBufferAttribute(skin,i).sub(pivot);
      const h=q.dot(lower);
      if(h<.024 || h>.157) continue;
      targets.push(i);
      samples.add(i);
    }
    for(let i=0;i<p.count;i++) {
      if(cut.getX(i)*sign<.113 || chart.getW(i)!==.5 || chart.getZ(i)>.0001) continue;
      edge.push(i);
      pins.add(i);
    }
    // Store the neighbourhood by rim station. A curl usually loads
    // only a few centimetres of the inside edge. Unloaded stations
    // need no traversal, and each stitch moves at most once.
    const contacts:number[]=[],cost:number[]=[],start=[0],patch:number[]=[];
    for(let i=0;i<p.count;i++) if(cut.getX(i)*sign>.131 && cut.getY(i)>1.111) patch.push(i);
    for(const id of edge) {
      a.fromBufferAttribute(cut,id);
      for(const i of patch) {
        const loss=3.35*q.fromBufferAttribute(cut,i).distanceToSquared(a);
        if(loss>.032) continue;
        contacts.push(i);
        cost.push(loss);
      }
      start.push(contacts.length);
    }
    return {axis,shoulder,elbow,wrist,targets,edge,start,
      contacts:Uint32Array.from(contacts),cost:Float32Array.from(cost),
      rim:new Float64Array(3*edge.length),posed:new Float32Array(3*targets.length)};
  });
  const travel=new Float32Array(p.count),live=new Uint32Array(p.count);
  const point=(i:number,v:Vector3)=>v.setFromMatrixPosition(bones[i]!.matrixWorld).applyMatrix4(mesh.bindMatrixInverse);
  return (read:Read,cloth:Read)=>{
    for(const {axis,shoulder,elbow,wrist,targets,edge,contacts,cost,start,rim,posed} of sides) {
      point(elbow,origin);
      point(shoulder,up).sub(origin).normalize();
      const flex=smooth(point(wrist,a).sub(origin).normalize().dot(up),-.765,-.13);
      if(!flex) continue;
      // Exclude points behind the lowest cuff station. None can
      // contribute to the maximum below, even on a narrow forearm.
      let bottom=Infinity,count=0;
      for(let j=0;j<edge.length;j++) {
        cloth(edge[j]!,a).toArray(rim,j*3);
        bottom=min(bottom,a.dot(up));
      }
      for(let k=0;k<targets.length;k++) {
        read(targets[k]!,q);
        if(q.dot(up)<bottom-.00681) continue;
        q.toArray(posed,count);
        count+=3;
      }
      if(!count) continue;
      let loaded=0;
      for(let j=0;j<edge.length;j++) {
        const v=a.fromArray(rim,j*3);
        let rise=-.001;
        for(let k=0;k<count;k+=3) {
          const x=posed[k]!-v.x,y=posed[k+1]!-v.y,z=posed[k+2]!-v.z;
          const d=x*x+y*y+z*z;
          if(d>.065**2) continue;
          const h=x*up.x+y*up.y+z*up.z;
          // Project the opposing arm along the humerus. A short
          // paraboloid bridges individual triangles of the forearm.
          const gap=.0068+h-17*(d-h*h);
          rise=max(rise,gap*(1-smooth(d,.036**2,.065**2))-.001);
        }
        if(rise<=-.001) continue;
        const take=(min(.03,rise)+.001)*flex;
        for(let k=start[j]!;k<start[j+1]!;k++) {
          const shift=take-cost[k]!;
          const i=contacts[k]!;
          if(shift<=travel[i]!) continue;
          if(!travel[i]) live[loaded++]=i;
          travel[i]=shift;
        }
      }
      for(let j=0;j<loaded;j++) {
        const i=live[j]!,shift=travel[i]!;
        travel[i]=0;
        q.fromBufferAttribute(p,i).addScaledVector(axis,shift>.002 ? shift-.001 : 250*shift*shift);
        p.setXYZ(i,q.x,q.y,q.z);
      }
    }
  };
}
