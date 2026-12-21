import * as T from "three";

// Diffuse changes in the shape field, preserving the neutral curvature.
// At a deep bend a few crowded rows can distort the rendered outline
// even if every triangle retains its winding. Solve on welded vertices
// and taper to zero on the surrounding unmodified rings.
export function relaxShape(source:T.BufferGeometry,rep:number[],rim:Set<number>,amount:(x:number,y:number,z:number)=>number) {
  const neutral=source.getAttribute("headRest"),position=source.getAttribute("position");
  const n=neutral.count;
  const rows=new Map<number,{gain:number;near:Set<number>}>();
  for(let i=0;i<n;i++) if(i===rep[i] && !rim.has(i)) {
    const gain=amount(Math.abs(neutral.getX(i)),neutral.getY(i),neutral.getZ(i));
    if(gain>0) rows.set(i,{gain,near:new Set()});
  }
  const edges=source.index!;
  for(let i=0;i<edges.count;i+=3) for(let j=0;j<3;j++) {
    const a=rep[edges.getX(i+j)]!,b=rep[edges.getX(i+(j+1)%3)]!;
    rows.get(a)?.near.add(b);
    rows.get(b)?.near.add(a);
  }
  const targets=rep.flatMap((id,i)=>rows.has(id) ? [i] : []);
  const apply=[...rows].map(([id,{gain,near}])=>({id,gain,near:[...near]}));
  const values=new Float32Array(n),next=new Float32Array(n);
  return (passes:number)=>{
    for(let axis=0;axis<3;axis++) {
      for(let i=0;i<n;i++) values[i]=position.getComponent(i,axis)-neutral.getComponent(i,axis);
      for(let pass=0;pass<passes;pass++) {
        for(const {id,gain,near} of apply) {
          let total=0;
          for(let k=0;k<near.length;k++) total+=values[near[k]!]!;
          next[id]=T.MathUtils.lerp(values[id]!,total/near.length,gain);
        }
        for(const {id} of apply) values[id]=next[id]!;
      }
      for(const i of targets) position.setComponent(i,axis,neutral.getComponent(i,axis)+values[rep[i]!]!);
    }
  };
}
