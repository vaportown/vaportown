import * as T from "three";
import { rings } from "./fitness-joint-light";

type Link={index:number;position:T.Vector3;direction:T.Vector3;upper:T.Vector3;transverse:T.Vector3};
type Hand={index:number;chains:{segments:Link[]}[]};
const smooth=T.MathUtils.smoothstep;
const size=16;

// The proximal side of a flexing finger moves past the palm if the
// blend is too short on the inside. Fit a wider transition on the pad,
// keep the tighter arc on the back, and preserve each digit's share of
// the web where two neighbouring fingers meet.
function axes(hand:Hand) {
  const lookup=new Map<number,number>([[hand.index,0]]);
  const bones=[hand.index];
  const chains=[...hand.chains.slice(1),hand.chains[0]!].map(({segments},i)=>{
    const [a,b,c]=segments as [Link,Link,Link];
    for(const {index} of segments) {
      lookup.set(index,bones.length);
      bones.push(index);
    }
    const hinge=a.direction.clone().add(b.direction).normalize();
    const span=[1,1.1,.962,.829,1][i]!;
    return {a,b,c,hinge,span};
  });
  return {chains,lookup,bones};
}

// Project onto the four available GPU joint slots in descending order.
// Drop the smallest component last and normalize only the retained mass.
function store(g:T.BufferGeometry,i:number,bones:number[],v:Float32Array,start:number) {
  const ids=g.getAttribute("skinIndex"),w=g.getAttribute("skinWeight");
  let a=-1,b=-1,c=-1,d=-1,A=0,B=0,C=0,D=0;
  for(let k=0;k<size;k++) {
    const x=v[start+k]!;
    if(x>D) {
      if(x>C) {
        D=C;d=c;
        if(x>B) {
          C=B;c=b;
          if(x>A) {B=A;b=a;A=x;a=k;}
          else {B=x;b=k;}
        } else {C=x;c=k;}
      } else {D=x;d=k;}
    }
  }
  const scale=1/(A+B+C+D);
  ids.setXYZW(i,bones[a]!,bones[b]??0,bones[c]??0,bones[d]??0);
  w.setXYZW(i,A*scale,B*scale,C*scale,D*scale);
}

// Smooth the palm and the thumb saddle along the surface. A Euclidean
// filter would transfer a finger joint to its neighbour whenever the
// fingers lie close together. UV splits must use one common ring.
function soften(g:T.BufferGeometry,weld:number[],field:Float32Array,amount:Float32Array) {
  const {starts,values}=rings(weld,g.index!);
  const bind=g.getAttribute("headRest");
  const p=new T.Vector3(),q=new T.Vector3();
  const mass=new Float32Array(values.length);
  const samples:number[]=[];
  for(let i=0;i<weld.length;i++) if(weld[i]===i && amount[i]!>0) {
    const lo=starts[i]!,hi=starts[i+1]!;
    p.fromBufferAttribute(bind,i);
    let total=0;
    for(let k=lo;k<hi;k++) {
      const j=values[k]!;
      const length=p.distanceTo(q.fromBufferAttribute(bind,j));
      const f=Math.max(.18,length*1e3)**-1.25;
      mass[k]=f;
      total+=f;
    }
    for(let k=lo;k<hi;k++) mass[k]=.833*mass[k]!/total;
    if(total>0) samples.push(i);
  }
  let current=field.slice(),next=current.slice();
  // Only refit on a profile edit. Outside the patch both buffers retain
  // the original values throughout the solve.
  for(let round=0;round<54;round++) {
    for(const i of samples) {
      const dst=i*size;
      const k=starts[i]!,end=starts[i+1]!;
      // Regular subdivision vertices have six neighbours. Load the
      // same six coefficients once for all sixteen joint weights.
      if(end===k+6) {
        const a=values[k]!*size,b=values[k+1]!*size,c=values[k+2]!*size;
        const d=values[k+3]!*size,e=values[k+4]!*size,f=values[k+5]!*size;
        const A=mass[k]!,B=mass[k+1]!,C=mass[k+2]!,D=mass[k+3]!,E=mass[k+4]!,F=mass[k+5]!;
        for(let j=0;j<size;j++) {
          const sum=A*current[a+j]!+B*current[b+j]!+C*current[c+j]!+
            D*current[d+j]!+E*current[e+j]!+F*current[f+j]!;
          next[dst+j]=.167*current[dst+j]!+sum;
        }
      } else {
        for(let j=0;j<size;j++) {
          let sum=0;
          for(let t=k;t<end;t++) sum+=mass[t]!*current[values[t]!*size+j]!;
          next[dst+j]=.167*current[dst+j]!+sum;
        }
      }
    }
    const tmp=current;
    current=next;next=tmp;
  }
  for(const i of samples) {
    const start=i*size;
    for(let j=start;j<start+size;j++) field[j]=T.MathUtils.lerp(field[j]!,current[j]!,amount[i]!);
  }
}

