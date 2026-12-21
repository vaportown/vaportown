import { MathUtils, Vector3, type BufferGeometry } from "three";

const smooth=MathUtils.smoothstep;

// Limit sharp changes in surface direction around a loaded fold. Project
// the signed dihedral onto a local curvature bound, using its analytic
// gradients at all four points. Adjacent faces keep their shared edge.
export function foldCurvature(g:BufferGeometry,canonical:Uint32Array,members:number[][],fade:Float32Array) {
  const p=g.getAttribute("position"),ix=g.index!;
  const strength=members.map(([i])=>{
    const h=p.getY(i!),x=Math.abs(p.getX(i!)),z=p.getZ(i!);
    return smooth(z,.023,.079)*smooth(x,.024,.053)*(1-smooth(x,.15,.174))*
      smooth(h,1.141,1.193)*(1-smooth(h,1.262,1.34))*fade[i!]!;
  });
  const edges=new Map<number,number>();
  const joints:{i:number;j:number;k:number;l:number;gain:number}[]=[];
  for(let t=0;t<ix.count;t+=3) for(let h=0;h<3;h++) {
    const i=canonical[ix.getX(t+h)]!,j=canonical[ix.getX(t+(h+1)%3)]!;
    const gain=.5*(strength[i]!+strength[j]!);
    if(gain<.01 || !strength[i] || !strength[j]) continue;
    const k=canonical[ix.getX(t+(h+2)%3)]!;
    const l=edges.get(j*members.length+i);
    if(l===undefined) edges.set(i*members.length+j,k);
    else if(l!==k && strength[k] && strength[l]) joints.push({i,j,k,l,gain});
  }
  const a=new Vector3(),e=new Vector3(),c=new Vector3(),d=new Vector3();
  const u=new Vector3(),v=new Vector3(),w=new Vector3(),r=new Vector3();
  const move=(id:number,step:Vector3,gain:number)=>{
    const x=a.fromBufferAttribute(p,members[id]![0]!).addScaledVector(step,gain);
    for(const i of members[id]!) p.setXYZ(i,x.x,x.y,x.z);
  };
  return (reverse:boolean)=>{
    for(let id=0;id<joints.length;id++) {
      const {i,j,k,l,gain}=joints[reverse ? joints.length-1-id : id]!;
      a.fromBufferAttribute(p,members[i]![0]!);
      e.fromBufferAttribute(p,members[j]![0]!).sub(a);
      c.fromBufferAttribute(p,members[k]![0]!).sub(a);
      d.fromBufferAttribute(p,members[l]![0]!).sub(a);
      const size=e.length();
      if(size<.0001) continue;
      e.divideScalar(size);
      u.crossVectors(e,c);
      v.crossVectors(d,e);
      const h=u.length(),q=v.length();
      if(h<.0001 || q<.0001) continue;
      const cap=.089+3.25*(h+q);
      const cosine=u.dot(v)/(h*q);
      if(cosine>=Math.cos(cap)) continue;
      const angle=Math.acos(Math.max(-1,cosine))-cap;
      const sign=w.crossVectors(u,v).dot(e)>0 ? 1 : -1;
      u.divideScalar(h*h);
      v.divideScalar(q*q);
      w.copy(u).multiplyScalar(-c.dot(e)/size).addScaledVector(v,-d.dot(e)/size);
      r.copy(w).add(u).add(v).negate();
      const n=u.lengthSq()+v.lengthSq()+w.lengthSq()+r.lengthSq();
      const step=.9*gain*angle*sign/n;
      move(i,r,step);
      move(j,w,step);
      move(k,u,step);
      move(l,v,step);
    }
  };
}
