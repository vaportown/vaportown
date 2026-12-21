import { type BufferGeometry, MathUtils, Ray, Triangle, Vector3 } from "three";

// Re-register the hip and waist after grading the height of the belt.
// The front thigh and abdomen separate by several centimetres in a
// squat. Carrying weights from a shorter rise can leave the band on
// the thigh and pull the moving abdomen through the elastic.
export function bindWaist(g:BufferGeometry,body:BufferGeometry,elastic=false,belt?:Float32Array) {
  const edge=g.getAttribute("binding"),uv=g.getAttribute("uv");
  const p=g.getAttribute("position"),ids=g.getAttribute("skinIndex"),weights=g.getAttribute("skinWeight");
  const q=body.getAttribute("cutPosition")??body.getAttribute("position"),ix=body.index!.array;
  const bones=body.getAttribute("skinIndex"),load=body.getAttribute("skinWeight");
  const floor=.827,ceiling=1.162;
  const row=(y:number)=>Math.floor((y-floor)/.013);
  // A ray can meet only the angular sector swept by the triangle
  // about the waist. Unwrap at one corner, falling back to the full
  // row if the face spans the centre. Keep source order for ties on
  // shared edges, including a ray exactly at the back seam.
  const rows=row(ceiling)+1,columns=32;
  const slices=Array.from({length:rows*columns},()=>[] as number[]);
  const sector=(x:number,z:number)=>Math.atan2(x,z)*(columns/(2*Math.PI));
  const angle=(i:number)=>sector(q.getX(i),q.getZ(i)-.025);
  const cell=(y:number,x:number)=>y*columns+(x&(columns-1));
  for(let i=0;i<ix.length;i+=3) {
    const a=q.getY(ix[i]!),b=q.getY(ix[i+1]!),c=q.getY(ix[i+2]!);
    const begin=Math.max(0,row(Math.min(a,b,c)));
    const end=Math.min(rows-1,row(Math.max(a,b,c)));
    if(end<begin) continue;
    const u=angle(ix[i]!),db=angle(ix[i+1]!)-u,dc=angle(ix[i+2]!)-u;
    const v=db-columns*Math.round(db/columns),w=dc-columns*Math.round(dc/columns);
    const left=u+Math.min(0,v,w),right=u+Math.max(0,v,w);
    const full=right-left>=columns*.5;
    const lo=full ? 0 : Math.floor(left-1e-7),hi=full ? columns-1 : Math.floor(right+1e-7);
    for(let j=begin;j<=end;j++) for(let k=lo;k<=hi;k++) slices[cell(j,k)]!.push(i);
  }
  const hit=new Vector3(),blend=new Vector3(),tri=new Triangle(),ray=new Ray();
  const joint=new Map<number,number>();
  const normal=new Vector3(),smooth=MathUtils.smoothstep;
  function add(index:number,value:number) {
    if(value>0) joint.set(index,(joint.get(index)??0)+value);
  }
  function copy(i:number,scale:number) {
    for(let j=0;j<4;j++) add(bones.getComponent(i,j),scale*load.getComponent(i,j));
  }
  for(let i=0;i<p.count;i++) {
    let y=p.getY(i);
    if(y<=floor || y>=ceiling || Math.abs(p.getX(i))>.324) continue;
    if(belt && !belt[i]) continue;
    if(elastic && (uv.getY(i)<.431 || y<.858 || y>1.099)) continue;
    const x=p.getX(i),z=p.getZ(i)-.025;
    const gain=belt ? 1-smooth(y-belt[i]!,-.026,.084) :
      smooth(y,elastic ? .858 : floor,.936)*(1-smooth(y,1.061,ceiling));
    if(gain===0) continue;
    // Sample inside the cut even for the few courses flying above the
    // band. This projects from the rest shape on repeated outfit edits.
    if(belt) y=Math.min(y,belt[i]!-.015);
    const depth=elastic ? edge.getX(i) : 0;
    if(elastic) {
      // A doubled elastic strip smooths small variations in the cut.
      const crest=1.036-.006*smooth(Math.abs(x),.056,.177)+.006*(1-smooth(z,-.096,-.031));
      y+=gain*(1-smooth(depth,.006,.045))*MathUtils.clamp(crest-y,-.009,.012)*.68;
    }
    const radius=Math.sqrt(x*x+z*z);
    if(radius<.056) continue;
    ray.origin.set(0,y,.025);
    ray.direction.set(x/radius,0,z/radius);
    let best=.059,face=-1,reach=0,alignment=0;
    const bin=cell(row(y),Math.floor(sector(x,z)));
    for(const offset of slices[bin]!) {
      tri.a.fromBufferAttribute(q,ix[offset]!);
      tri.b.fromBufferAttribute(q,ix[offset+1]!);
      tri.c.fromBufferAttribute(q,ix[offset+2]!);
      if(!ray.intersectTriangle(tri.a,tri.b,tri.c,false,hit)) continue;
      const gap=Math.abs(ray.origin.distanceTo(hit)-radius);
      if(gap>best) continue;
      best=gap;
      face=offset;
      tri.getBarycoord(hit,blend);
      if(elastic) {
        reach=ray.origin.distanceTo(hit);
        alignment=tri.getNormal(normal).dot(ray.direction);
      }
    }
    if(face<0) continue;
    if(elastic) {
      // Keep the whole elastic over the projected abdomen, including
      // its lower edge where the inner face turns into the hip crease.
      const room=.0028+.0013*smooth(depth,0,.018);
      const contact=reach+room/Math.max(.64,alignment);
      const r=MathUtils.lerp(radius,contact,smooth(y,.866,.956));
      p.setXYZ(i,r*ray.direction.x,y,.025+r*ray.direction.z);
    }
    joint.clear();
    for(let j=0;j<4;j++) add(ids.getComponent(i,j),weights.getComponent(i,j)*(1-gain));
    copy(ix[face]!,blend.x*gain);
    copy(ix[face+1]!,blend.y*gain);
    copy(ix[face+2]!,blend.z*gain);
    const order=Array.from(joint).sort((a,b)=>b[1]-a[1]).slice(0,4);
    const sum=order.reduce((r,[,w])=>r+w,0);
    for(let j=0;j<4;j++) {
      ids.setComponent(i,j,order[j]?.[0]??0);
      weights.setComponent(i,j,(order[j]?.[1]??0)/sum);
    }
  }
  if(elastic) p.needsUpdate=true;
  ids.needsUpdate=weights.needsUpdate=true;
}
