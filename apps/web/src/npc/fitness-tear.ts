import { MathUtils, type BufferAttribute, type BufferGeometry } from "three";

// The refined lid margin can be more than a millimetre inside the
// original capture marks. Project the moving lid triangles into the same
// columns as the cornea. Keep the nearest skin in front of each sample,
// including a fold that hides another fold. Measurements are bind metres.
export function lidDepth(segments:number,rows:number,cornea:BufferAttribute) {
  const count=segments+1,columns=count*2,steps=rows*8;
  const y0=new Float32Array(columns),dy=new Float32Array(columns),x=new Float32Array(columns);
  const depth=new Float32Array(columns*(steps+1));
  let face:BufferGeometry|undefined,valid=false;
  let triangles:number[]=[];
  function bind(g:BufferGeometry|undefined) {
    if(face===g) return false;
    face=g;
    triangles=[];
    if(g?.index) {
      const p=g.getAttribute("headRest"),indices=g.index.array;
      for(let i=0;i<indices.length;i+=3) {
        const a=indices[i]!;
        if(p.getZ(a)>.101 && Math.abs(p.getY(a)-1.65)<.032 && Math.abs(p.getX(a))<.064)
          triangles.push(a,indices[i+1]!,indices[i+2]!);
      }
    }
    return true;
  }
  function scan() {
    valid=!!face;
    for(let k=0;k<columns;k++) {
      const base=k*(rows+1);
      x[k]=Math.abs(cornea.getX(base));
      y0[k]=cornea.getY(base);
      dy[k]=(cornea.getY(base+rows)-y0[k]!)/steps;
    }
    if(!face) return;
    depth.fill(0);
    const p=face.getAttribute("position");
    for(let i=0;i<triangles.length;i+=3) {
      // Order each slice along the medial to lateral axis.
      let a=triangles[i]!,b=triangles[i+1]!,c=triangles[i+2]!;
      const offset=p.getX(a)<0 ? count : 0;
      const sign=offset ? -1 : 1;
      if(sign*p.getX(a)>sign*p.getX(b)) [a,b]=[b,a];
      if(sign*p.getX(b)>sign*p.getX(c)) [b,c]=[c,b];
      if(sign*p.getX(a)>sign*p.getX(b)) [a,b]=[b,a];
      const xa=sign*p.getX(a),xb=sign*p.getX(b),xc=sign*p.getX(c);
      if(xc<=x[offset]! || xa>x[offset+segments]! || xc-xa<1e-9) continue;
      let lo=offset,hi=offset+count;
      while(lo<hi) {
        const mid=(lo+hi)>>>1;
        if(x[mid]!<xa) lo=mid+1;
        else hi=mid;
      }
      for(let u=lo;u<offset+count && x[u]!<xc;u++) {
        const h=x[u]!,d=h<xb ? a : c;
        const t=(h-xa)/(xc-xa),f=(h-xb)/((h<xb ? xa : xc)-xb);
        let ya=MathUtils.lerp(p.getY(a),p.getY(c),t),yb=MathUtils.lerp(p.getY(b),p.getY(d),f);
        let za=MathUtils.lerp(p.getZ(a),p.getZ(c),t),zb=MathUtils.lerp(p.getZ(b),p.getZ(d),f);
        if(ya>yb) {[ya,yb]=[yb,ya]; [za,zb]=[zb,za];}
        const start=y0[u]!,step=dy[u]!;
        const j0=Math.max(0,Math.ceil((ya-start)/step)),j1=Math.min(steps,Math.floor((yb-start)/step));
        if(j0>j1) continue;
        const slope=(zb-za)/Math.max(1e-9,yb-ya),base=u*(steps+1);
        let z=za+(start+j0*step-ya)*slope;
        for(let j=j0;j<=j1;j++,z+=step*slope)
          depth[base+j]=Math.max(depth[base+j]!,z);
      }
    }
  }
  function sclera(u:number,y:number) {
    const t=MathUtils.clamp((y-y0[u]!)/(dy[u]!*8),0,rows-.00001),j=Math.floor(t);
    const i=u*(rows+1)+j;
    return MathUtils.lerp(cornea.getZ(i),cornea.getZ(i+1),t-j);
  }
  function outer(u:number,y:number) {
    const t=MathUtils.clamp((y-y0[u]!)/dy[u]!,0,steps-.00001),j=Math.floor(t);
    const i=u*(steps+1)+j;
    const a=depth[i]!,b=depth[i+1]!;
    return a*b ? MathUtils.lerp(a,b,t-j) : Math.max(a,b);
  }
  // A partially closed upper lid can cross the centre of the opening.
  // Trace both contacts outward from a sample that is actually visible.
  function aperture(u:number) {
    const base=u*(steps+1),mid=steps/2;
    for(let j=0;j<steps*.42;j++) {
      const a=mid-j,b=mid+j;
      if(depth[base+a]!<sclera(u,y0[u]!+a*dy[u]!)) return a;
      if(depth[base+b]!<sclera(u,y0[u]!+b*dy[u]!)) return b;
    }
    return mid;
  }
  function contact(u:number,sign:number,mid:number) {
    const base=u*(steps+1);
    let gap=0;
    for(let j=mid;j>=0 && j<=steps;j+=sign) {
      const y=y0[u]!+j*dy[u]!,d=depth[base+j]!-sclera(u,y);
      if(d>=0) {
        const t=j===mid ? 0 : gap<-.04 ? .5 : d/Math.max(1.e-8,d-gap);
        return y-sign*t*dy[u]!;
      }
      gap=d;
    }
    return y0[u]!+(sign>0 ? steps : 0)*dy[u]!;
  }
  return {bind,scan,contact,aperture,sclera,outer,get ready(){return valid && !!face;}};
}
