import { gaitAt, contactControls } from "./fitness-gait";
import { MathUtils, Matrix4, Quaternion, Vector3, type BufferGeometry, type Skeleton, type SkinnedMesh } from "three";
import { sampleCapture, type FootPlacement, type Recording } from "./fitness-capture";

// For a point p and a toe weight w, store w(p - toe) and the remainder
// p - ankle - w(p - toe). These two vectors rotate independently about
// the toe and ankle. Projection then needs no scene graph or mesh update.
export function soleProfile(geometry:BufferGeometry,skeleton:Skeleton,bare=false) {
  const pos=geometry.getAttribute("position"),indices=geometry.getAttribute("skinIndex");
  const weight=geometry.getAttribute("skinWeight");
  const pivot=(i:number)=>new Vector3().setFromMatrixPosition(skeleton.boneInverses[i]!.clone().invert());
  return ["Left","Right"].map((side,s)=>{
    const bone=(joint:string)=>skeleton.bones.findIndex(b=>b.name===side+joint);
    const joint=bone("ToeBase"),toe=pivot(joint),ankle=pivot(bone("Foot"));
    const rows:{heel:Vector3;ball:Vector3}[]=[];
    const marker=new Vector3();
    // Keep the lower envelope within small local patches. The original
    // sole may have thousands of interior and duplicate UV seam points.
    const cells=new Map<number,number>();
    let floor=Infinity;
    for(let i=0;i<pos.count;i++) {
      marker.fromBufferAttribute(pos,i);
      if(marker.x*(1-2*s)<=0 || marker.y>(bare ? .095 : .044)) continue;
      floor=Math.min(floor,marker.y);
      const key=bare ? i : Math.round(marker.x*170)*256+Math.round(marker.z*170);
      const other=cells.get(key);
      if(other===undefined || pos.getY(other)>marker.y) cells.set(key,i);
    }
    if(!cells.size) throw Error("Missing foot support");
    for(const i of cells.values()) {
      marker.fromBufferAttribute(pos,i);
      let w=0;
      for(let k=0;k<4;k++) if(indices.getComponent(i,k)===joint) w+=weight.getComponent(i,k);
      const ball=marker.clone().sub(toe).multiplyScalar(w);
      rows.push({heel:marker.clone().sub(ankle).sub(ball),ball});
    }
    const heelRotation=new Matrix4(),toeRotation=new Matrix4();
    return {
      floor,
      buffer:()=>rows.map(()=>new Vector3()),
      project(foot:Quaternion,toes:Quaternion,out?:Vector3[]) {
        // Most queries ask for height alone. Rotate the up row once
        // per joint, avoiding two quaternion products per sole point.
        const f=heelRotation.makeRotationFromQuaternion(foot).elements;
        const t=toeRotation.makeRotationFromQuaternion(toes).elements;
        let low=Infinity;
        for(let i=0;i<rows.length;i++) {
          const {heel:a,ball:b}=rows[i]!;
          const y=f[1]*a.x+f[5]*a.y+f[9]*a.z+t[1]*b.x+t[5]*b.y+t[9]*b.z;
          if(y<low) low=y;
          if(out) out[i]!.set(
            f[0]*a.x+f[4]*a.y+f[8]*a.z+t[0]*b.x+t[4]*b.y+t[8]*b.z,y,
            f[2]*a.x+f[6]*a.y+f[10]*a.z+t[2]*b.x+t[6]*b.y+t[10]*b.z);
        }
        return low;
      },
    };
  });
}

type Sole=ReturnType<typeof soleProfile>[number];
type Frame={ankle:Vector3;gap:number;shift:Vector3;step:Vector3};

