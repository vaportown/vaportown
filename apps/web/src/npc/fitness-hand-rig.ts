import * as T from "three";
import { flexLoad,jointLoad } from "./fitness-hand-folds";

// CPU counterpart of the hand vertex program before environmental
// pressure. A jewelry mount samples a narrow section through this
// surface. Include the dual quaternion blend and dynamic rise of the
// digit, avoiding per-edge matrix composition or GPU readback.
export type HandPoint=(i:number,out:T.Vector3)=>T.Vector3;
const poseSamples=new WeakMap<T.BufferGeometry,HandPoint>();
export function handPoint(mesh:T.SkinnedMesh):HandPoint {
  return poseSamples.get(mesh.geometry)??((i,out)=>mesh.getVertexPosition(i,out));
}

function poseSampler(g:T.BufferGeometry,flex:T.Vector3[],packed:Float32Array) {
  const positions=g.getAttribute("position"),normals=g.getAttribute("normal");
  const slots=g.getAttribute("articulation"),mass=g.getAttribute("skinWeight");
  const tips=g.getAttribute("phalange"),pad=g.getAttribute("volar");
  const point=new T.Vector3(),delta=new T.Vector3(),p=new T.Vector3();
  const real=new T.Quaternion(),dual=new T.Quaternion();
  const load=[0,0];
  const matrices=new Float64Array(packed.length*2);
  function sample(i:number,out:T.Vector3) {
    const j=8*slots.getX(i);
    const side=positions.getX(i)<0 ? 1 : 0;
    const gain=jointLoad(tips.getX(i),flex[Math.max(0,tips.getW(i))]!,pad.getY(i),load[side]!);
    point.fromBufferAttribute(positions,i)
      .addScaledVector(delta.fromBufferAttribute(normals,i),gain*pad.getW(i));
    const x=point.x,y=point.y,z=point.z;
    let a=0,b=0,c=0,d=0,e=0,f=0,h=0,l=0;
    out.setScalar(0);
    const rigid=pad.getZ(i);
    for(let k=0;k<4;k++) {
      const w=mass.getComponent(i,k);
      if(!w)continue;
      const q=8*slots.getComponent(i,k),m=2*q;
      p.set(matrices[m]!*x+matrices[m+4]!*y+matrices[m+8]!*z+matrices[m+12]!,
        matrices[m+1]!*x+matrices[m+5]!*y+matrices[m+9]!*z+matrices[m+13]!,
        matrices[m+2]!*x+matrices[m+6]!*y+matrices[m+10]!*z+matrices[m+14]!);
      out.addScaledVector(p,w);
      if(!rigid)continue;
      const dot=packed[q]!*packed[j]!+packed[q+1]!*packed[j+1]!+
        packed[q+2]!*packed[j+2]!+packed[q+3]!*packed[j+3]!;
      const weight=dot<0 ? -w : w;
      a+=weight*packed[q]!;b+=weight*packed[q+1]!;c+=weight*packed[q+2]!;d+=weight*packed[q+3]!;
      e+=weight*packed[q+4]!;f+=weight*packed[q+5]!;h+=weight*packed[q+6]!;l+=weight*packed[q+7]!;
    }
    if(!rigid)return out;
    const scale=1/Math.sqrt(Math.max(1.e-8,a*a+b*b+c*c+d*d));
    real.set(a*scale,b*scale,c*scale,d*scale);
    point.applyQuaternion(real);
    dual.set(e*scale,f*scale,h*scale,l*scale).multiply(real.conjugate());
    point.addScaledVector(delta.set(dual.x,dual.y,dual.z),2);
    return out.lerp(point,rigid);
  }
  poseSamples.set(g,sample);
  return {
    matrices,
    update(){
      load[0]=flexLoad(flex,0);
      load[1]=flexLoad(flex,1);
    },
  };
}

