import { MathUtils, Quaternion, Vector3, Vector4 } from "three";
import { tissueSites } from "./fitness-tissue";

// Inverse squared radii of a compact ellipsoid. The upper arms are
// diagonal in the bind pose, so rotate their principal axes in the XY plane.
function metric(x:number,y:number,z:number,angle=0) {
  const c=Math.cos(angle),s=Math.sin(angle);
  return [c*c/(x*x)+s*s/(y*y),s*s/(x*x)+c*c/(y*y),1/(z*z),c*s*(1/(x*x)-1/(y*y))] as const;
}
const torso=metric(.185,.238,.213),belly=metric(.325,.268,.268);
const hip=metric(.225,.236,.229),thigh=metric(.209,.329,.274);
const arm=(side:number)=>metric(.142,.224,.155,side*.624),calf=metric(.158,.225,.188);
const radii=[torso,belly,hip,hip,thigh,thigh,torso,arm(1),arm(-1),calf,calf];
const basis=tissueSites.map(s=>s.rest.clone().invert());

// The local field is curl((1-s)^4 * (motion × d) / 2), s=d.Hd.
// This carries material around the edges of each moving patch and
// has zero divergence inside it. Advance this flow to second order
// with u + (Du)u/2. A finite step on a skinned triangle mesh is approximate.
const entry=()=>({i:0,d:new Vector3(),g:new Vector3(),s:0,w3:0});
function kernel(i:number,p:Vector3,c:Vector3,m:Vector4,out:ReturnType<typeof entry>) {
  // Most samples miss this ellipsoid. Keep the temporary vectors
  // untouched until the sample has a nonzero weight.
  const dx=p.x-c.x,dy=p.y-c.y,dz=p.z-c.z;
  const a=m.x*dx+m.w*dy,b=m.y*dy+m.w*dx,z=m.z*dz;
  const s=a*dx+b*dy+z*dz,w=1-s;
  if(w<=0) return;
  out.d.set(dx,dy,dz);
  out.g.set(a,b,z);
  out.i=i;out.s=s;out.w3=w*w*w;
  return out;
}
type Entry=ReturnType<typeof entry>;

// Keep the narrow skin folds around hinge joints attached to the
// skeleton. A nearly closed knee or axilla can invert a small triangle
// if two opposed sides receive the full neighbouring muscle motion.
const smooth=MathUtils.smoothstep;
function mobility(p:Vector3) {
  const x=Math.abs(p.x),h=p.y;
  if(h<.61) return smooth(h,.114,.201)*smooth(Math.abs(h-.514),.015,.061);
  if(h<1.12 || h>1.41 || x<.103) return 1;
  const pit=Math.hypot(x-.185,h-1.319);
  const elbow=Math.hypot(x-.355,h-1.218);
  return smooth(pit,.018,.064)*smooth(elbow,.025,.072);
}

