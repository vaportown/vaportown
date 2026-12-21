import * as T from "three";

const center=new T.Vector3(0,1.665,.057);
const size=257,middle=(size-1)/2,step=82;
const smooth=T.MathUtils.smoothstep;

// Project the scalp stereographically from below. A strand can then
// follow the actual skull over the crown and behind the ear without
// running into a seam at the part or paying for a ray cast per segment.
function scalp(g:T.BufferGeometry,cut:boolean) {
  const pos=g.getAttribute("position"),mask=g.getAttribute("tail"),ix=g.index!;
  const radius=new Float32Array(size*size);
  const bind=g.getAttribute("headRest")??pos;
  const cover=radius.slice();
  const projected=Array.from({length:pos.count},(_,i)=>{
    const q=new T.Vector3().fromBufferAttribute(pos,i).sub(center);
    const r=q.length();
    if(q.y<-.087 || r<.041 || r>.174 || r+q.y<.008 || mask?.getX(i)) return;
    const x=middle+step*q.x/(r+q.y),z=middle+step*q.z/(r+q.y);
    const p=new T.Vector3().fromBufferAttribute(bind,i);
    const ax=Math.abs(p.x),d=p.z-.06;
    const front=1.741-.017*smooth(ax,.014,.054)-.067*smooth(ax,.048,.079)+
      .003*Math.sin(92*p.x)+.0014*Math.sin(251*p.x);
    const line=T.MathUtils.lerp(1.604+.059*smooth(d,-.087,-.026),front,smooth(d,.03,.06));
    const ear=smooth(ax,.08,.088)*(1-smooth(p.y,1.683,1.709))*smooth(d,-.069,-.041)*(1-smooth(d,.039,.055));
    return {x,z,r,m:cut ? p.y-line-.038*ear : .01};
  });
  for(let k=0;k<ix.count;k+=3) {
    const a=projected[ix.getX(k)!],b=projected[ix.getX(k+1)!],c=projected[ix.getX(k+2)!];
    if(!a || !b || !c) continue;
    const bx=b.x-a.x,bz=b.z-a.z,cx=c.x-a.x,cz=c.z-a.z;
    const det=bx*cz-cx*bz;
    if(Math.abs(det)<.0001) continue;
    const xmin=Math.max(0,Math.ceil(Math.min(a.x,b.x,c.x)));
    const xmax=Math.min(size-1,Math.floor(Math.max(a.x,b.x,c.x)));
    const zmin=Math.max(0,Math.ceil(Math.min(a.z,b.z,c.z)));
    const zmax=Math.min(size-1,Math.floor(Math.max(a.z,b.z,c.z)));
    for(let j=zmin;j<=zmax;j++) for(let i=xmin;i<=xmax;i++) {
      const u=((i-a.x)*cz-(j-a.z)*cx)/det,v=((j-a.z)*bx-(i-a.x)*bz)/det,w=1-u-v;
      if(Math.min(u,v,w)<-1e-6) continue;
      const id=j*size+i,h=w*a.r+u*b.r+v*c.r;
      if(h<=radius[id]!) continue;
      radius[id]=h;
      cover[id]=w*a.m+u*b.m+v*c.m;
    }
  }
  function sample(n:T.Vector3,offset:number) {
    const sx=middle+step*n.x/(1+n.y),sz=middle+step*n.z/(1+n.y);
    const x=Math.floor(sx),z=Math.floor(sz);
    if(x<0 || z<0 || x>=size-1 || z>=size-1) return 0;
    const id=x+size*z,x1=sx-x,z1=sz-z;
    if(!radius[id] || !radius[id+1] || !radius[id+size] || !radius[id+size+1]) return 0;
    const at=(a:Float32Array)=>(1-z1)*((1-x1)*a[id]!+x1*a[id+1]!)+z1*((1-x1)*a[id+size]!+x1*a[id+size+1]!);
    const r=at(radius),distance=at(cover);
    if(cut && distance<offset) return 0;
    sample.cover=smooth(distance,.012,.029);
    return r;
  }
  sample.cover=0;
  return sample;
}

