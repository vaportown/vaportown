import type { BufferGeometry, Matrix4, Vector3 } from "three";

// Limit strain on the render triangles as well as the coarse cloth.
// A pleat may turn back on itself within a single simulation cell. Give
// both UV copies of a seam one position throughout the solve.
export function strainLimit(g:BufferGeometry,waist:number,hem:number) {
  const p=g.getAttribute("position"),index=g.index!.array;
  const positions=p.array as Float32Array;
  const welded=new Map<string,number>();
  const copies:number[]=[],edges:number[]=[];
  const rep=Int32Array.from({length:p.count},(_,i)=>{
    if(p.getY(i)>=waist) return -1;
    const key=[p.getX(i),p.getY(i),p.getZ(i)].map(x=>Math.round(1e5*x)).join("/");
    const other=welded.get(key);
    if(other!==undefined) {
      copies.push(3*i,other);
      return other;
    }
    welded.set(key,3*i);
    return 3*i;
  });
  const pairs=new Set<number>(),border=new Map<number,number>();
  for(let i=0;i<index.length;i++) {
    const a=rep[index[i]!]!,b=rep[index[i-i%3+(i+1)%3]!]!;
    if(a<0 || b<0 || a===b) continue;
    const key=Math.min(a,b)*positions.length+Math.max(a,b);
    if(positions[a+1]!<hem+.058 && positions[b+1]!<hem+.058) {
      if(!border.delete(key)) border.set(key,a);
    }
    if(pairs.has(key)) continue;
    pairs.add(key);
    const length=Math.hypot(positions[a]!-positions[b]!,positions[a+1]!-positions[b+1]!,positions[a+2]!-positions[b+2]!);
    edges.push(a,b,(1.072*length+.00034)**2);
  }
  // The turned edge is stiffer than a single layer. At a short
  // pleat take the preceding and following distances individually.
  // A symmetric second difference would move a straight edge when
  // the neighbouring samples lie at unequal distances.
  const next=new Map<number,number>();
  for(const [pair,a] of border) {
    const b=pair%positions.length;
    next.set(a,b===a ? Math.floor(pair/positions.length) : b);
  }
  const bends:number[]=[];
  const length=(i:number,j:number)=>Math.hypot(positions[i]!-positions[j]!,
    positions[i+1]!-positions[j+1]!,positions[i+2]!-positions[j+2]!);
  for(const [a,b] of next) {
    const c=next.get(b);
    if(c===undefined || c===a) continue;
    const ab=length(a,b),bc=length(b,c);
    if(Math.min(ab,bc)<.0003) continue;
    const t=ab/(ab+bc),u=1-t;
    const delta=(k:number)=>positions[b+k]!-u*positions[a+k]!-t*positions[c+k]!;
    const rest=Math.hypot(delta(0),delta(1),delta(2));
    bends.push(a,b,c,t,(rest+.00032)**2,1/(1+u*u+t*t));
  }
  const rim=Float32Array.from(bends);
  function resist(k:number) {
    for(let j=0;j<rim.length;j+=6) {
      const a=rim[j]!,b=rim[j+1]!,c=rim[j+2]!,t=rim[j+3]!,u=1-t;
      const x=positions[b]!-u*positions[a]!-t*positions[c]!;
      const y=positions[b+1]!-u*positions[a+1]!-t*positions[c+1]!;
      const z=positions[b+2]!-u*positions[a+2]!-t*positions[c+2]!;
      const d=x*x+y*y+z*z;
      if(d<=rim[j+4]!) continue;
      const f=k*rim[j+5]!*(1-Math.sqrt(rim[j+4]!/d));
      for(let i=0;i<3;i++) {
        const move=(i===0 ? x : i===1 ? y : z)*f;
        positions[a+i]=positions[a+i]!+u*move;
        positions[b+i]=positions[b+i]!-move;
        positions[c+i]=positions[c+i]!+t*move;
      }
    }
  }
  // Compact integer indices make offsets directly usable in the
  // hot loop. Keep the squared limit in a separate float lane.
  const count=edges.length/3;
  const left=new Uint32Array(count),right=left.slice(),limit=new Float32Array(count);
  for(let i=0;i<count;i++) {
    left[i]=edges[3*i]!;
    right[i]=edges[3*i+1]!;
    limit[i]=edges[3*i+2]!;
  }
  const planes=new Float32Array(p.count*5);
  let end=0;
  function hold(id:number,point:Vector3,corrected:Vector3) {
    if(rep[id]!==id*3) return;
    const x=corrected.x-point.x,y=corrected.y-point.y,z=corrected.z-point.z;
    const d=Math.sqrt(x*x+y*y+z*z);
    if(d<.00015) return;
    planes[end++]=3*id;
    planes[end++]=x/d;
    planes[end++]=y/d;
    planes[end++]=z/d;
    planes[end++]=(corrected.x*x+corrected.y*y+corrected.z*z)/d;
  }
  function solve(space:Matrix4,crowd=false,flexion=0) {
    for(let pass=0;pass<(crowd ? 4 : 14);pass++) {
      let extreme=0;
      const inc=pass%2===0 ? 1 : -1;
      for(let i=inc>0 ? 0 : count-1;i>=0 && i<count;i+=inc) {
        const a=left[i]!,b=right[i]!,d=limit[i]!;
        let x=positions[a]!-positions[b]!,y=positions[a+1]!-positions[b+1]!,z=positions[a+2]!-positions[b+2]!;
        const d2=x*x+y*y+z*z;
        if(d2<=d) continue;
        const step=.631*(1-Math.sqrt(d/d2));
        if(d2>d*1.4) extreme++;
        x*=step;y*=step;z*=step;
        positions[a]=positions[a]!-x;
        positions[a+1]=positions[a+1]!-y;
        positions[a+2]=positions[a+2]!-z;
        positions[b]=positions[b]!+x;
        positions[b+1]=positions[b+1]!+y;
        positions[b+2]=positions[b+2]!+z;
      }
      if(flexion) resist(.29+.63*flexion/(flexion+1.55));
      // Alternate edge limits and unilateral contact constraints. A
      // stretch pass alone can pull a tight skirt back through the knee.
      for(let j=0;j<end;j+=5) {
        const i=planes[j]!,x=planes[j+1]!,y=planes[j+2]!,z=planes[j+3]!;
        const gap=planes[j+4]!-(x*positions[i]!+y*positions[i+1]!+z*positions[i+2]!);
        if(gap<=0) continue;
        positions[i]=positions[i]!+x*gap;
        positions[i+1]=positions[i+1]!+y*gap;
        positions[i+2]=positions[i+2]!+z*gap;
      }
      if(!extreme) break;
    }
    end=0;
    const m=space.elements,x=m[1],y=m[5],z=m[9];
    for(let i=0;i<positions.length;i+=3) {
      const h=positions[i]!*x+positions[i+1]!*y+positions[i+2]!*z+m[13];
      if(h>=.004) continue;
      positions[i]=positions[i]!+(.004-h)*x;
      positions[i+1]=positions[i+1]!+(.004-h)*y;
      positions[i+2]=positions[i+2]!+(.004-h)*z;
    }
    for(let j=0;j<copies.length;j+=2) {
      const i=copies[j]!,k=copies[j+1]!;
      positions[i]=positions[k]!;
      positions[i+1]=positions[k+1]!;
      positions[i+2]=positions[k+2]!;
    }
  }
  return {solve,hold};
}
