import { MathUtils, type BufferGeometry } from "three";

// Sample the fitted head in frontal and lateral views, in millimetres.
// A triangle covers the space between vertices too, including the sloping
// sides of the nasal bridge. Use the outermost surface along each ray.
function relief(g:BufferGeometry,side:number) {
  const p=g.getAttribute("position"),t=g.index!;
  const stride=201,height=101;
  const out=new Float32Array(stride*height);
  const x=(i:number)=>side ? p.getZ(i)*1000+15 : p.getX(i)*1000+100;
  const y=(i:number)=>p.getY(i)*1000-1600;
  const z=(i:number)=>side ? p.getX(i)*1000*side : p.getZ(i)*1000;
  for(let f=0;f<t.count;f+=3) {
    const i=t.getX(f),j=t.getX(f+1),k=t.getX(f+2);
    const a=y(i),b=y(j),c=y(k);
    const y0=Math.max(0,Math.ceil(Math.min(a,b,c))),y1=Math.min(height-1,Math.floor(Math.max(a,b,c)));
    if(y0>y1) continue;
    const r=z(i),s=z(j),h=z(k);
    if(Math.max(r,s,h)<(side ? 39 : 98)) continue;
    const u=x(i),v=x(j),w=x(k);
    const x0=Math.max(0,Math.ceil(Math.min(u,v,w))),x1=Math.min(stride-1,Math.floor(Math.max(u,v,w)));
    const det=(v-u)*(c-a)-(w-u)*(b-a);
    if(Math.abs(det)<1e-5) continue;
    for(let l=y0;l<=y1;l++) for(let m=x0;m<=x1;m++) {
      const U=((m-u)*(c-a)-(l-a)*(w-u))/det,V=((l-a)*(v-u)-(m-u)*(b-a))/det;
      if(U<-.00001 || V<-.00001 || U+V>1.00001) continue;
      const index=l*stride+m;
      out[index]=Math.max(out[index]!,r+(s-r)*U+(h-r)*V);
    }
  }
  return (x:number,y:number)=>{
    x=MathUtils.clamp(x+(side ? 15 : 100),0,stride-1.001);
    y=MathUtils.clamp(y-1600,0,height-1.001);
    const col=Math.floor(x),row=Math.floor(y),j=row*stride+col,k=j+stride;
    return MathUtils.lerp(MathUtils.lerp(out[j]!,out[j+1]!,x-col),
      MathUtils.lerp(out[k]!,out[k+1]!,x-col),y-row);
  };
}

export function eyewearFit(g:BufferGeometry,style:number) {
  const wire=style===2 || style===5,round=style===1 || style===5,pilot=style===2;
  const tube=wire ? 1.04 : 2.33;
  const front=relief(g,0);
  const p=g.getAttribute("position");
  // Locate the eyes from the centres of the open rims, independent
  // of blink state. Select the frame width to suit the bridge.
  let bridge=0;
  for(let i=0;i<p.count;i++) if(Math.abs(p.getX(i))<.02 && Math.abs(p.getY(i)-1.642)<.004) {
    const above=p.getZ(i)*1000-155;
    bridge=Math.max(bridge,Math.abs(p.getX(i)*1000)+Math.min(above,0)*.65);
  }
  const half=MathUtils.clamp(bridge*.33+5.85,8.7,12.4),radius=round?26.4:28;
  const mid=radius+half;
  const height=round?24.6:pilot?24:20.1;
  const y0=1650-(pilot ? 2.3 : .4);
  const tilt=pilot?.012:.043;
  const arc=(x:number,y:number)=>-(style===3?.0036:.0026)*x*x-.00176*y*y-tilt*y;
  const power=(x:number)=>Math.sign(x)*Math.abs(x)**(round ? 1 : pilot ? .815 : .538);
  function rim(t:number,side:number) {
    const x=power(Math.cos(t)),y=power(Math.sin(t));
    return {x:side*(mid+radius*x),y:y*(height-(pilot ? 4.2 : 1.17)*x)+(pilot ? 3.5 : 1.4)*x};
  }
  let depth=0;
  for(const side of [-1,1]) for(let k=0;k<128;k++) {
    const {x,y}=rim(k*Math.PI/64,side);
    // Test the inside as well as the thick perimeter. The lens has a
    // shallow wrap and an independent pantoscopic tilt.
    // On a projected bridge the steepest point can be under the
    // side of a thick rim, several millimetres from its centreline.
    for(let k=0;k<12;k++) {
      const a=k*Math.PI/6,dx=tube*Math.cos(a),dy=tube*Math.sin(a);
      const surface=Math.max(front(x+dx,y0+y+dy),front(x+.72*dx,y0+y+.72*dy)+.694*tube);
      depth=Math.max(depth,surface+.9-arc(x,y));
    }
    for(let i=0;i<=9;i++) {
      const u=side*mid+(x-side*mid)*i/9,v=y*i/9;
      depth=Math.max(depth,front(u,v+y0)-arc(u,v)+(i===9 ? tube+1.38 : 2.85));
    }
  }
  depth=Math.max(depth,front(0,y0+7)+tube+.7,162.5);
  function arm(side:number) {
    const width=relief(g,side);
    // Trace the temple outwards from the hinge. The tip bends in
    // behind the ear instead of extending through its outer rim.
    const shaft=(z:number,y:number)=>{
      let x=0;
      for(let i=-3;i<=3;i++) for(let j=-3;j<=3;j++) x=Math.max(x,width(z+i,y0+y+j));
      return x;
    };
    const atEar=MathUtils.clamp(shaft(41,17)+tube,79,92);
    const atBrow=Math.max(mid+radius+7,shaft(106,9)+tube+1.6);
    return {atEar,atBrow,side,shaft};
  }
  function pad(side:number) {
    const x=side*(half+1.1),y=-5.6;
    let z=0;
    for(let i=-10;i<=10;i++) for(let j=-14;j<=14;j++) {
      const u=i/10,v=j/14,q=1-u*u-v*v;
      if(q<0) continue;
      z=Math.max(z,front(x+u*2.12,y0+y+v*5.2)+1.62*Math.sqrt(q));
    }
    return {x,y,z};
  }
  return {wire,pilot,round,arc,depth,y0,mid,radius,tube,half,rim,arms:[arm(-1),arm(1)],pad,front};
}
