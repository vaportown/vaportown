import { Vector3, type BufferAttribute, type BufferGeometry, type InterleavedBufferAttribute } from "three";
import type { Head } from "./fitness-head";

type Points=BufferAttribute|InterleavedBufferAttribute;

// Limit only a fold introduced by composing multiple shape controls.
// Evaluate the signed area in each triangle's bind frame. The gradient
// corrections sum to zero, so they do not pull the whole feature away
// from the face. The pass runs on edits, never on the animation clock.
function constraints(geometry:BufferGeometry) {
  const p=geometry.getAttribute("position"),index=geometry.index!;
  const lookup=new Map<string,number[]>(),groups:number[][]=[];
  for(let i=0;i<p.count;i++) {
    if(p.getY(i)<1.499) continue;
    const key=[p.getX(i),p.getY(i),p.getZ(i)].map(v=>Math.round(v*1e6)).join();
    const group=lookup.get(key)??[];
    group.push(i);
    groups[i]=group;
    lookup.set(key,group);
  }
  const rows:number[]=[],a=new Vector3(),b=new Vector3(),n=new Vector3();
  for(let t=0;t<index.count;t+=3) {
    const i=index.getX(t),j=index.getX(t+1),k=index.getX(t+2);
    if(!groups[i] || !groups[j] || !groups[k]) continue;
    a.fromBufferAttribute(p,i).sub(n.fromBufferAttribute(p,k));
    b.fromBufferAttribute(p,j).sub(n);
    const area=n.crossVectors(a,b).length();
    if(area<1e-10) continue;
    n.divideScalar(area);
    rows.push(i,j,k,n.x,n.y,n.z,area*.11);
  }
  return {groups,table:new Float64Array(rows)};
}

const cache=new WeakMap<Head,ReturnType<typeof constraints>>();

export function faceFit(head:Head,geometry:BufferGeometry) {
  if(!cache.has(head)) cache.set(head,constraints(geometry));
  const {table,groups}=cache.get(head)!;
  const n=new Vector3(),a=new Vector3(),b=new Vector3(),c=new Vector3();
  const d=new Vector3(),e=new Vector3(),f=new Vector3();
  return (p:Points,offsets:Float32Array)=>{
    let moved=0;
    function shift(index:number,s:number,v:Vector3) {
      v.multiplyScalar(s);
      for(const i of groups[index]!) {
        p.setXYZ(i,p.getX(i)+v.x,p.getY(i)+v.y,p.getZ(i)+v.z);
        offsets[3*i]!+=v.x;
        offsets[3*i+1]!+=v.y;
        offsets[3*i+2]!+=v.z;
      }
    }
    for(let pass=0;pass<5;pass++) {
      let count=0;
      for(let t=0;t<table.length;t+=7) {
        const i=table[t]!,j=table[t+1]!,k=table[t+2]!;
        n.fromArray(table,t+3);
        c.fromBufferAttribute(p,k);
        a.fromBufferAttribute(p,i).sub(c);
        b.fromBufferAttribute(p,j).sub(c);
        const gap=table[t+6]!-c.crossVectors(a,b).dot(n);
        if(gap<1.e-11) continue;
        d.crossVectors(b,n);
        e.crossVectors(n,a);
        f.addVectors(d,e).negate();
        const s=gap/Math.max(1e-11,d.lengthSq()+e.lengthSq()+f.lengthSq());
        shift(i,s,d);
        shift(j,s,e);
        shift(k,s,f);
        count++;
      }
      if(!count) break;
      moved+=count;
    }
    return moved;
  };
}
