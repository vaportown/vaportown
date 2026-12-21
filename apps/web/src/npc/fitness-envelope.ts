import { Box3, Triangle, Vector3, type BufferGeometry } from "three";

type Panel={
  tri:Triangle;normal:Vector3;na:Vector3;nb:Vector3;nc:Vector3;
  left:number;right:number;bottom:number;top:number;back:number;front:number;seen:number;
};
const width=.041;
const cell=(x:number)=>Math.floor(x/width);
const key=(x:number,y:number,z:number)=>x+128*(y+128*z);

// Signed distance and outward normal near the shape in bind coordinates.
// Index triangle boxes so a cloth vertex need not scan the whole body.
// A single cell's halo covers the entire requested clearance band.
export function envelope(geometries:BufferGeometry[],from=.034,to=1.574,position:"position"|"cutPosition"="position") {
  const cells=new Map<number,Panel[]>();
  const box=new Box3();
  for(const g of geometries) {
    const p=g.getAttribute(position),index=g.index;
    const points=Array.from({length:p.count},(_,i)=>new Vector3().fromBufferAttribute(p,i));
    const normals=points.map(()=>new Vector3());
    const delta=new Vector3(),offset=new Vector3();
    for(let i=0;i<(index?.count??p.count);i+=3) {
      const a=index ? index.getX(i) : i;
      const b=index ? index.getX(i+1) : i+1;
      const c=index ? index.getX(i+2) : i+2;
      const u=points[a]!,v=points[b]!,w=points[c]!;
      if(Math.min(u.y,v.y,w.y)>to || Math.max(u.y,v.y,w.y)<from) continue;
      const normal=delta.subVectors(v,u).cross(offset.subVectors(w,u));
      if(normal.lengthSq()<1e-18) continue;
      const na=normals[a]!,nb=normals[b]!,nc=normals[c]!;
      na.add(normal);
      nb.add(normal);
      nc.add(normal);
      box.makeEmpty().expandByPoint(u).expandByPoint(v).expandByPoint(w);
      const panel={tri:new Triangle(u,v,w),normal:normal.clone().normalize(),na,nb,nc,
        left:box.min.x,right:box.max.x,bottom:box.min.y,top:box.max.y,back:box.min.z,front:box.max.z,seen:0};
      for(let x=cell(box.min.x);x<=cell(box.max.x);x++)
        for(let y=cell(box.min.y);y<=cell(box.max.y);y++)
          for(let z=cell(box.min.z);z<=cell(box.max.z);z++) {
            const id=key(x,y,z);
            if(!cells.has(id)) cells.set(id,[]);
            cells.get(id)!.push(panel);
          }
    }
    for(const n of normals) n.normalize();
  }
  const temp=new Vector3(),bary=new Vector3(),delta=new Vector3(),closest=new Vector3();
  const outside=(v:number,x:number)=>Math.max(0,x*width-v,v-(x+1)*width)**2;
  const halo=[0,1,-1];
  let stamp=0;
  return (v:Vector3,n:Vector3)=>{
    stamp++;
    let best=width*width;
    let panel:Panel|undefined;
    const x0=cell(v.x),y0=cell(v.y),z0=cell(v.z);
    for(const dx of halo) {
      const x=x0+dx,sx=outside(v.x,x);
      if(sx>=best) continue;
      for(const dy of halo) {
        const y=y0+dy,sy=sx+outside(v.y,y);
        if(sy>=best) continue;
        for(const dz of halo) {
          const z=z0+dz;
          if(sy+outside(v.z,z)>=best) continue;
          const list=cells.get(key(x,y,z));
          if(!list) continue;
          for(const item of list) {
            // The same triangle spans several cells. Visit it once,
            // rejecting boxes farther than the best known contact.
            if(item.seen===stamp) continue;
            item.seen=stamp;
            const ex=v.x<item.left ? item.left-v.x : v.x>item.right ? v.x-item.right : 0;
            const ey=v.y<item.bottom ? item.bottom-v.y : v.y>item.top ? v.y-item.top : 0;
            const ez=v.z<item.back ? item.back-v.z : v.z>item.front ? v.z-item.front : 0;
            if(ex*ex+ey*ey+ez*ez>best+1.e-16) continue;
            item.tri.closestPointToPoint(v,temp);
            const d=temp.distanceToSquared(v);
            if(d>=best) continue;
            best=d;
            panel=item;
            closest.copy(temp);
          }
        }
      }
    }
    n.setScalar(0);
    if(!panel) return Infinity;
    delta.subVectors(v,closest);
    const {na,nb,nc,normal,tri}=panel;
    if(tri.getBarycoord(closest,bary))
      n.addScaledVector(na,bary.x).addScaledVector(nb,bary.y).addScaledVector(nc,bary.z).normalize();
    if(n.dot(normal)<.2) n.copy(normal);
    const distance=Math.sqrt(best);
    const sign=delta.dot(n)<0 ? -1 : 1;
    if(distance>1e-6) n.lerp(delta.multiplyScalar(sign/distance),.64).normalize();
    return sign*distance;
  };
}

export type Envelope=ReturnType<typeof envelope>;