export function fingerWeights(g:T.BufferGeometry,weld:number[],frames:Hand[]) {
  const hands=frames.map(axes);
  const p=g.getAttribute("position"),digit=g.getAttribute("phalange");
  const ids=g.getAttribute("skinIndex"),weights=g.getAttribute("skinWeight");
  const index=ids.clone(),load=weights.clone();
  const v=new T.Vector3(),q=new T.Vector3();
  return ()=>{
    const field=new Float32Array(p.count*size),spread=new Float32Array(p.count),change=new Uint8Array(p.count);
    for(let i=0;i<p.count;i++) {
      if(weld[i]!==i) continue;
      v.fromBufferAttribute(p,i);
      const {lookup,chains}=hands[v.x>0 ? 0 : 1]!;
      const offset=i*size;
      let total=0;
      for(let k=0;k<4;k++) {
        const j=lookup.get(index.getComponent(i,k));
        if(j===undefined) continue;
        const w=load.getComponent(i,k);
        field[offset+j]=field[offset+j]!+w;
        total+=w;
      }
      if(total<.99999) continue;
      const thumb=q.copy(v).distanceTo(chains[4]!.b.position);
      let amount=1-smooth(thumb,.026,.049);
      let mass=0;
      for(let k=1;k<=12;k++) mass+=field[offset+k]!;
      const fingers=mass+field[offset]!;
      const coverage=smooth(fingers,.85,.99)*smooth(mass,.001,.34)*fingers;
      const plate=smooth(digit.getX(i),2.17,2.41)*smooth(digit.getZ(i),.05,.59);
      let rest=fingers;
      for(let j=0;j<4;j++) {
        const {a,b,c,hinge,span}=chains[j]!;
        q.subVectors(v,a.position);
        const u=q.dot(a.direction),z=q.dot(c.upper),x=q.dot(c.transverse);
        if(j===3) {
          const r=Math.hypot(Math.max(0,Math.abs(x)-.012),z+.003,u-.004);
          amount=Math.max(amount,1-smooth(r,.01,.023));
        } else if(j===1) {
          const r=Math.hypot(Math.max(0,Math.abs(x)-.008),u,z+.016);
          amount=Math.max(amount,.88*(1-smooth(r,.007,.024)));
        }
        const k=offset+3*j+1;
        const portion=field[k]!+field[k+1]!+field[k+2]!;
        if(portion>0 && coverage>0 && plate<1) {
          const gain=(1-plate)*coverage*(.22+.78*smooth(-z,.002,.009));
          const m=portion*fingers/mass;
          const palm=smooth(u,-.03*span,.03*span);
          const middle=smooth(q.subVectors(v,b.position).dot(hinge),-.022*span,.022*span);
          const distal=smooth(q.subVectors(v,c.position).dot(c.direction)-.001,-.016*span,.016*span);
          field[k]=T.MathUtils.lerp(field[k]!,m*Math.max(0,palm-middle),gain);
          field[k+1]=T.MathUtils.lerp(field[k+1]!,m*Math.max(0,middle-distal),gain);
          field[k+2]=T.MathUtils.lerp(field[k+2]!,m*distal,gain);
        }
        rest-=field[k]!+field[k+1]!+field[k+2]!;
      }
      field[offset]=Math.max(0,rest);
      spread[i]=amount;
      if(amount>0 || coverage>0) change[i]=1;
    }
    soften(g,weld,field,spread);
    ids.array.set(index.array);
    weights.array.set(load.array);
    for(let i=0;i<p.count;i++) {
      const j=weld[i]!;
      if(change[j]) store(g,i,hands[p.getX(i)>0 ? 0 : 1]!.bones,field,j*size);
    }
    ids.needsUpdate=weights.needsUpdate=true;
  };
}
