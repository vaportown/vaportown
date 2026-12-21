import {Vector3, type BufferGeometry} from "three";

// The turned waist is two layers of ribbing. A compressive fold over
// a trouser seam can otherwise turn the entire width of a short stitch
// inside out. Use signed area in each rest tangent plane so corrections
// redistribute width and length without flattening the drape.
export function ribBalance(g:BufferGeometry,weld:number[]) {
  const rest=g.getAttribute("cutPosition"),ix=g.index!.array;
  const p=g.getAttribute("position").array as Float32Array;
  let y0=Infinity;
  for(let i=0;i<rest.count;i++) y0=Math.min(y0,rest.getY(i));
  const copies:number[]=[],data:number[]=[];
  const o=new Vector3(),u=new Vector3(),v=new Vector3(),n=new Vector3();
  for(let i=0;i<rest.count;i++) if(weld[i]!==i && rest.getY(i)<y0+.12) copies.push(3*i,3*weld[i]!);
  for(let k=0;k<ix.length;k+=3) {
    const a=weld[ix[k]!]!,b=weld[ix[k+1]!]!,c=weld[ix[k+2]!]!;
    if(Math.max(rest.getY(a),rest.getY(b),rest.getY(c))>=y0+.12) continue;
    o.fromBufferAttribute(rest,a);
    u.fromBufferAttribute(rest,b).sub(o);
    v.fromBufferAttribute(rest,c).sub(o);
    const area=n.crossVectors(u,v).length();
    if(area<1e-10) continue;
    n.multiplyScalar(1/area);
    data.push(3*a,3*b,3*c,n.x,n.y,n.z,.32*area);
  }
  const faces=Float32Array.from(data);
  const ga=new Vector3(),gb=new Vector3(),gc=new Vector3();
  return ()=>{
    for(let pass=0;pass<5;pass++) {
      let error=0;
      for(let k=0;k<faces.length;k+=7) {
        const a=faces[k]!,b=faces[k+1]!,c=faces[k+2]!;
        const x=p[b]!-p[a]!,y=p[b+1]!-p[a+1]!,z=p[b+2]!-p[a+2]!;
        const X=p[c]!-p[a]!,Y=p[c+1]!-p[a+1]!,Z=p[c+2]!-p[a+2]!;
        const nx=faces[k+3]!,ny=faces[k+4]!,nz=faces[k+5]!,goal=faces[k+6]!;
        const loss=goal-((y*Z-z*Y)*nx+(z*X-x*Z)*ny+(x*Y-y*X)*nz);
        if(loss<goal*.001) continue;
        n.set(nx,ny,nz);
        gb.set(X,Y,Z).cross(n);
        gc.crossVectors(n,u.set(x,y,z));
        ga.addVectors(gb,gc).negate();
        const w=ga.lengthSq()+gb.lengthSq()+gc.lengthSq()+1e-12;
        const scale=Math.min(.92*loss/w,.002/Math.sqrt(w));
        o.fromArray(p,a).addScaledVector(ga,scale).toArray(p,a);
        o.fromArray(p,b).addScaledVector(gb,scale).toArray(p,b);
        o.fromArray(p,c).addScaledVector(gc,scale).toArray(p,c);
        error=Math.max(error,loss/goal);
      }
      if(error<.08) break;
    }
    for(let k=0;k<copies.length;k+=2) {
      const i=copies[k]!,j=copies[k+1]!;
      p[i]=p[j]!;
      p[i+1]=p[j+1]!;
      p[i+2]=p[j+2]!;
    }
  };
}
