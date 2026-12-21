import { MathUtils, Matrix3, Quaternion, Vector3, type Bone, type Matrix4, type Object3D, type Vector4 } from "three";

// Increments about the vertical, accumulating from the spine to each
// child. Carry the entire arm with the thorax. Counterrotate the neck
// and head to keep the direction of the recorded gaze.
const share=new Map(Object.entries({
  Spine:.25,Spine1:.44,Spine2:.31,Neck:-.42,Head:-.58,
}));

export function applyTurn(bones:Bone[]) {
  const joints=bones.filter(b=>share.has(b.name) && b.parent);
  const spine=joints.find(b=>b.name==="Spine");
  const axis=new Vector3(),rotation=new Quaternion();
  return (theta:number)=>{
    if(!theta || !spine) return;
    for(const joint of joints) {
      // Earlier rotations about world Y leave this local axis unchanged.
      const e=joint.parent!.matrixWorld.elements;
      axis.set(e[1],e[5],e[9]).normalize();
      joint.quaternion.premultiply(rotation.setFromAxisAngle(axis,theta*share.get(joint.name)!));
    }
    spine.updateMatrixWorld(true);
  };
}

// Approximate each joint's share of the fitted volume as a rigid mass.
// The columns of the covariance factor carry each segment's own spin,
// which a single mass at the segment centroid would miss.
export function turnSurvey(bones:Bone[],inverses:Matrix4[],sums:Vector4[],second:Float64Array,total:number) {
  const angles:number[]=[];
  const parts=sums.flatMap(({x,y,z,w},i)=>{
    if(w<=0) return [];
    const k=i*6,mean=new Vector3(x,y,z).divideScalar(w),mass=w/total;
    const a=Math.sqrt(Math.max(0,second[k]!/total-mass*mean.x**2));
    const b=a>1e-10 ? (second[k+1]!/total-mass*mean.x*mean.y)/a : 0;
    const c=a>1e-10 ? (second[k+2]!/total-mass*mean.x*mean.z)/a : 0;
    const d=Math.sqrt(Math.max(0,second[k+3]!/total-mass*mean.y**2-b*b));
    const f=d>1e-10 ? (second[k+4]!/total-mass*mean.y*mean.z-b*c)/d : 0;
    const g=Math.sqrt(Math.max(0,second[k+5]!/total-mass*mean.z**2-c*c-f*f));
    const inverse=new Matrix3().setFromMatrix4(inverses[i]!);
    const spread=[new Vector3(a,b,c),new Vector3(0,d,f),new Vector3(0,0,g)].map(v=>v.applyMatrix3(inverse));
    const pivots:{joint:Object3D;amount:number;slot:number}[]=[];
    let gain=0;
    for(let joint:Object3D|null=bones[i]!;joint;joint=joint.parent) {
      const amount=share.get(joint.name);
      if(amount!==undefined) {
        pivots.push({joint,amount,slot:0});
        gain+=amount;
      }
    }
    let rate=gain;
    for(const pivot of pivots) {
      let slot=angles.findIndex(g=>Math.abs(g-rate)<1e-9);
      if(slot<0) slot=angles.push(rate)-1;
      pivot.slot=slot*2;
      rate-=pivot.amount;
    }
    return [{joint:bones[i]!,mass,point:mean.applyMatrix4(inverses[i]!),spread,pivots,gain,root:Math.sqrt(mass)}];
  });
  const p=new Vector3();
  return (center:Vector3)=>{
    // Each record holds a horizontal position and its two derivatives
    // with respect to the added turn. Subtracting the centroid velocity
    // cancels in the cross product with centered positions.
    const row=new Float64Array(16*parts.length),links=new Float64Array(2*angles.length);
    let j=0;
    for(const {joint,point,mass,root,pivots,gain,spread} of parts) {
      p.copy(point).applyMatrix4(joint.matrixWorld);
      let dx=gain*p.z,dz=-gain*p.x,x0=p.x,z0=p.z;
      for(const pivot of pivots) {
        const e=pivot.joint.matrixWorld.elements;
        dx-=pivot.amount*e[14];
        dz+=pivot.amount*e[12];
        // The line between adjacent pivots rotates with the upstream
        // joint. Collect these links by net rotation for exact recentring.
        const k=pivot.slot;
        links[k]=links[k]!+mass*(x0-e[12]);
        links[k+1]=links[k+1]!+mass*(z0-e[14]);
        x0=e[12];
        z0=e[14];
      }
      row[j++]=(p.x-center.x)*root;
      row[j++]=(p.z-center.z)*root;
      row[j++]=dx*root;
      row[j++]=dz*root;
      const m=joint.matrixWorld.elements;
      for(const {x,y,z} of spread) {
        const u=m[0]*x+m[4]*y+m[8]*z,v=m[2]*x+m[6]*y+m[10]*z;
        row[j++]=u;
        row[j++]=v;
        row[j++]=gain*v;
        row[j++]=-gain*u;
      }
    }
    return {
      row,
      shift(delta:Vector3,theta:number) {
        for(let i=0;i<angles.length;i++) {
          const turn=theta*angles[i]!,c=Math.cos(turn)-1,s=Math.sin(turn);
          const x=links[2*i]!,z=links[2*i+1]!;
          delta.x+=c*x+s*z;
          delta.z+=c*z-s*x;
        }
      },
    };
  };
}

