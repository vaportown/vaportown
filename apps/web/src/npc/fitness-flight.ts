import { applyTurn, turnSurvey, yawPath, factorNormalMatrix } from "./fitness-momentum-turn";
import { supportProbe, soleProbe } from "./fitness-contact";
import { registerTissue } from "./fitness-tissue";
import { gaitWeights, gaitVector } from "./fitness-gait";
import type { FootPlacement } from "./fitness-capture";
import { MathUtils, Vector3, Vector4, type SkinnedMesh, type Object3D, type BufferAttribute, type InterleavedBufferAttribute } from "three";
import { headKey } from "./fitness-head";
import { actorScale } from "./fitness-physique";
import type { Profile } from "./roster";

// Integrate the closed bind shape in longitudinal sections. The limbs
// are spread in this pose. A ray through each cell of the x/y grid
// gives the back and front surface and their skin weights. Approximate
// the interior by linearly mixing the two weight fields along the ray.
// Keep mass and first and second moments at each joint. The
// estimate assumes uniform density and omits clothing, hair, and props.
export function moments(meshes:SkinnedMesh[],spacing=.009) {
  if(!meshes.length || !Number.isFinite(spacing) || spacing<.002)
    throw new RangeError("Invalid volume sampling grid");
  const {bones,boneInverses}=meshes[0]!.skeleton;
  // The expression pass sets the jaw and eyes after the body pose.
  // Integrate them with the skull so a prior phrase or glance cannot
  // perturb the next flight sample.
  const skull=bones.findIndex(b=>b.name==="Head");
  const rigid=bones.map((b,i)=>skull>=0 && /^(Jaw|LeftEye|RightEye)$/.test(b.name) ? skull : i);
  const second=new Float64Array(6*bones.length);
  const sums=bones.map(()=>new Vector4(0,0,0,0));
  // The scan and the fitted panel have different strides. Resolve the
  // view once per attribute. Preserve decoded values for packed data.
  function view(attribute:BufferAttribute|InterleavedBufferAttribute) {
    if(attribute.normalized || "isFloat16BufferAttribute" in attribute) {
      const stride=attribute.itemSize,data=new Float64Array(attribute.count*stride);
      for(let i=0;i<attribute.count;i++) {
        data[i*stride]=attribute.getX(i);
        data[i*stride+1]=attribute.getY(i);
        data[i*stride+2]=attribute.getZ(i);
        if(stride===4) data[i*stride+3]=attribute.getW(i);
      }
      return {data,stride,offset:0};
    }
    const data=attribute.array;
    return "isInterleavedBufferAttribute" in attribute ?
      {data,stride:attribute.data.stride,offset:attribute.offset} :
      {data,stride:attribute.itemSize,offset:0};
  }
  const sources=meshes.map(({geometry:g})=>({
    pos:view(g.getAttribute("position")),load:view(g.getAttribute("skinWeight")),joint:view(g.getAttribute("skinIndex")),
    ix:g.index!.array,
  }));
  type Hit={source:typeof sources[number];k:number;u:number;v:number;z:number};
  const a=new Vector3(),b=new Vector3(),c=new Vector3();
  function vertex(p:typeof sources[number]["pos"],i:number,q:Vector3) {
    const k=i*p.stride+p.offset;
    return q.set(p.data[k]!,p.data[k+1]!,p.data[k+2]!);
  }
  // Keep the previous first-hit order for integration. A compact grid of
  // 1-based indices replaces hashing each ray. Fall back to sparse
  // indices when spatially separated meshes leave a large empty region.
  const cells:{front:Hit;back:Hit}[]=[];
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  for(const {pos} of sources) for(let k=pos.offset;k<pos.data.length;k+=pos.stride) {
    minX=Math.min(minX,pos.data[k]!);
    minY=Math.min(minY,pos.data[k+1]!);
    maxX=Math.max(maxX,pos.data[k]!);
    maxY=Math.max(maxY,pos.data[k+1]!);
  }
  const left=Math.ceil(minX/spacing-.5),lower=Math.ceil(minY/spacing-.5);
  const width=Math.max(0,1+Math.floor(maxX/spacing-.5)-left);
  const height=Math.max(0,1+Math.floor(maxY/spacing-.5)-lower);
  const grid=width*height<1_048_576 ? new Int32Array(width*height) : [] as number[];
  for(const source of sources) {
    const {pos,ix}=source;
    for(let k=0;k<ix.length;k+=3) {
      vertex(pos,ix[k]!,a);
      vertex(pos,ix[k+1]!,b);
      vertex(pos,ix[k+2]!,c);
      const x0=Math.ceil(Math.min(a.x,b.x,c.x)/spacing-.5),x1=Math.max(a.x,b.x,c.x)/spacing-.5;
      const y0=Math.ceil(Math.min(a.y,b.y,c.y)/spacing-.5),y1=Math.max(a.y,b.y,c.y)/spacing-.5;
      if(x0>x1 || y0>y1) continue;
      b.sub(a);
      c.sub(a);
      const det=b.x*c.y-c.x*b.y;
      if(Math.abs(det)<1e-10) continue;
      for(let j=y0;j<=y1;j++) for(let i=x0;i<=x1;i++) {
        const x=(i+.5)*spacing-a.x,y=(j+.5)*spacing-a.y;
        const u=(x*c.y-y*c.x)/det,v=(y*b.x-x*b.y)/det;
        if(u<0 || v<0 || u+v>1) continue;
        const z=a.z+u*b.z+v*c.z;
        const hit={source,k,u,v,z},id=width*(j-lower)+i-left;
        const key=grid[id];
        if(!key) grid[id]=cells.push({front:hit,back:hit});
        else {
          const cell=cells[key-1]!;
          if(z>cell.front.z) cell.front=hit;
          else if(z<cell.back.z) cell.back=hit;
        }
      }
    }
  }
  const sample=new Vector4();
  function add({source,k,u,v}:Hit,z:number,d:number) {
    const {pos,load,joint,ix}=source;
    vertex(pos,ix[k]!,a).multiplyScalar(1-u-v)
      .addScaledVector(vertex(pos,ix[k+1]!,b),u)
      .addScaledVector(vertex(pos,ix[k+2]!,c),v);
    sample.set(a.x,a.y,z,1);
    for(let j=0;j<3;j++) {
      const index=ix[k+j]!,depth=d*(j===0 ? 1-u-v : j===1 ? u : v);
      const wi=index*load.stride+load.offset,ji=index*joint.stride+joint.offset;
      for(let l=0;l<4;l++) {
        const w=load.data[wi+l]!;
        if(w>0) {
          const bone=rigid[joint.data[ji+l]!]!;
          const m=depth*w,k=bone*6;
          sums[bone]!.addScaledVector(sample,m);
          second[k]=second[k]!+m*a.x*a.x;
          second[k+1]=second[k+1]!+m*a.x*a.y;
          second[k+2]=second[k+2]!+m*a.x*z;
          second[k+3]=second[k+3]!+m*a.y*a.y;
          second[k+4]=second[k+4]!+m*a.y*z;
          // A linear density from 0 to 1 over 2d has variance (2d)^2/18.
          second[k+5]=second[k+5]!+m*(z*z+2*d*d/9);
        }
      }
    }
  }
  let total=0;
  for(const {front,back} of cells) {
    const h=front.z-back.z;
    if(h<=0) continue;
    // The two linear basis functions have centroids at 1/3 and 2/3.
    add(back,back.z+h/3,h/2);
    add(front,front.z-h/3,h/2);
    total+=h;
  }
  if(!(total>0)) throw Error("Empty volume for motion");
  const parts=sums.flatMap((p,i)=>p.w>0 ? [{
    point:new Vector3(p.x,p.y,p.z).divideScalar(p.w).applyMatrix4(boneInverses[i]!),
    joint:bones[i]!,fraction:p.w/total,
  }] : []);
  let survey:ReturnType<typeof turnSurvey>|undefined;
  return {
    yaw(center:Vector3) {
      return (survey??=turnSurvey(bones,boneInverses,sums,second,total))(center);
    },
    volume:total*spacing*spacing,
    center(out:Vector3) {
      out.setScalar(0);
      for(const {point,joint,fraction} of parts)
        out.addScaledVector(a.copy(point).applyMatrix4(joint.matrixWorld),fraction);
      return out;
    },
  };
}

