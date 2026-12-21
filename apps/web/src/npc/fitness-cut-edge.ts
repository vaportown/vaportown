import { BufferAttribute, BufferGeometry, MathUtils } from "three";

// Grade a free edge before subdivision. Split only the triangles crossed
// by the line. Keep duplicate UV islands separate, and sum skin weights
// by joint rather than interpolating their slot numbers.
export function clipLine(g:BufferGeometry,signed:(i:number)=>number) {
  const count=g.getAttribute("position").count,ix=g.index!.array;
  const distance=Float64Array.from({length:count},(_,i)=>{
    const d=signed(i);
    return Math.abs(d)<.00018 ? 0 : d;
  });
  if(distance.every(d=>d>=0)) return g;
  const ids=new Int32Array(count).fill(-1),split=new Map<number,number>();
  const source:number[]=[],other:number[]=[],ratio:number[]=[],faces:number[]=[];
  function corner(i:number) {
    if(ids[i]!<0) {
      ids[i]=source.length;
      source.push(i);other.push(i);ratio.push(0);
    }
    return ids[i]!;
  }
  function crossing(i:number,j:number) {
    if(!distance[i]) return corner(i);
    if(!distance[j]) return corner(j);
    const a=Math.min(i,j),b=Math.max(i,j);
    const key=a*count+b,known=split.get(key);
    if(known!==undefined) return known;
    const id=source.length;
    split.set(key,id);
    source.push(a);other.push(b);
    ratio.push(distance[a]!/(distance[a]!-distance[b]!));
    return id;
  }
  const polygon:number[]=[];
  for(let t=0;t<ix.length;t+=3) {
    if(distance[ix[t]!]!<=0 && distance[ix[t+1]!]!<=0 && distance[ix[t+2]!]!<=0) continue;
    polygon.length=0;
    let a=ix[t+2]!,inside=distance[a]!>=0;
    for(let k=0;k<3;k++) {
      const b=ix[t+k]!,next=distance[b]!>=0;
      if(inside!==next) polygon.push(crossing(a,b));
      if(next) polygon.push(corner(b));
      a=b;
      inside=next;
    }
    for(let k=2;k<polygon.length;k++) {
      const i=polygon[0]!,j=polygon[k-1]!,l=polygon[k]!;
      if(i!==j && i!==l && j!==l) faces.push(i,j,l);
    }
  }
  if(!faces.length) return g;
  const out=new BufferGeometry().setIndex(faces),n=source.length;
  for(const [name,attr] of Object.entries(g.attributes)) {
    if(name==="normal" || name==="skinIndex" || name==="skinWeight") continue;
    const w=attr.itemSize;
    const value=new BufferAttribute(new Float32Array(w*n),w);
    for(let i=0;i<n;i++) for(let k=0;k<w;k++) {
      const a=attr.getComponent(source[i]!,k),b=attr.getComponent(other[i]!,k);
      value.setComponent(i,k,MathUtils.lerp(a,b,ratio[i]!));
    }
    out.setAttribute(name,value);
  }
  const joint=g.getAttribute("skinIndex"),weight=g.getAttribute("skinWeight");
  if(joint && weight) {
    const link=new BufferAttribute(new Uint16Array(4*n),4),mass=new BufferAttribute(new Float32Array(4*n),4);
    const totals=new Map<number,number>();
    function add(i:number,share:number) {
      for(let k=0;k<4;k++) {
        const j=joint.getComponent(i,k),w=share*weight.getComponent(i,k);
        if(w>0) totals.set(j,(totals.get(j)??0)+w);
      }
    }
    for(let i=0;i<n;i++) {
      if(!ratio[i]) {
        for(let k=0;k<4;k++) {
          link.setComponent(i,k,joint.getComponent(source[i]!,k));
          mass.setComponent(i,k,weight.getComponent(source[i]!,k));
        }
        continue;
      }
      totals.clear();
      add(source[i]!,1-ratio[i]!);add(other[i]!,ratio[i]!);
      const terms=[...totals].sort((a,b)=>b[1]-a[1] || a[0]-b[0]).slice(0,4);
      const sum=terms.reduce((s,v)=>s+v[1],0);
      for(const [k,[id,w]] of terms.entries()) {
        link.setComponent(i,k,id);
        mass.setComponent(i,k,w/sum);
      }
    }
    out.setAttribute("skinIndex",link).setAttribute("skinWeight",mass);
  }
  out.computeVertexNormals();
  return out;
}