// Solve once per clip and shoe for arbitrary playback order. The recording
// describes the height above a bare sole. Preserve that clearance, compute
// the shoe's rolling contact patch, then fit the new ankle before leg IK.
function solve(clip:Recording,bare:Sole,sole:Sole,side:number,rise:number) {
  const n=Math.round(clip.seconds*120);
  const data=new Float32Array(clip.frames.length/clip.count);
  const start=27+30*side;
  const frames:Frame[]=[];
  const foot=new Quaternion(),toes=new Quaternion();
  let prev=sole.buffer(),here=sole.buffer(),lastY=0;
  for(let i=-1;i<n;i++) {
    sampleCapture(clip,(i+n)%n/n,data);
    foot.fromArray(data,start+16);
    toes.fromArray(data,start+20);
    const ankle=new Vector3().fromArray(data,start+24);
    const low=sole.project(foot,toes,here);
    const gap=Math.max(0,ankle.y+(sole===bare ? low : bare.project(foot,toes))-.0005);
    if(i>=0) {
      const shift=new Vector3(0,gap-low-rise-ankle.y,0);
      const step=new Vector3();
      let total=0;
      for(let k=0;k<here.length;k++) {
        const a=prev[k]!,b=here[k]!;
        const h=Math.max(a.y-lastY,b.y-low);
        const w=Math.max(0,1-h/.004);
        if(!w) continue;
        step.addScaledVector(a,w).addScaledVector(b,-w);
        total+=w;
      }
      if(total) step.divideScalar(total);
      step.z-=clip.distance/n;
      frames.push({ankle,gap,step,shift});
    }
    lastY=low;
    [prev,here]=[here,prev];
  }
  const at=(k:number)=>frames[MathUtils.euclideanModulo(k,n)]!;
  const startAir=frames.findIndex(f=>f.gap>.006);
  const shifts=frames.map(f=>f.shift);
  if(startAir<0) return shifts;
  // Anchor mid-stance. Integrate the relative tangential motion out to
  // heel strike and toe-off, then release it in the next swing.
  for(let i=startAir+1;i<startAir+n;i++) {
    if(at(i).gap>.006) continue;
    const first=i;
    while(at(i+1).gap<=.006) i++;
    const center=Math.round((i+first)/2);
    for(const dir of [-1,1]) {
      const end=dir===1 ? i : first;
      for(let j=center;j!==end;j+=dir) {
        const a=at(j),b=at(j+dir),step=dir===1 ? b.step : a.step;
        b.shift.x=a.shift.x+a.ankle.x+dir*step.x-b.ankle.x;
        b.shift.z=a.shift.z+a.ankle.z+dir*step.z-b.ankle.z;
      }
      const edge=at(end).shift;
      for(let k=1;k<16;k++) {
        if(at(end+dir*k).gap<=.006) break;
        const fade=1-MathUtils.smoothstep(k,0,16);
        const d=at(end+dir*k).shift;
        d.x+=fade*edge.x;
        d.z+=fade*edge.z;
      }
    }
  }
  return contactControls(shifts,i=>frames[i]!.gap);
}

export function fitSoles(bare:Sole[],shoes:Sole[],rise=-Math.min(...shoes.map(s=>s.floor))) {
  const cache=new WeakMap<Recording,Vector3[][]>(),offset=new Vector3();
  const fit:FootPlacement=(clip,phase,channels)=>{
    let pair=cache.get(clip);
    if(!pair) {
      pair=shoes.map((sole,s)=>solve(clip,bare[s]!,sole,s,rise));
      cache.set(clip,pair);
    }
    pair.forEach((rows,s)=>{
      gaitAt(rows,phase,offset);
      const j=27+30*s+24;
      channels[j]=channels[j]!+offset.x;
      channels[j+1]=channels[j+1]!+offset.y;
      channels[j+2]=channels[j+2]!+offset.z;
    });
  };
  fit.rise=rise;
  return {fit,rise};
}