export function flightModel(skin:SkinnedMesh,body:SkinnedMesh,shod:()=>number|undefined,shoe?:SkinnedMesh) {
  const tissue=registerTissue([skin,body]);
  let face="";
  let shape:ReturnType<typeof moments>|undefined;
  let height=1;
  const p=skin.geometry.getAttribute("position");
  const sole=Array.from({length:p.count},(_,i)=>i).filter(i=>p.getY(i)<.04);
  const point=new Vector3();
  const patches=supportProbe(skin,shoe);
  const center=()=>(shape??=moments([skin,body])).center(new Vector3());
  return {
    center,
    pressure() {
      const points=patches.sample(),p=new Vector3();
      let floor=Infinity,total=0;
      for(const q of points) floor=Math.min(floor,q.y);
      for(const q of points) {
        const weight=1-MathUtils.smoothstep(q.y-floor,0,.009);
        p.addScaledVector(q,weight);
        total+=weight;
      }
      return p.multiplyScalar(1/total);
    },
    turn:applyTurn(skin.skeleton.bones),
    measureTwist(center:Vector3) {return (shape??=moments([skin,body])).yaw(center);},
    feet(indices:ReadonlyMap<string,number>,shod:boolean) {
      return soleProbe(shod && shoe?.geometry.getAttribute("position") ? shoe : skin,indices);
    },
    mounts:tissue.mounts,spread:tissue.spread,
    get face() {return face;},
    get height() {return height;},
    fit(profile:Profile) {
      face=headKey(profile);
      tissue.fit();
      patches.fit();
      height=actorScale(profile)[1];
      shape=undefined;
    },
    sample() {
      const shoe=shod();
      if(shoe!==undefined) return {center:center(),gap:shoe};
      let gap=Infinity;
      for(const i of sole) gap=Math.min(gap,skin.getVertexPosition(i,point).applyMatrix4(skin.matrixWorld).y);
      return {center:center(),gap};
    },
  };
}