export function tissueSurface() {
  const points=()=>tissueSites.map(()=>new Vector3());
  const centers=points(),local=points(),rotation=tissueSites.map(()=>new Quaternion());
  const tensors=radii.map(m=>new Vector4(...m));
  const neighbors=tissueSites.map(()=>[] as Entry[]);
  const scratch=entry(),temp=new Vector3(),sum=new Vector3(),inv=new Quaternion();
  let bound:Vector3[]|undefined;
  let revision=0;
  function fit(mounts?:Vector3[],spread?:Vector3[]) {
    bound=mounts;
    revision++;
    // Push each ellipsoid through the fitted material stretch. H becomes
    // S^(-T) H S^(-1), including the coupled axes of the upper arm.
    const identity=new Vector3(1,1,1);
    tensors.forEach((tensor,i)=>{
      const {x,y,z}=spread?.[i]??identity;
      const [a,b,c,d]=radii[i]!;
      tensor.set(a/(x*x),b/(y*y),c/(z*z),d/(x*y));
    });
    centers.forEach((c,i)=>c.copy(mounts?.[i]??tissueSites[i]!.center));
    centers.forEach((p,i)=>{
      neighbors[i]=centers.flatMap((c,j)=>{
        const k=i!==j && kernel(j,p,c,tensors[j]!,entry());
        return k ? [k] : [];
      });
    });
  }
  function term({i,d,g,s,w3}:Entry) {
    const t=local[i]!,r=g.dot(t),f=1-5*s;
    const {x,y,z,w:xy}=tensors[i]!;
    const h=x*t.x*t.x+y*t.y*t.y+z*t.z*t.z+2*xy*t.x*t.y;
    const a=w3*(f+w3*(10*s-6)*r);
    const b=w3*(4*r+w3*(4*r*r+2*f*h));
    return temp.copy(t).multiplyScalar(a).addScaledVector(d,b).applyQuaternion(rotation[i]!);
  }
  // A fitted garment keeps the same tissue coordinates through a
  // motion. Cache only the ellipsoids that meet the requested points.
  // Store their local coefficients, leaving translation and rotation
  // live so a seek or impulse does not invalidate the material sample.
  function stencil() {
    let data=new Float32Array(0),size=0;
    function bind(p:Vector3) {
      if(size+2+9*centers.length>data.length) {
        const grown=new Float32Array(Math.max(2048,2*data.length));
        grown.set(data);
        data=grown;
      }
      const key=size;
      size+=2;
      const gain=mobility(p);
      data[key+1]=gain;
      if(gain) for(let i=0;i<centers.length;i++) {
        if(!kernel(i,p,centers[i]!,tensors[i]!,scratch)) continue;
        data[size]=i;
        data[size+1]=scratch.s;
        data[size+2]=scratch.w3;
        scratch.d.toArray(data,size+3);
        scratch.g.toArray(data,size+6);
        size+=9;
      }
      data[key]=size;
      return key;
    }
    function sample(key:number,out:Vector3) {
      out.setScalar(0);
      for(let j=key+2;j<data[key]!;j+=9) {
        scratch.i=data[j]!;
        scratch.s=data[j+1]!;
        scratch.w3=data[j+2]!;
        scratch.d.fromArray(data,j+3);
        scratch.g.fromArray(data,j+6);
        out.add(term(scratch));
      }
      return out.multiplyScalar(data[key+1]!);
    }
    return {bind,sample,reset(){size=0;}};
  }
  return {
    centers,local,rotation,tensors,fit,stencil,
    get revision(){return revision;},
    move(offsets:Vector3[],angles:Quaternion[]) {
      for(let i=0;i<rotation.length;i++) {
        const q=rotation[i]!;
        if(bound) q.copy(angles[i]!).multiply(basis[i]!);
        else q.identity();
        local[i]!.copy(offsets[i]!).applyQuaternion(inv.copy(q).invert());
      }
      // Solve away neighboring contributions at the probes. Each kernel
      // evaluates to identity at its own center. Only the small overlap
      // terms enter this sparse Gauss-Seidel iteration.
      for(let pass=0;pass<5;pass++) for(let i=0;i<centers.length;i++) {
        const entries=neighbors[i]!;
        if(!entries.length) continue;
        sum.copy(offsets[i]!);
        for(const e of entries) sum.sub(term(e));
        local[i]!.copy(sum).applyQuaternion(inv.copy(rotation[i]!).invert());
      }
    },
    sample(position:Vector3,out:Vector3) {
      out.setScalar(0);
      const gate=mobility(position);
      if(!gate) return out;
      for(let i=0;i<centers.length;i++) {
        const k=kernel(i,position,centers[i]!,tensors[i]!,scratch);
        if(k) out.add(term(k));
      }
      return out.multiplyScalar(gate);
    },
  };
}

export const tissueGLSL=`
  uniform vec3 tissueCenter[11],tissueLocal[11];
  uniform vec4 tissueRotation[11],tissueMetric[11];
  vec3 tissuePatch(int i,vec3 p,vec4 metric) {
    vec3 d=p-tissueCenter[i];
    vec3 g=d*metric.xyz+vec3(d.yx,0.)*metric.w;
    float s=dot(d,g),w=1.-s;
    if(w<=0.) return vec3(0.);
    vec3 t=tissueLocal[i];
    float f=1.-5.*s,w3=w*w*w,r=dot(g,t);
    float h=dot(t,t*metric.xyz+vec3(t.yx,0.)*metric.w);
    float a=w3*(f+w3*(10.*s-6.)*r);
    float b=w3*(4.*r+w3*(4.*r*r+2.*f*h));
    vec3 u=a*t+b*d;
    vec4 q=tissueRotation[i];
    return u+2.*cross(q.xyz,cross(q.xyz,u)+q.w*u);
  }
  float tissueMobility(vec3 p) {
    float x=abs(p.x),h=p.y;
    if(h<.61) return smoothstep(.114,.201,h)*smoothstep(.015,.061,abs(h-.514));
    if(h<1.12 || h>1.41 || x<.103) return 1.;
    float pit=length(vec2(x-.185,h-1.319));
    float elbow=length(vec2(x-.355,h-1.218));
    return smoothstep(.018,.064,pit)*smoothstep(.025,.072,elbow);
  }
  vec3 tissueShift(vec3 p) {
    if(p.y>1.62 || p.y<.019) return vec3(0.);
    vec3 sum=vec3(0.);
    ${radii.map((_,i)=>`if(abs(p.y-tissueCenter[${i}].y)<.45)
      sum+=tissuePatch(${i},p,tissueMetric[${i}]);`).join("\n    ")}
    return sum*tissueMobility(p);
  }
`;
