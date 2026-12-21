import * as T from "three";
import type { garmentSurface } from "./fitness-surface";

const smooth=T.MathUtils.smoothstep;

// A triangle contributes det(a,b,c)/6 to a closed volume. Work about
// the elbow in the upper arm frame. Each point moves to (1-w)a + wRa
// where R is the relative rotation of the forearm. Terms with zero or
// three rotated points preserve the determinant. For a term with two,
// det(a,Rb,Rc) = det(transpose(R)a,b,c). The loss is therefore linear
// in I-R. Sum its nine coefficients once per fit, without sampling a
// particular pose or having to read the skinned vertices each frame.
function measure() {
  const k=new Float64Array(9),n=new T.Vector3();
  function term(a:T.Vector3,b:T.Vector3,c:T.Vector3,x:number,y:number,z:number) {
    const one=x*(1-y)*(1-z),two=(1-x)*y*z;
    if(!one && !two) return;
    n.crossVectors(b,c);
    for(let col=0;col<3;col++) {
      const u=a.getComponent(col)*one,v=n.getComponent(col)*two;
      k[3*col]!+=n.x*u+a.x*v;
      k[3*col+1]!+=n.y*u+a.y*v;
      k[3*col+2]!+=n.z*u+a.z*v;
    }
  }
  return {
    reset(){ k.fill(0); },
    triangle(a:T.Vector3,b:T.Vector3,c:T.Vector3,x:number,y:number,z:number) {
      term(a,b,c,x,y,z);
      term(b,c,a,y,z,x);
      term(c,a,b,z,x,y);
      return a.dot(n.crossVectors(b,c));
    },
    loss(rotation:T.Matrix4) {
      const e=rotation.elements;
      let result=k[0]!+k[4]!+k[8]!;
      for(let col=0;col<3;col++) for(let row=0;row<3;row++)
        result-=k[3*col+row]!*e[4*col+row]!;
      return result;
    },
  };
}