type State={center:Vector3;gap:number;foot?:Vector3};
type Drift={hip:Vector3;feet:Vector3;goal:Vector3;free:number;twist:number};
export type Flight=Drift[];

// Find a periodic center trajectory close to the recording. Minimize
// squared position, acceleration and jerk residuals. In flight the second
// difference follows gravity in world metres, regardless of actor height.
// Allow a quicker change in the vertical velocity at ground impact
// than the lateral velocity. Both components share the contact schedule.
function ballistic(states:State[],period:number,height:number) {
  const vertical=solve(states,period,height,.049,.036);
  const path=states[0]!.foot ? solve(states,period,height,.16,.061,vertical) :
    solve(states,period,height,.067,.045);
  return path.map((p,i)=>p.setY(vertical[i]!.y));
}
function solve(states:State[],period:number,height:number,accel:number,jerk:number,vertical?:Vector3[]) {
  const n=states.length,dt=period/n;
  const a=states.map(()=>new Float64Array(n));
  const x=states.map(s=>s.center.clone());
  const force=9.80665*dt*dt/height;
  const stiffness=(accel/dt)**4,damping=(jerk/dt)**6;
  function term(start:number,row:number[],weight:number,target=0,foot?:Vector3,load=0) {
    for(let i=0;i<row.length;i++) {
      const u=(start+i)%n,w=weight*row[i]!;
      x[u]!.y+=target*w;
      if(foot) x[u]!.addScaledVector(foot,-load*w);
      for(let j=0;j<row.length;j++) {
        const v=(start+j)%n;
        a[u]![v]=a[u]![v]!+w*row[j]!;
      }
    }
  }
  const floor=Math.min(0,...states.map(s=>s.gap));
  for(let i=0;i<n;i++) {
    a[i]![i]=a[i]![i]!+1;
    const air=states[i]!.gap>floor+.006;
    if(vertical && !air) {
      // Approximate the horizontal reaction from the projected
      // support, ignoring pitch and roll moments. Solve a(t) * height(t) = (p(t) - foot(t)) * F_y(t)
      // in the two horizontal directions, with F_y per unit mass.
      const y=vertical[i]!.y;
      const load=Math.max(0,force+vertical[(i+n-1)%n]!.y+vertical[(i+1)%n]!.y-2*y)/Math.max(.2,y);
      term(i+n-1,[1,-2-load,1],stiffness,0,states[i]!.foot,load);
    } else term(i+n-1,[1,-2,1],air ? 1e7 : stiffness,air ? -force : 0);
    term(i,[1,-3,3,-1],damping);
  }
  // Cholesky factorization with forward and backward substitution.
  factorNormalMatrix(a);
  for(let i=0;i<n;i++) {
    const row=a[i]!;
    for(let j=0;j<i;j++) x[i]!.addScaledVector(x[j]!,-row[j]!);
    x[i]!.divideScalar(row[i]!);
  }
  for(let i=n-1;i>=0;i--) {
    for(let j=i+1;j<n;j++) x[i]!.addScaledVector(x[j]!,-a[j]![i]!);
    x[i]!.divideScalar(a[i]![i]!);
  }
  return x;
}