// In-place Cholesky factorization for the two periodic least squares fits.
export function factorNormalMatrix(a:Float64Array[]) {
  for(let i=0;i<a.length;i++) {
    const row=a[i]!;
    for(let j=0;j<=i;j++) {
      let d=row[j]!;
      for(let k=0;k<j;k++) d-=row[k]!*a[j]![k]!;
      row[j]=i===j ? Math.sqrt(d) : d/a[j]![j]!;
    }
  }
}

// Find the smallest smooth change to a running stride consistent with
// low external yaw torque in flight. Each recording and body shape has
// a different leg swing and moment of inertia. Feet and pelvis stay put.
export function yawPath(rows:Float64Array[],gaps:number[],period:number) {
  const n=rows.length,dt=period/n;
  // Angular momentum per unit mass at half steps, linearized in the
  // yaw correction at the two neighboring knots.
  const steps=rows.map((p,i)=>{
    const q=rows[(i+1)%n]!;
    let h=0,a=0,b=0;
    for(let j=0;j<p.length;j+=4) {
      h+=p[j+1]!*q[j]!-p[j]!*q[j+1]!;
      a+=p[j+3]!*q[j]!-p[j+2]!*q[j+1]!;
      b+=p[j+1]!*q[j+2]!-p[j]!*q[j+3]!;
    }
    return {h:h/dt,a:a/dt,b:b/dt};
  });
  const matrix=rows.map(()=>new Float64Array(n)),x=new Float64Array(n);
  function term(start:number,row:number[],weight:number,target=0) {
    for(let i=0;i<row.length;i++) {
      const u=(start+i)%n,w=weight*row[i]!;
      x[u]=x[u]!+target*w;
      for(let j=0;j<row.length;j++) {
        const v=(start+j)%n;
        matrix[u]![v]=matrix[u]![v]!+w*row[j]!;
      }
    }
  }
  for(let i=0;i<n;i++) {
    const prev=steps[(i+n-1)%n]!,next=steps[i]!;
    const w=.03+.97*MathUtils.smoothstep(gaps[i]!,.002,.013);
    term(i+n-1,[-prev.a/dt,(next.a-prev.b)/dt,next.b/dt],w,(prev.h-next.h)/dt);
    // Penalize deviation from the recording and the first three time
    // derivatives of the correction. Fit across both support and flight
    // to avoid snapping the shoulders back as the heel touches down.
    term(i,[1],.78**2);
    term(i,[1,-1],(.029/dt)**2);
    term(i,[1,-2,1],(.0012/dt**2)**2);
    term(i,[1,-3,3,-1],(.00005/dt**3)**2);
  }
  factorNormalMatrix(matrix);
  for(let i=0;i<n;i++) {
    for(let j=0;j<i;j++) x[i]=x[i]!-matrix[i]![j]!*x[j]!;
    x[i]=x[i]!/matrix[i]![i]!;
  }
  let peak=.284;
  for(let i=n-1;i>=0;i--) {
    for(let j=i+1;j<n;j++) x[i]=x[i]!-matrix[j]![i]!*x[j]!;
    x[i]=x[i]!/matrix[i]![i]!;
    peak=Math.max(peak,Math.abs(x[i]!));
  }
  // Limit the whole curve together so its extremes remain smooth.
  return x.map(t=>t*(.284/peak));
}
