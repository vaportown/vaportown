import type { BufferGeometry } from "three";

const keys=new WeakMap<BufferGeometry,()=>number>();

// Facial morphs reach below the jaw into the neck. An upper garment
// uses those points in both the neck opening and the shoulder fit.
// Watch the actual bind surface so colours, hair and upper-face edits
// do not invalidate a cut. The authored anchors stop at 1.581 m on
// this rig. Include the adjacent ring for the contact normals.
export function collarKey(geometry:BufferGeometry) {
  const prior=keys.get(geometry);
  if(prior) return prior;
  const rest=geometry.getAttribute("position");
  const ids:number[]=[];
  for(let i=0;i<rest.count;i++) {
    const y=rest.getY(i);
    if(y>=1.38 && y<=1.601 && Math.abs(rest.getX(i))<.18) ids.push(i);
  }
  const last=new Float64Array(ids.length*3);
  let revision=0;
  const read=()=>{
    const p=geometry.getAttribute("position");
    let changed=false;
    for(let j=0;j<ids.length;j++) {
      const i=ids[j]!,k=3*j;
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      if(last[k]===x && last[k+1]===y && last[k+2]===z) continue;
      last[k]=x; last[k+1]=y; last[k+2]=z;
      changed=true;
    }
    if(changed) revision++;
    return revision;
  };
  keys.set(geometry,read);
  return read;
}
