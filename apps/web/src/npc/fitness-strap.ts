import { BufferAttribute, DynamicDrawUsage, MathUtils, Triangle, Vector3, type SkinnedMesh } from "three";
import { contactPalette } from "./fitness-contact-palette";
import type { knitMesh } from "./fitness-knit-mesh";
import type { turnBinding } from "./fitness-sew-binding";

const {smoothstep:smooth,clamp}=MathUtils;
type Mesh=ReturnType<typeof knitMesh>;
type Tape=ReturnType<typeof turnBinding>;

// Find the shoulder under the return of each strap on the *refined*
// skin. The original pattern was cut on two coarser meshes. Reusing its
// triangle indices here can put a folded edge in the air after a shrug.
function shoulderPatch(arm:SkinnedMesh) {
  const g=arm.geometry,p=g.getAttribute("position"),rest=g.getAttribute("headRest"),index=g.index!;
  const cell=(x:number)=>Math.floor(x/.016);
  const key=(x:number,y:number,z:number)=>x+64*(y+64*z);
  const buckets=new Map<number,number[]>();
  const a=new Vector3(),b=new Vector3(),c=new Vector3(),near=new Vector3(),bary=new Vector3();
  const tri=new Triangle(a,b,c);
  function read(t:number) {
    a.fromBufferAttribute(p,index.getX(t));
    b.fromBufferAttribute(p,index.getX(t+1));
    c.fromBufferAttribute(p,index.getX(t+2));
  }
  const margin=.007;
  for(let t=0;t<index.count;t+=3) {
    const i=index.getX(t);
    if(rest.getY(i)<1.315 || Math.abs(rest.getX(i))>.234) continue;
    read(t);
    const x1=cell(Math.max(a.x,b.x,c.x)+margin),y1=cell(Math.max(a.y,b.y,c.y)+margin),z1=cell(Math.max(a.z,b.z,c.z)+margin);
    for(let x=cell(Math.min(a.x,b.x,c.x)-margin);x<=x1;x++)
      for(let y=cell(Math.min(a.y,b.y,c.y)-margin);y<=y1;y++)
        for(let z=cell(Math.min(a.z,b.z,c.z)-margin);z<=z1;z++) {
          const k=key(x,y,z),bucket=buckets.get(k);
          if(bucket) bucket.push(t);
          else buckets.set(k,[t]);
        }
  }
  return (point:Vector3)=>{
    const faces=buckets.get(key(cell(point.x),cell(point.y),cell(point.z)));
    if(!faces) return;
    let best=margin*margin,found=-1;
    for(const t of faces) {
      read(t);
      const d=tri.closestPointToPoint(point,near).distanceToSquared(point);
      if(d>=best || !tri.getBarycoord(near,bary)) continue;
      best=d;
      found=t;
    }
    if(found<0) return;
    read(found);
    tri.closestPointToPoint(point,near);
    tri.getBarycoord(near,bary);
    return {a:index.getX(found),b:index.getX(found+1),c:index.getX(found+2),bary:bary.clone()};
  };
}

// The edge and material distances belong to the pattern. Compute
// the taper once per cut and reuse it on different bodies and poses.
type Row={i:number;sites:number[];weights:number[];total:number;d:number;gain:number};
const templates=new WeakMap<Mesh,Row[]>();
function spread(fabric:Mesh) {
  const cached=templates.get(fabric);
  if(cached) return cached;
  const {points,edges,distances}=fabric;
  const rows:Row[]=[];
  for(let i=0;i<points.length;i++) {
    const r=points[i]!,d=distances[i]!;
    if(d<=0 || r.y<1.363 || d>=.022) continue;
    let total=0;
    const sites:number[]=[],weights:number[]=[];
    for(const [id] of edges) {
      if(points[id]!.y<1.363) continue;
      const length=r.distanceToSquared(points[id]!);
      if(length>.026**2) continue;
      const weight=(1-length/.026**2)**2/(length+.000012);
      total+=weight;
      sites.push(id);
      weights.push(weight);
    }
    if(!total) continue;
    const gain=smooth(r.y,1.363,1.415)*(1-smooth(d,.002,.022));
    rows.push({i,sites,weights,total,d,gain});
  }
  templates.set(fabric,rows);
  return rows;
}