// Cubic interpolation reproduces constant acceleration between samples.
function sample(path:Flight,t:number,part:"hip"|"feet"|"goal",out:Vector3) {
  const n=path.length,x=(t-Math.floor(t))*n,i=Math.floor(x),u=x-i;
  const at=(k:number)=>path[(i+n+k)%n]![part];
  return gaitVector(at(-1),at(0),at(1),at(2),u,out);
}

// A rotation interpolated between two frames need not produce the
// interpolated center, particularly as the knees straighten. Remove the
// residual translation only when the feet are off the ground.
export function alignFlight(root:Object3D,model:ReturnType<typeof flightModel>,path:Flight,t:number) {
  const n=path.length,x=(t-Math.floor(t))*n,i=Math.floor(x);
  const [a,b,c,d]=gaitWeights(x-i);
  const turn=a*path[(i+n-1)%n]!.twist+b*path[i]!.twist+c*path[(i+1)%n]!.twist+d*path[(i+2)%n]!.twist;
  if(turn) model.turn(turn);
  const free=a*path[(i+n-1)%n]!.free+b*path[i]!.free+c*path[(i+1)%n]!.free+d*path[(i+2)%n]!.free;
  if(!free) return;
  const delta=sample(path,t,"goal",new Vector3()).sub(model.center());
  root.position.addScaledVector(delta,free);
  root.updateMatrixWorld(true);
}

export function drift(footing:FootPlacement|undefined,flight?:Flight):FootPlacement|undefined {
  if(!flight) return footing;
  const v=new Vector3(),a=new Vector3();
  const place:FootPlacement=(clip,t,values)=>{
    footing?.(clip,t,values);
    v.fromArray(values,0).add(sample(flight,t,"hip",a)).toArray(values,0);
    sample(flight,t,"feet",a);
    v.fromArray(values,51).add(a).toArray(values,51);
    v.fromArray(values,81).add(a).toArray(values,81);
  };
  if(footing?.skirt) place.skirt=true;
  if(footing?.rise) place.rise=footing.rise;
  if(footing?.breadth) place.breadth=footing.breadth;
  return place;
}

export function flightPath(count:number,period:number,running:boolean,model:ReturnType<typeof flightModel>,
  footing:FootPlacement|undefined,pose:(phase:number,contact?:FootPlacement)=>void) {
  const states=Array.from({length:count},(_,i)=>{
    pose(i/count,footing);
    const row:State=model.sample();
    if(running) row.foot=model.pressure();
    return row;
  });
  const goal=ballistic(states,period,model.height);
  const floor=Math.min(0,...states.map(s=>s.gap));
  const dt=period/count,release=.068;
  const path=states.map(({center,gap},i)=>{
    // Leave knee reserve above the planted heel. The lower swing
    // under a skirt needs more reach as the other foot comes down.
    if(running) goal[i]!.y-=footing?.skirt ? .031 : .019;
    const hip=goal[i]!.clone().sub(center);
    // The ankles stay put during support. Release the correction
    // over time, even if the heel leaves the ground rapidly.
    let k=0;
    while(k<count && k*dt<release && states[(i+count-k)%count]!.gap>floor+.006 &&
      states[(i+k)%count]!.gap>floor+.006) k++;
    const free=MathUtils.smoothstep(k*dt,0,release);
    const feet=hip.clone().multiplyScalar(free);
    feet.y=Math.max(Math.min(0,.005+floor-gap),feet.y);
    return {hip,feet,goal:goal[i]!,twist:0,free:MathUtils.smoothstep(gap-floor,.002,.008)};
  });
  // When only the pelvis moves, the planted legs carry a share of the
  // weight. Measure the residual after the reach and leg solves.
  const contact=drift(footing,path);
  // All evaluations must see the same path. Updating a control point
  // in-place here would change nearby samples, including across the wrap.
  const survey:ReturnType<typeof model.measureTwist>[]=[];
  const gaps:number[]=[];
  const residuals=states.map((_,i)=>{
    pose(i/count,contact);
    const state=model.sample();
    if(running) {
      survey.push(model.measureTwist(state.center));
      gaps.push(state.gap-floor);
    }
    return state.center.sub(sample(path,i/count,"goal",new Vector3()));
  });
  if(running) {
    const turn=yawPath(survey.map(s=>s.row),gaps,period);
    for(const [i,s] of survey.entries()) {
      path[i]!.twist=turn[i]!;
      s.shift(residuals[i]!,turn[i]!);
    }
  }
  // The planted feet leave the pelvis carrying only part of the mass.
  residuals.forEach((error,i)=>path[i]!.hip.addScaledVector(error,-1.2));
  return path;
}