// The short cuts, plait, and tied styles use the same attachment
// method. A shorter taper at each temple gives way to longer guides
// on the crown. The tips of a few strands escape the main silhouette.
export function rootFibres(skin:T.BufferGeometry,cap:T.BufferGeometry,depth:number,style:number) {
  const short=depth>0,buzz=short && style===1;
  const head=scalp(skin,true),surface=short ? head : scalp(cap,false);
  let state=77249;
  const rand=()=>(state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296;
  const positions:number[]=[],hues:number[]=[],triangles:number[]=[];
  const dir=new T.Vector3(),axis=new T.Vector3(),along=new T.Vector3(),side=new T.Vector3();
  const n=new T.Vector3(),v=new T.Vector3(),p=new T.Vector3();
  const segments=short ? (buzz ? 3 : 6) : 12;
  const count=buzz ? 24800 : short ? 16500 : 12100;
  for(let g=0;g<count;g++) {
    const y=rand()*1.6-.6,theta=rand()*Math.PI*2,r=Math.sqrt(1-y*y);
    dir.set(r*Math.sin(theta),y,r*Math.cos(theta));
    const start=short ? .009*rand()-.006 : 0;
    const base=surface(dir,start);
    if(!base) continue;
    const tapered=short ? .15+.85*surface.cover : 1;
    const top=smooth(y,.04,.94);
    const front=smooth(dir.z,-.05,.85);
    const sideburn=1-(1-top)*(1-front);
    if(short) {
      const part=style===2 ? -.64 : .52;
      const rise=front*(.48+.61*top);
      along.set(.21*Math.sin(theta*3)+part*top,-.69+rise+top*.91,-.37-.56*front+.44*top);
      if(buzz) along.set(-.27*dir.x,-.78+1.01*front,-.44+.12*front);
    } else {
      along.set(-.05*dir.x,.18-.23*dir.y,-1.);
    }
    along.projectOnPlane(dir);
    if(along.lengthSq()<.001) along.set(1,0,0).projectOnPlane(dir);
    along.normalize();
    side.crossVectors(dir,along).normalize();
    along.addScaledVector(side,(rand()-.5)*(short ? .63 : .162)).normalize();
    axis.crossVectors(dir,along).normalize();
    const tone=.31+1.9*rand()**2;
    const span=tapered*(short ? (buzz ? .004 : style===2 ? .037 : .022) : .078)*
      (.42+.68*sideburn)*(.57+.79*rand());
    const loft=(short ? buzz ? .00096 : .00198 : .00167)*(1+1.5*rand()**23)*(.47+.53*sideburn)*tapered;
    const width=(short ? .000148 : .000176)*(.45+rand());
    const phase=Math.PI*2*rand(),curl=(short ? .0027*tapered : .005)*rand();
    const first=positions.length/3;
    let prior=0;
    for(let k=0;k<=segments;k++) {
      const t=k/segments,angle=span*t/base,f=Math.sin(Math.PI*t);
      n.copy(dir).multiplyScalar(Math.cos(angle)).addScaledVector(along,Math.sin(angle))
        .addScaledVector(axis,curl/base*f*Math.sin(phase+t*4.3)).normalize();
      const h=surface(n,Math.min(start,-.004));
      if(!h || (k && Math.abs(h-prior)>.009)) break;
      prior=h;
      p.copy(center).addScaledVector(n,h);
      if(short) {
        const length=depth*(.4+.6*smooth(p.y,1.67,1.754));
        const line=smooth(t,.0,.28);
        p.addScaledVector(n,length*(.82+.18*line)*surface.cover);
      }
      p.addScaledVector(n,loft*f-.00024);
      const taper=width*(.65+.35*smooth(t,0,.23))*(1-.95*t*t);
      v.copy(axis).addScaledVector(n,.5*Math.sin(phase)).normalize().multiplyScalar(taper);
      for(const sign of [-1,1]) {
        positions.push(p.x+sign*v.x,p.y+sign*v.y,p.z+sign*v.z);
        const shade=tone*(.46+.54*smooth(t,0,.4));
        hues.push(shade,shade,shade);
      }
      const j=first+2*k;
      if(k) triangles.push(j-2,j-1,j,j,j-1,j+1);
    }
  }
  // Sample the leading edge of the ponytail cap against the skin in
  // radial sections. Plant the first millimetres outside its contour
  // and blend the roots up into the combed strands above it.
  if(!short) {
    for(let j=0;j<265;j++) {
      const az=(j/264-.5)*2.77;
      const x=Math.sin(az),z=Math.cos(az);
      let boundary=0;
      for(let k=0;k<145;k++) {
        const u=.33+.0092*k;
        n.set(x*Math.sin(u),Math.cos(u),z*Math.sin(u));
        const a=head(n,-1),b=surface(n,0);
        if(a && b && b>a-.0005) boundary=u;
        else if(boundary && u>boundary+.041) break;
      }
      if(!boundary) continue;
      for(let h=0;h<9;h++) {
        const angle=az+(rand()-.5)*.016;
        const start=boundary-.024+.079*rand()**4-.045*rand();
        const length=.129+.335*rand();
        const turn=1.31*az+.135*Math.sin(az*7.5)-.155+.66*(rand()-.5);
        const lift=.00091+.0018*rand()**2;
        const width=.000093+.00015*rand();
        const tone=.27+rand()**2*1.62;
        const first=positions.length/3;
        let prior=0;
        for(let k=0;k<=9;k++) {
          const t=k/9,u=start-t*length,theta=angle+turn*t*length;
          const f=Math.sin(Math.PI*t);
          n.set(Math.sin(u)*Math.sin(theta),Math.cos(u),Math.sin(u)*Math.cos(theta));
          const a=head(n,-1),b=surface(n,0);
          if(!a || (k && Math.abs(a-prior)>.011)) break;
          prior=a;
          const r=a+Math.max(0,Math.min(.019,b-a))*smooth(t,0,.32)+lift*f-.00044*(1-t);
          p.copy(center).addScaledVector(n,r);
          v.set(Math.cos(theta),0,-Math.sin(theta)).multiplyScalar(width*(.46+.54*f)*(1-t*t*.91));
          for(const sign of [-1,1]) {
            positions.push(p.x+sign*v.x,p.y,p.z+sign*v.z);
            hues.push(tone,tone,tone);
          }
          const id=first+2*k;
          if(k) triangles.push(id-2,id-1,id,id,id-1,id+1);
        }
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setIndex(triangles);
  g.setAttribute("position",new T.Float32BufferAttribute(positions,3));
  g.setAttribute("color",new T.Float32BufferAttribute(hues,3));
  g.computeVertexNormals();
  return g;
}