// Attach the lining, then taper its displacement into the cloth. All
// six courses of the tape travel as a unit, preserving the rolled edge.
export function strapContact(mesh:SkinnedMesh,fabric:Mesh,tape:Tape,arm:SkinnedMesh,narrow=false) {
  const g=mesh.geometry,p=g.getAttribute("position"),cut=arm.geometry.getAttribute("baseCut");
  const seat=g.getAttribute("strapSeat") as BufferAttribute;
  seat.setUsage(DynamicDrawUsage);
  seat.array.fill(0);
  const surface=shoulderPatch(arm),q=new Vector3(),u=new Vector3(),v=new Vector3(),n=new Vector3();
  const {points,edges}=fabric;
  const anchors:{id:number;end:number;a:number;b:number;c:number;w:Vector3}[]=[];
  const spans=new Float32Array(points.length);
  const depth=(i:number)=>(cut.getX(i)-.0025)**2;
  for(const [id] of edges) {
    const point=points[id]!;
    if(point.y<1.363) continue;
    const end=tape.last(id);
    const hit=surface(q.fromBufferAttribute(p,end));
    if(!hit) continue;
    const {a,b,c,bary:w}=hit;
    // The pressure curve is symmetric around its centre. Use the
    // weighted second moment so a triangle crossing the peak carries
    // less load than one with all three vertices on the peak.
    const distance=.0025+Math.sqrt(w.x*depth(a)+w.y*depth(b)+w.z*depth(c));
    const gain=smooth(point.y,1.363,1.415);
    anchors.push({id,end,a,b,c,w});
    seat.setXYZ(id,0,distance,gain);
  }
  const rows=spread(fabric);
  for(const {i,d,gain} of rows) seat.setXYZ(i,0,d,gain);
  const copies=tape.copies;
  for(let j=0;j<copies.length;j++) seat.copyAt(j+points.length,seat,copies[j]!);
  const active=new Set(anchors.flatMap(({a,b,c})=>[a,b,c]));
  const skin=contactPalette(arm.geometry,arm,active);
  const pointsOnArm:Vector3[]=new Array(arm.geometry.getAttribute("position").count);
  const vertices=Array.from(active,i=>({i,point:pointsOnArm[i]=new Vector3()}));
  const tapePoints=contactPalette(g,mesh,new Set(anchors.flatMap(({end})=>[end,end-3])));
  const face=new Vector3();
  return ()=>{
    const onSkin=skin(arm),onTape=tapePoints(mesh);
    for(const {i,point} of vertices) onSkin(i,point);
    for(const {id,end,a,b,c,w} of anchors) {
      q.copy(pointsOnArm[a]!);
      u.subVectors(pointsOnArm[b]!,q);
      v.subVectors(pointsOnArm[c]!,q);
      n.crossVectors(u,v).normalize();
      q.addScaledVector(u,w.y).addScaledVector(v,w.z);
      const gap=onTape(end,u).dot(n)-q.dot(n);
      // At high abduction the folded section can rotate into the
      // shoulder. Reserve space for its face as well as the lining.
      const thickness=onTape(end-3,face).sub(u).dot(n);
      // A narrow strap spans the fold over the shoulder with fewer
      // triangles. Keep the chords clear when both ends have seated.
      const crown=smooth(points[id]!.y,1.423,1.469)*(1-smooth(Math.abs(points[id]!.z),.024,.069));
      const clearance=(narrow ? .00062+.00026*crown : .00023)+clamp(.00282-thickness,0,.00088);
      spans[id]=clamp(clearance-gap,-.003,.003);
      seat.setX(id,spans[id]!);
    }
    for(const {i,sites,weights,total} of rows) {
      let v=0;
      for(let j=0;j<sites.length;j++) v+=weights[j]!*spans[sites[j]!]!;
      seat.setX(i,v/total);
    }
    for(let j=0;j<copies.length;j++) seat.setX(j+points.length,spans[copies[j]!]!);
    seat.needsUpdate=true;
  };
}