// The recordings are referenced to the neutral sole. A change of
// body shape moves the plantar pads relative to the ankle, even
// without footwear. Refit against the new geometry, retaining the
// original clearance track. Face edits share this position buffer
// and must not invalidate a stride when the sole stayed unchanged.
export function bareContact({geometry,skeleton}:SkinnedMesh) {
  const soles=soleProfile(geometry,skeleton,true);
  const p=geometry.getAttribute("position");
  const buffer="data" in p ? p.data : p;
  const ids=Array.from({length:p.count},(_,i)=>i).filter(i=>p.getY(i)<.095);
  const rest=ids.map(i=>new Vector3().fromBufferAttribute(p,i));
  let version=buffer.version,current=fitSoles(soles,soles,0).fit;
  return {
    soles,
    fit() {
      if(version===buffer.version) return current;
      version=buffer.version;
      let changed=false;
      for(let k=0;k<ids.length;k++) {
        const i=ids[k]!,q=rest[k]!;
        if(q.x===p.getX(i) && q.y===p.getY(i) && q.z===p.getZ(i)) continue;
        q.fromBufferAttribute(p,i);
        changed=true;
      }
      if(changed) current=fitSoles(soles,soleProfile(geometry,skeleton,true),0).fit;
      return current;
    },
  };
}

// The ankle and toe joints sit above the sole and move independently
// during heel strike and toe-off. Follow the low surface under each
// joint instead, on the currently visible last. Allocate scratch space
// once per geometry and retain the live vertex indices across edits.
function patchSamples(geometry:BufferGeometry) {
  const p=geometry.getAttribute("position");
  const bins=Array.from({length:4},()=>new Map<number,number>());
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    if(y>.051) continue;
    const region=(x<0 ? 2 : 0)+(z>.065 ? 1 : 0);
    const key=Math.round(x*200)*256+Math.round(z*200);
    const cell=bins[region]!,j=cell.get(key);
    if(j===undefined || y<p.getY(j)) cell.set(key,i);
  }
  return bins.map(bin=>Array.from(bin.values(),i=>({i,v:new Vector3()})));
}

// Sample the same loaded regions when baking a motion. In that pass
// the rig is unscaled. Reuse its palette of bind-to-studio transforms,
// so there is no extra skinning pass or world update per sole point.
function patchProbe(mesh:SkinnedMesh,indices:ReadonlyMap<string,number>,groups:ReturnType<typeof patchSamples>,split=false) {
  const geometry=mesh.geometry,p=geometry.getAttribute("position");
  const id=geometry.getAttribute("skinIndex"),weight=geometry.getAttribute("skinWeight");
  const sets=split ? groups : [0,2].map(side=>[...groups[side]!,...groups[side+1]!]);
  const feet=sets.map(points=>points.map(({i,v})=>{
    const parts:{index:number;w:number}[]=[];
    for(let k=0;k<4;k++) {
      const w=weight.getComponent(i,k);
      if(!w) continue;
      const index=indices.get(mesh.skeleton.bones[id.getComponent(i,k)]!.name);
      if(index!==undefined) parts.push({index,w});
    }
    return {v,parts,rest:new Vector3().fromBufferAttribute(p,i).applyMatrix4(mesh.bindMatrix)};
  }));
  return (side:number,row:Matrix4[],out:Vector3)=>{
    const points=feet[side]!;
    let floor=Infinity;
    for(const {parts,v,rest:{x,y,z}} of points) {
      let a=0,b=0,c=0;
      for(let j=0;j<parts.length;j++) {
        const {index,w}=parts[j]!,e=row[index]!.elements;
        a+=w*(x*e[0]+y*e[4]+z*e[8]+e[12]);
        b+=w*(x*e[1]+y*e[5]+z*e[9]+e[13]);
        c+=w*(x*e[2]+y*e[6]+z*e[10]+e[14]);
      }
      v.set(a,b,c);
      floor=Math.min(floor,b);
    }
    let x=0,z=0,total=0;
    for(const {v} of points) {
      const w=1-MathUtils.smoothstep(v.y-floor,0,.008);
      x+=w*v.x;
      z+=w*v.z;
      total+=w;
    }
    return total ? out.set(x/total,floor,z/total) : out.setFromMatrixPosition(mesh.matrixWorld);
  };
}

export function soleProbe(mesh:SkinnedMesh,indices:ReadonlyMap<string,number>) {
  const read=patchProbe(mesh,indices,patchSamples(mesh.geometry));
  return (row:Matrix4[])=>({left:read(0,row,new Vector3()),right:read(1,row,new Vector3())});
}

