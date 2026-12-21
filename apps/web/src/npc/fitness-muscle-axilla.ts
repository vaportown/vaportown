import { Matrix4, Vector3, type SkinnedMesh } from "three";

const lift=-.30,forward=.40;
export function foldAxis(side:number,across:Vector3,up:Vector3,front:Vector3,out:Vector3) {
  return out.copy(across).multiplyScalar(side).addScaledVector(up,lift).addScaledVector(front,forward);
}
export function foldOffset(side:number,amount:number,out:Vector3) {
  out.x+=side*amount;
  out.y+=lift*amount;
  out.z+=forward*amount;
  return out;
}

// A forward reach can drag the anterior fold inside the rib cage. Use the
// same sliding field on both lips of the fold and their garment layers.
export function axillarySlide(p:Vector3) {
  const x=Math.abs(p.x),y=p.y;
  const u=(x-.1985-.52*(y-1.337)+.26*(p.z-.063))/.0106;
  const a=(x-.214)/.0425,b=(y-1.330)/.065,c=(p.z-.067)/.05;
  return Math.tanh(u)*Math.exp(-a*a-b*b-c*c);
}
export const axillaryGLSL=`
  vec3 axillarySlide(vec3 p) {
    vec3 r=(p-vec3(.214,1.33,.067))/vec3(.0425,.065,.05);
    float u=(p.x-.1985-.52*(p.y-1.337)+.26*(p.z-.063))/.0106;
    return vec3(1.,${lift},${forward})*tanh(u)*exp(-dot(r,r));
  }
`;

// The change in projected area is linear in slip because all points
// move along the same direction. Probe the fitted surface to find
// how much slip its current bone transforms require. No pressure is
// applied to an uncompressed fold.
export function axillaryContact(mesh:SkinnedMesh|undefined,side:number) {
  if(!mesh) return ()=>0;
  const g=mesh.geometry,ix=g.index!,p=g.getAttribute("position");
  const w=g.getAttribute("skinWeight"),j=g.getAttribute("skinIndex");
  const matrices=new Map<number,Matrix4>();
  const point=(i:number)=>{
    const bind=new Vector3().fromBufferAttribute(p,i),posed=new Vector3();
    const blend:{bone:Matrix4;weight:number}[]=[];
    for(let k=0;k<4;k++) {
      const weight=w.getComponent(i,k);
      if(!weight) continue;
      const id=j.getComponent(i,k);
      let bone=matrices.get(id);
      if(!bone) matrices.set(id,bone=new Matrix4());
      blend.push({bone,weight});
    }
    return {bind,posed,blend,slip:axillarySlide(bind)};
  };
  type Point=ReturnType<typeof point>;
  const points=new Map<number,Point>();
  const tris:{a:Point;b:Point;c:Point;n:Vector3;area:number}[]=[];
  for(let i=0;i<p.count;i++) {
    const x=(side*p.getX(i)-.206)/.019;
    if(Math.abs(x)>=1) continue;
    const y=(p.getY(i)-1.335)/.052,z=(p.getZ(i)-.062)/.029;
    if(x*x+y*y+z*z<1) points.set(i,point(i));
  }
  const u=new Vector3(),v=new Vector3(),normal=new Vector3(),cross=new Vector3();
  for(let i=0;i<ix.count;i+=3) {
    const a=points.get(ix.getX(i));
    if(!a) continue;
    const b=points.get(ix.getX(i+1)),c=points.get(ix.getX(i+2));
    if(!b || !c) continue;
    const n=new Vector3().crossVectors(u.subVectors(b.bind,a.bind),v.subVectors(c.bind,a.bind));
    const area=n.length();
    if(area>1e-11) tris.push({a,b,c,n:n.normalize(),area});
  }
  const scratch=new Vector3(),axis=new Vector3();
  const basis=[...matrices],nodes=[...points.values()];
  return (relative:(id:number)=>Matrix4,direction:Vector3,reach:number)=>{
    if(!reach) return 0;
    for(const [i,m] of basis) m.copy(relative(i));
    for(const {bind,posed,blend} of nodes) {
      posed.setScalar(0);
      for(const {bone,weight} of blend) posed.addScaledVector(scratch.copy(bind).applyMatrix4(bone),weight);
    }
    let total=0,amount=0;
    for(const {a,b,c,n,area} of tris) {
      normal.setScalar(0);
      for(const {bone,weight} of a.blend) normal.addScaledVector(scratch.copy(n).transformDirection(bone),weight);
      normal.normalize();
      u.subVectors(b.posed,a.posed);
      v.subVectors(c.posed,a.posed);
      const compression=.325-cross.crossVectors(u,v).dot(normal)/area;
      if(compression<=0) continue;
      axis.copy(v).multiplyScalar(b.slip-a.slip).addScaledVector(u,a.slip-c.slip);
      const gain=cross.crossVectors(direction,axis).dot(normal)/area;
      if(gain<=0) continue;
      // Regularize weak directions and favour the most compressed
      // triangles without a hard switch between adjacent contacts.
      const slip=compression*gain/(gain*gain+13*13);
      const w=1e4*slip*slip,weight=w*w*w;
      amount+=weight*slip;
      total+=weight;
    }
    const slip=amount/(total+1e-6);
    return reach*(slip<.008 ? slip : .008+.002*Math.tanh((slip-.008)/.002));
  };
}
