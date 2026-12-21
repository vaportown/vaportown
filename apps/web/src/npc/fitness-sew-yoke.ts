
import { Matrix4, MathUtils, Vector3, type BufferGeometry, type Skeleton } from "three";

const {smoothstep:smooth}=MathUtils;

// A shoulder can rise inside the yoke even while the armhole is clear.
// Intersect a small set of shoulder samples with the actual shirt in the
// rotating chest frame. The two sides have separate clearances.
export function supportYoke(g:BufferGeometry,body:BufferGeometry,rig:Skeleton) {
  const p=g.getAttribute("position"),skin=body.getAttribute("position"),ix=g.index!.array;
  const inverse=new Matrix4(),matrices=new Map<number,Matrix4>();
  const spine=rig.bones.findIndex(b=>b.name==="Spine2");
  function sample(geometry:BufferGeometry) {
    const pos=geometry.getAttribute("position");
    const ids=geometry.getAttribute("skinIndex"),mass=geometry.getAttribute("skinWeight");
    const indices:number[]=[],weights:number[]=[],palette:Matrix4["elements"][]=[];
    const points:Vector3[]=[];
    function add(i:number) {
      for(let k=0;k<4;k++) {
        const id=ids.getComponent(i,k);
        let matrix=matrices.get(id);
        if(!matrix) matrices.set(id,matrix=new Matrix4());
        weights.push(mass.getComponent(i,k));
        palette.push(matrix.elements);
      }
      indices.push(i);
      const point=new Vector3();
      points.push(point);
      return point;
    }
    function update() {
      for(let j=0;j<indices.length;j++) {
        const i=indices[j]!,x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
        let a=0,b=0,c=0;
        for(let k=4*j;k<4*j+4;k++) {
          const w=weights[k]!,m=palette[k]!;
          if(!w) continue;
          a+=w*(m[0]*x+m[4]*y+m[8]*z+m[12]);
          b+=w*(m[1]*x+m[5]*y+m[9]*z+m[13]);
          c+=w*(m[2]*x+m[6]*y+m[10]*z+m[14]);
        }
        points[j]!.set(a,b,c);
      }
    }
    return {add,update};
  }
  const shirt=sample(g),shoulder=sample(body);
  const sides=[-1,1].map(side=>{
    const nodes:number[]=[],gains:number[]=[];
    const patch:Vector3[]=[],surface:Vector3[]=[];
    const anchor=new Map<number,Vector3>();
    for(let i=0;i<p.count;i++) {
      const x=side*p.getX(i),y=p.getY(i),z=p.getZ(i)-.021;
      if(x<.07 || x>.197 || y<1.403 || Math.abs(z)>.128) continue;
      nodes.push(i);
      gains.push(smooth(x,.07,.116)*(1-smooth(x,.139,.197))*smooth(y,1.403,1.47)
        *Math.exp(-((z/.068)**2))*(1-smooth(Math.abs(z),.093,.128)));
      if(y>1.424 && x>.086 && Math.abs(z)<.086) anchor.set(i,shirt.add(i));
    }
    for(let i=0;i<ix.length;i+=3) {
      const a=anchor.get(ix[i]!);
      if(!a) continue;
      const b=anchor.get(ix[i+1]!),c=anchor.get(ix[i+2]!);
      if(b && c) patch.push(a,b,c);
    }
    for(let i=0;i<skin.count;i++) {
      const x=skin.getX(i)*side;
      if(x<.138 || x>.186 || skin.getY(i)<1.426 || Math.abs(skin.getZ(i)-.021)>.049) continue;
      surface.push(shoulder.add(i));
    }
    return ()=>{
      let rise=0;
      for(const q of surface) {
        const x=q.x*side;
        if(x<.081 || x>.17 || q.y<1.423) continue;
        let high=-Infinity;
        for(let j=0;j<patch.length;j+=3) {
          const a=patch[j]!,b=patch[j+1]!,c=patch[j+2]!;
          if(q.x<Math.min(a.x,b.x,c.x) || q.x>Math.max(a.x,b.x,c.x) ||
             q.z<Math.min(a.z,b.z,c.z) || q.z>Math.max(a.z,b.z,c.z)) continue;
          const u=b.x-a.x,v=b.z-a.z,r=c.x-a.x,t=c.z-a.z;
          const det=u*t-v*r;
          if(Math.abs(det)<1.e-9) continue;
          const e=q.x-a.x,f=q.z-a.z;
          const h=(t*e-r*f)/det,k=(u*f-v*e)/det;
          if(h>=0 && k>=0 && h+k<=1) high=Math.max(high,a.y+h*(b.y-a.y)+k*(c.y-a.y));
        }
        if(!Number.isFinite(high)) continue;
        const gate=smooth(x,.081,.094)*(1-smooth(x,.147,.17))*smooth(q.y,1.423,1.466);
        rise=Math.max(rise,gate*(q.y+.0048-high));
      }
      if(!rise) return;
      const lift=Math.min(.017,rise*1.18);
      for(let j=0;j<nodes.length;j++) {
        const i=nodes[j]!;
        p.setY(i,p.getY(i)+gains[j]!*lift);
      }
    };
  });
  return ()=>{
    inverse.multiplyMatrices(rig.bones[spine]!.matrixWorld,rig.boneInverses[spine]!).invert();
    for(const [id,m] of matrices)
      m.multiplyMatrices(inverse,rig.bones[id]!.matrixWorld).multiply(rig.boneInverses[id]!);
    shirt.update();
    shoulder.update();
    for(const lift of sides) lift();
  };
}