// The flight fit runs before the shared palette is available. Build
// the four support patches from their own skinning transforms and
// refresh their bind positions when the body or shoe changes.
export function supportProbe(skin:SkinnedMesh,shoe?:SkinnedMesh) {
  const cache=new WeakMap<BufferGeometry,ReturnType<typeof patchSamples>>();
  cache.set(skin.geometry,patchSamples(skin.geometry));
  const points=[new Vector3(),new Vector3(),new Vector3(),new Vector3()] as const;
  function prepare(mesh:SkinnedMesh) {
    const {bones,boneInverses}=mesh.skeleton;
    let groups=cache.get(mesh.geometry);
    if(!groups) {
      groups=patchSamples(mesh.geometry);
      cache.set(mesh.geometry,groups);
    }
    const ids=mesh.geometry.getAttribute("skinIndex"),weight=mesh.geometry.getAttribute("skinWeight");
    const picked=new Set<number>();
    for(const group of groups) for(const {i} of group) for(let k=0;k<4;k++)
      if(weight.getComponent(i,k)>0) picked.add(ids.getComponent(i,k));
    const joints=Array.from(picked),indices=new Map(joints.map((id,i)=>[bones[id]!.name,i]));
    const row=joints.map(()=>new Matrix4()),read=patchProbe(mesh,indices,groups,true);
    return {
      geometry:mesh.geometry,
      sample() {
        for(let i=0;i<joints.length;i++) {
          const id=joints[i]!;
          row[i]!.multiplyMatrices(bones[id]!.matrixWorld,boneInverses[id]!);
        }
        for(let j=0;j<4;j++) read(j,row,points[j]!);
        return points;
      },
    };
  }
  let current:ReturnType<typeof prepare>|undefined;
  return {
    fit(){current=undefined;},
    sample(){
      const mesh=shoe?.visible && shoe.geometry.getAttribute("position")?.count ? shoe : skin;
      if(!current || current.geometry!==mesh.geometry) current=prepare(mesh);
      return current.sample();
    },
  };
}

// Call after updating world matrices, including any shoe lift. The
// four borrowed world points are left heel, left forefoot, right heel,
// right forefoot. Height is the sole minimum. Horizontal position is
// the centroid of the loaded patch, weighted over the lowest 8 mm.
export function contactPatches(skin:SkinnedMesh,footwear?:SkinnedMesh) {
  const points=[new Vector3(),new Vector3(),new Vector3(),new Vector3()] as const;
  const cache=new WeakMap<BufferGeometry,ReturnType<typeof patchSamples>>();
  cache.set(skin.geometry,patchSamples(skin.geometry));
  type Samples=ReturnType<typeof patchSamples>[number];
  return (draw?:(side:number,heel:Vector3,toe:Vector3,back:Samples,front:Samples)=>void)=>{
    const mesh=footwear?.visible && footwear.geometry.getAttribute("position")?.count ? footwear : skin;
    let patches=cache.get(mesh.geometry);
    if(!patches) {
      patches=patchSamples(mesh.geometry);
      cache.set(mesh.geometry,patches);
    }
    const m=mesh.matrixWorld.elements;
    const scale=Math.max(1e-6,Math.hypot(m[1],m[5],m[9]));
    for(let j=0;j<4;j++) {
      const group=patches[j]!,point=points[j]!;
      let low=Infinity;
      for(let k=0;k<group.length;k++) {
        const {i,v}=group[k]!;
        mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld);
        low=Math.min(low,v.y);
      }
      let x=0,z=0,total=0;
      for(let k=0;k<group.length;k++) {
        const v=group[k]!.v;
        const w=1-MathUtils.smoothstep(v.y-low,0,.008*scale);
        x+=w*v.x;
        z+=w*v.z;
        total+=w;
      }
      if(total) point.set(x/total,low,z/total);
      else point.setFromMatrixPosition(mesh.matrixWorld);
    }
    draw?.(0,points[0],points[1],patches[0]!,patches[1]!);
    draw?.(1,points[2],points[3],patches[2]!,patches[3]!);
    return points;
  };
}
