import { Quaternion, Vector3, type Matrix4, type SkinnedMesh } from "three";
import { gaitWeights } from "./fitness-gait";

// Anchor order is shared by the rendered tissue field and impact probes.
// Each ellipsoid selects an area of the neutral surface. It follows that
// same material patch through edits to muscle, mass and support.
function site(name:string,x:number,y:number,z:number,rx:number,ry:number,rz:number,pelvis=0,tilt=0) {
  // The chest's compliant axis runs upward and forward along the
  // projected panel. An oblique basis lets vertical loading transfer
  // into fore-aft motion. The upper arms turn in from the A-pose.
  const angle=name.endsWith("Arm") ? Math.sign(x)*Math.atan2(.53,.848) : 0;
  const rest=tilt ? new Quaternion(Math.sin(tilt/2),0,0,Math.cos(tilt/2)) :
    new Quaternion(0,0,Math.sin(angle/2),Math.cos(angle/2));
  // The shape is already loaded in upright stance. Express the
  // upward support in material coordinates so tilting a panel's shear
  // axis cannot change its gravity reference. The arm basis already
  // follows a hanging arm, unlike the abducted bind pose.
  const preload=new Vector3(0,Math.cos(tilt),-Math.sin(tilt));
  return {name,center:new Vector3(x,y,z),radius:new Vector3(rx,ry,rz),pelvis,rest,preload};
}
export const tissueSites=[
  site("Spine2",.078,1.28,.132,.068,.073,.079,0,.65),
  site("Spine",0,1.091,.114,.104,.103,.082),
  site("LeftUpLeg",.094,.91,-.082,.085,.083,.082,.69),
  site("RightUpLeg",-.094,.91,-.082,.085,.083,.082,.69),
  site("LeftUpLeg",.13,.708,.067,.074,.119,.081),
  site("RightUpLeg",-.13,.708,.067,.074,.119,.081),
  site("Spine2",-.078,1.28,.132,.068,.073,.079,0,.65),
  site("LeftArm",.276,1.292,.023,.062,.073,.061),
  site("RightArm",-.276,1.292,.023,.062,.073,.061),
  site("LeftLeg",.16,.343,-.018,.061,.095,.066),
  site("RightLeg",-.16,.343,-.018,.061,.095,.066),
];

// Acceleration relative to the upright, preloaded attachment.
export function gravityLoad(i:number,frame:Quaternion,out:Vector3) {
  out.copy(tissueSites[i]!.preload).applyQuaternion(frame);
  out.y-=1;
  return out.multiplyScalar(9.80665);
}