export function elbowVolume(surface:ReturnType<typeof garmentSurface>,skin:T.SkinnedMesh) {
  const g=surface.geometry,rest=g.getAttribute("headRest"),p=g.getAttribute("position");
  const ids=g.getAttribute("skinIndex"),weights=g.getAttribute("skinWeight"),index=g.index!;
  const {bones,boneInverses}=skin.skeleton;
  const joint=(name:string)=>bones.findIndex(b=>b.name===name);
  const origin=(i:number)=>new T.Vector3().setFromMatrixPosition(boneInverses[i]!.clone().invert());
  const q=new T.Vector3(),a=new T.Vector3();
  const rotation=new T.Matrix4();
  const vectors=new T.BufferGeometry().setIndex(index);
  vectors.setAttribute("position",rest);
  surface.normals(vectors);
  const base=vectors.getAttribute("normal").clone(),target=rest.clone() as T.BufferAttribute;
  vectors.setAttribute("position",target);
  const arms=["Left","Right"].map((side,id)=>{
    const upper=joint(side+"Arm"),fore=joint(side+"ForeArm");
    const center=origin(fore),bind=boneInverses[upper]!.clone().invert();
    const u=center.clone().sub(origin(upper)).normalize();
    const v=origin(joint(side+"Hand")).sub(center).normalize();
    const axis=u.clone().add(v).normalize(),front=v.sub(u).normalize();
    const across=axis.clone().cross(front).multiplyScalar(id ? -1 : 1);
    const field=new T.BufferAttribute(new Float32Array(rest.count*3),3);
    const selected=new Uint8Array(rest.count),sites:number[]=[],triangles:number[]=[];
    target.copy(rest as T.BufferAttribute);
    // Allow more lateral relief than depth. The inside of the bend
    // is in compression and the point of the elbow is close to bone.
    for(let i=0;i<rest.count;i++) {
      q.fromBufferAttribute(rest,i).sub(center);
      const d=q.length(),t=q.dot(axis);
      if(d>=.169 || Math.abs(t)>.14) continue;
      if(d<.168 && Math.abs(t)<.119) {
        sites.push(i);
        selected[i]=1;
      }
      const f=q.dot(front)-.26*Math.hypot(t,.022)-.004;
      const x=q.dot(across)-.004*smooth(t,-.033,.095);
      const roll=T.MathUtils.lerp(.64,.11,smooth(f,-.024,.028));
      const fade=(1-smooth(Math.abs(t),.025,.134))*(1-smooth(d,.122,.155));
      q.copy(across).multiplyScalar(x).addScaledVector(front,roll*f)
        .multiplyScalar(.009*fade/Math.max(.032,Math.hypot(x,f)));
      field.setXYZ(i,q.x,q.y,q.z);
      q.add(a.fromBufferAttribute(rest,i));
      target.setXYZ(i,q.x,q.y,q.z);
    }
    // Close the same strip of skin in the fitted, flexed, and expanded
    // shapes. Its upper cut crosses the biceps. Use a moving centre for
    // each cap so translation of the muscle is not a gain in volume.
    const ring=[[] as number[],[] as number[]];
    const count=rest.count,edge=new Map<number,number>();
    function boundary(a:number,b:number) {
      const j=surface.weld[a]!,k=surface.weld[b]!;
      if(!edge.delete(k*count+j)) edge.set(j*count+k,a*count+b);
    }
    for(let i=0;i<index.count;i+=3) {
      const x=index.getX(i),y=index.getX(i+1),z=index.getX(i+2);
      if(!selected[x] || !selected[y] || !selected[z]) continue;
      triangles.push(x,y,z);
      boundary(x,y);
      boundary(y,z);
      boundary(z,x);
    }
    for(const pair of edge.values()) {
      const x=Math.floor(pair/count),y=pair%count;
      const side=Number(q.fromBufferAttribute(rest,x).sub(center).dot(axis)>0);
      ring[side]!.push(x);
      triangles.push(y,x,count+side);
    }
    surface.normals(vectors);
    const normals=vectors.getAttribute("normal").clone() as T.BufferAttribute;
    for(let i=0;i<rest.count;i++) {
      q.fromBufferAttribute(normals,i).sub(a.fromBufferAttribute(base,i));
      normals.setXYZ(i,q.x,q.y,q.z);
    }
    const slot=g.morphAttributes.position!.length;
    g.morphAttributes.position!.push(field);
    g.morphAttributes.normal!.push(normals);
    const w=new Float32Array(count+2),points:T.Vector3[]=[];
    const flex=g.morphAttributes.position![id]!;
    for(const i of sites) points[i]=new T.Vector3();
    points[count]=new T.Vector3();
    points[count+1]=new T.Vector3();
    w[count+1]=1;
    function sample(output:ReturnType<typeof measure>,offset?:typeof flex) {
      output.reset();
      for(const i of sites) {
        const v=points[i]!.fromBufferAttribute(p,i).sub(center);
        if(offset) v.add(q.fromBufferAttribute(offset,i));
      }
      for(let k=0;k<2;k++) {
        const cap=points[count+k]!.setScalar(0);
        for(const i of ring[k]!) cap.add(points[i]!);
        cap.divideScalar(ring[k]!.length);
      }
      let volume=0;
      for(let i=0;i<triangles.length;i+=3) {
        const x=triangles[i]!,y=triangles[i+1]!,z=triangles[i+2]!;
        volume+=output.triangle(points[x]!,points[y]!,points[z]!,w[x]!,w[y]!,w[z]!);
      }
      return volume;
    }
    const fitted=measure(),flexed=measure(),expanded=measure();
    let gain=0,contraction=0;
    function fit() {
      for(const i of sites) {
        w[i]=0;
        for(let k=0;k<4;k++) if(ids.getComponent(i,k)===fore) w[i]!+=weights.getComponent(i,k);
      }
      const restVolume=sample(fitted);
      gain=sample(expanded,field)-restVolume;
      contraction=sample(flexed,flex)-restVolume;
    }
    function move(mesh:T.SkinnedMesh,amount:number) {
      rotation.copy(bones[upper]!.matrixWorld).invert().multiply(bones[fore]!.matrixWorld)
        .premultiply(bind).multiply(boneInverses[fore]!);
      const rotationLoss=fitted.loss(rotation);
      // Evaluate the two ends of the muscle morph in this rotation.
      // Use the fitted-to-expanded slope for the lateral correction.
      const lost=T.MathUtils.lerp(rotationLoss,flexed.loss(rotation)-contraction,mesh.morphTargetInfluences![id]!);
      const slope=gain+rotationLoss-expanded.loss(rotation);
      mesh.morphTargetInfluences![slot]=slope>1e-7 ? amount*T.MathUtils.clamp(lost/slope,-.5,1.3) : 0;
    }
    return {fit,move};
  });
  return {
    fit(){ for(const arm of arms) arm.fit(); },
    move(mesh:T.SkinnedMesh,amount:number) {for(const arm of arms) arm.move(mesh,amount);},
  };
}