// A rigid transform per hand joint. Bake the inverse bind and cancel
// the person's non-uniform scale before extracting the rotation.
// https://users.cs.utah.edu/~ladislav/dq/
export function handPalette(skin:T.SkinnedMesh,g:T.BufferGeometry,bend?:T.Vector3[]) {
  const index=g.getAttribute("skinIndex"),weight=g.getAttribute("skinWeight");
  const bones=skin.skeleton.bones,inverse=skin.skeleton.boneInverses;
  const lookup=new Map<number,number>();
  const slots=new T.Uint8BufferAttribute(new Uint8Array(index.count*4),4);
  for(let i=0;i<index.count;i++) for(let k=0;k<4;k++) if(weight.getComponent(i,k)>0) {
    const j=index.getComponent(i,k);
    if(!lookup.has(j)) lookup.set(j,lookup.size);
    slots.setComponent(i,k,lookup.get(j)!);
  }
  g.setAttribute("articulation",slots);
  const entries=Array.from(lookup.keys());
  const packed=new Float32Array(8*entries.length);
  const posed=bend ? poseSampler(g,bend,packed) : undefined;
  const root=new T.Matrix4(),m=new T.Matrix4(),rotation=new T.Quaternion(),scale=new T.Vector3();
  const t=new T.Vector3(),dual=new T.Quaternion();
  function remap() {
    for(let i=0;i<index.count;i++) for(let k=0;k<4;k++)
      slots.setComponent(i,k,lookup.get(index.getComponent(i,k))??0);
    slots.needsUpdate=true;
  }
  function sample() {
    posed?.update();
    root.copy(skin.matrixWorld).invert();
    for(let i=0;i<entries.length;i++) {
      const j=entries[i]!;
      m.multiplyMatrices(root,bones[j]!.matrixWorld).multiply(inverse[j]!).multiply(skin.bindMatrix);
      if(posed)m.toArray(posed.matrices,16*i);
      m.decompose(t,rotation,scale);
      rotation.normalize().toArray(packed,8*i);
      dual.set(.5*t.x,.5*t.y,.5*t.z,0).multiply(rotation).toArray(packed,8*i+4);
    }
  }
  const declarations=`
    #define HAND_SURFACE
    attribute vec4 fingerSlope;
    uniform vec4 jointRotation[${entries.length*2}];
    attribute vec4 articulation;
    vec3 rigidRotate(vec4 q,vec3 p) {
      return p+2.*cross(q.xyz,cross(q.xyz,p)+q.w*p);
    }
    vec3 rigidPoint(vec4 q,vec4 d,vec3 p) {
      return rigidRotate(q,p)+2.*(q.w*d.xyz-d.w*q.xyz+cross(q.xyz,d.xyz));
    }
    void blendJoints(vec4 w,out vec4 q,out vec4 d) {
      ivec4 j=ivec4(articulation)*2;
      // Use the first nonzero influence as the reference hemisphere.
      vec4 a=jointRotation[j.x];
      if(dot(a,jointRotation[j.y])<0.) w.y=-w.y;
      if(dot(a,jointRotation[j.z])<0.) w.z=-w.z;
      if(dot(a,jointRotation[j.w])<0.) w.w=-w.w;
      q=w.x*a+w.y*jointRotation[j.y]+w.z*jointRotation[j.z]+w.w*jointRotation[j.w];
      d=w.x*jointRotation[j.x+1]+w.y*jointRotation[j.y+1]+w.z*jointRotation[j.z+1]+w.w*jointRotation[j.w+1];
      float scale=inversesqrt(max(dot(q,q),1.e-8));
      q*=scale;
      d*=scale;
    }
    // Differentiate the same blend used for the vertex. A tangent
    // changes both the joint weights and the fraction of rigid skin.
    vec3 fingertipSlope(vec3 axis,vec3 gradient,float fade,float bulge,vec3 origin,
      vec3 outside,vec3 linear,mat3 rotation,mat3 relative,vec4 weights,float rigidity) {
      const float stepSize=.000135;
      vec4 dWeight=vec4(-dot(gradient,vec3(1.)),gradient);
      vec4 q,d;
      blendJoints(weights+stepSize*dWeight,q,d);
      vec3 along=axis+normal*bulge;
      vec3 edge=rigidPoint(q,d,origin+stepSize*along);
      vec3 skin=rotation*along+relative*gradient;
      return mix(skin,(edge-outside)/stepSize,rigidity)+fade*(outside-linear);
    }
  `;
  function bind(shader:T.WebGLProgramParametersWithUniforms) {
    shader.uniforms.jointRotation={value:packed};
    shader.vertexShader=declarations+shader.vertexShader.replace("#include <skinbase_vertex>",`
      #include <skinbase_vertex>
      vec4 rigidQ,rigidD;
      blendJoints(skinWeight,rigidQ,rigidD);
      // Keep the pad and contact surface on the original solver. Fade
      // out well before the boundary of the hand patch at the wrist.
      float rigidity=volar.z;
    `).replace("#include <skinnormal_vertex>",`
      #include <skinnormal_vertex>
      vec3 axis=abs(normal.y)>.85 ? vec3(1.,0.,0.) : vec3(0.,1.,0.);
      vec3 u=normalize(cross(axis,normal));
      vec3 v=cross(normal,u);
      vec3 origin=position+normal*raised;
      vec4 point=bindMatrix*vec4(origin,1.);
      vec3 base=(boneMatX*point).xyz;
      mat3 relative=mat3(bindMatrixInverse)*mat3((boneMatY*point).xyz-base,
        (boneMatZ*point).xyz-base,(boneMatW*point).xyz-base);
      vec3 linear=(skinMatrix*vec4(origin,1.)).xyz;
      vec3 outside=rigidPoint(rigidQ,rigidD,origin);
      vec3 du=fingertipSlope(u,jointX.xyz,fingerSlope.x,flexGain*fingerSlope.z,origin,
        outside,linear,mat3(skinMatrix),relative,skinWeight,rigidity);
      vec3 dv=fingertipSlope(v,jointY,fingerSlope.y,flexGain*fingerSlope.w,origin,
        outside,linear,mat3(skinMatrix),relative,skinWeight,rigidity);
      if(holdingTote || supportPlane.y!=0. || thighWeight>0.) padGradient(mix(linear,outside,rigidity),du,dv,u,v);
      vec3 facing=cross(du,dv);
      if(dot(facing,facing)>1.e-23) objectNormal=normalize(facing);
    `).replace("#include <skinning_vertex>",`
      vec3 exterior=rigidPoint(rigidQ,rigidD,transformed);
      #include <skinning_vertex>
      transformed=mix(transformed,exterior,rigidity);
    `);
  }
  return {sample,bind,packed,entries,remap};
}