// Integrate over triangle area so a dense patch or a duplicated seam
// cannot dominate a nearby anchor. Keep the attachment below the surface
// by adding the change in centroid to its neutral position.
export function registerTissue(meshes:SkinnedMesh[]) {
  const a=new Vector3(),b=new Vector3(),c=new Vector3();
  const patches=meshes.map(({geometry})=>{
    const p=geometry.getAttribute("position"),ix=geometry.index!;
    const area=new Float64Array(p.count);
    for(let t=0;t<ix.count;t+=3) {
      const i=ix.getX(t),j=ix.getX(t+1),k=ix.getX(t+2);
      a.fromBufferAttribute(p,i);
      const w=b.fromBufferAttribute(p,j).sub(a).cross(c.fromBufferAttribute(p,k).sub(a)).length();
      area[i]=area[i]!+w;
      area[j]=area[j]!+w;
      area[k]=area[k]!+w;
    }
    return {p,area};
  });
  const mounts=tissueSites.map(s=>s.center.clone());
  const spread=tissueSites.map(()=>new Vector3(1,1,1));
  const fit=tissueSites.map(({center,radius,name,pelvis},id)=>{
    const origin=new Vector3(),square=new Vector3();
    let sum=0;
    const layers=patches.map(({p,area})=>{
      const ids:number[]=[],weights:number[]=[];
      for(let i=0;i<p.count;i++) {
        if(Math.abs(p.getY(i)-center.y)>1.8*radius.y) continue;
        a.fromBufferAttribute(p,i);
        const d2=b.subVectors(a,center).divide(radius).lengthSq();
        if(d2>3.24 || !area[i]) continue;
        const w=area[i]!*Math.exp(-1.7*d2);
        sum+=w;
        origin.addScaledVector(a,w);
        square.addScaledVector(b.subVectors(a,center).multiply(b),w);
        ids.push(i);
        weights.push(w);
      }
      return {p,ids,weights};
    });
    // Track the fitted patch's centered second moment. A
    // translation alone must not inflate the area that moves. A small
    // normalized prior keeps thin, almost planar samples well conditioned.
    if(!sum) return ()=>{};
    const prior=radius.clone().multiply(radius).multiplyScalar(.047);
    function variance(mean:Vector3,moment:Vector3) {
      b.copy(mean).divideScalar(sum).sub(center);
      return moment.divideScalar(sum).sub(b.multiply(b)).max(c.setScalar(0)).add(prior);
    }
    variance(origin,square);
    const size=(s:number)=>1+.35*Math.tanh((Math.sqrt(s)-1)/.47);
    return ()=>{
      const x=mounts[id]!.setScalar(0),q=spread[id]!.setScalar(0);
      for(const {p,ids,weights} of layers) for(let i=0;i<ids.length;i++) {
        a.fromBufferAttribute(p,ids[i]!);
        x.addScaledVector(a,weights[i]!);
        b.subVectors(a,center);
        q.addScaledVector(b.multiply(b),weights[i]!);
      }
      variance(x,q).divide(square);
      q.set(size(q.x),size(q.y),size(q.z));
      x.sub(origin).divideScalar(sum).add(center);
      if(name==="Spine2" || pelvis) {
        // Follow the projection of the loaded chest and seat. A soft
        // extremum remains continuous as a different vertex becomes the
        // highest point. Leave the drive just inside the worn patch.
        const sign=pelvis ? -1 : 1;
        let area=0;
        c.setScalar(0);
        for(const {p,ids,weights} of layers) for(let i=0;i<ids.length;i++) {
          a.fromBufferAttribute(p,ids[i]!);
          const gain=weights[i]!*Math.exp(sign*(a.z-x.z)/(pelvis ? .016 : .019));
          area+=gain;
          c.addScaledVector(a,gain);
        }
        c.divideScalar(area);
        x.lerp(c,pelvis ? .69 : .46);
        x.z=c.z+(pelvis ? .014 : -.010);
      }
    };
  });
  return {mounts,spread,fit(){for(const update of fit) update();}};
}

// The attachment basis is an orthonormal rotation, including for sites
// shared by pelvis and thigh. Linear matrix blends would stretch impulses.
export function materialFrame(i:number,bone:Matrix4,pelvis:Quaternion) {
  const s=tissueSites[i]!;
  const q=new Quaternion().setFromRotationMatrix(bone).normalize();
  if(s.pelvis) q.slerp(pelvis,s.pelvis);
  return q.multiply(s.rest);
}

// Work in one quaternion hemisphere on each interval. This remains
// smooth through the last-to-first sample even for a complete revolution.
export function frameAt(frames:Quaternion[],phase:number,out:Quaternion) {
  const n=frames.length,t=Number.isFinite(phase) ? (phase-Math.floor(phase))*n : 0;
  // Subtracting the floor of -1e-17 can round to exactly one.
  const k0=Math.floor(t),i=k0%n,weights=gaitWeights(t-k0),ref=frames[i]!;
  let x=0,y=0,z=0,w=0;
  for(let k=0;k<4;k++) {
    const q=frames[(i+k+n-1)%n]!,gain=ref.dot(q)<0 ? -weights[k]! : weights[k]!;
    x+=q.x*gain;
    y+=q.y*gain;
    z+=q.z*gain;
    w+=q.w*gain;
  }
  return out.set(x,y,z,w).normalize();
}
