
import type { BufferGeometry } from "three";

// Cover the fitted front with parallel samples. A front view records
// the nearest surface. A back view finds the return under a free edge.
export function cover(g:BufferGeometry,left:number,low:number,width:number,height:number,step:number,piece?:number,back=false) {
  const depth=new Float32Array(width*height);
  const p=g.getAttribute("position"),chart=g.getAttribute("panelCut"),ix=g.index!.array;
  if(back) depth.fill(Infinity);
  for(let k=0;k<ix.length;k+=3) {
    const a=ix[k]!,b=ix[k+1]!,c=ix[k+2]!;
    if(piece!==undefined && Math.round(chart.getW(a))!==piece) continue;
    const x=(p.getX(a)-left)/step,y=(p.getY(a)-low)/step,z=p.getZ(a);
    if(z<.016 || x< -48 || x>width+48 || y< -42 || y>height+42) continue;
    const ux=(p.getX(b)-p.getX(a))/step,uy=(p.getY(b)-p.getY(a))/step;
    const vx=(p.getX(c)-p.getX(a))/step,vy=(p.getY(c)-p.getY(a))/step;
    const det=ux*vy-uy*vx;
    if(Math.abs(det)<1.e-7) continue;
    const x0=Math.max(0,Math.ceil(x+Math.min(0,ux,vx)));
    const y0=Math.max(0,Math.ceil(y+Math.min(0,uy,vy)));
    const x1=Math.min(width-1,x+Math.max(0,ux,vx));
    const y1=Math.min(height-1,y+Math.max(0,uy,vy));
    const uz=p.getZ(b)-z,vz=p.getZ(c)-z;
    for(let j=y0;j<=y1;j++) for(let i=x0;i<=x1;i++) {
      const u=((i-x)*vy-(j-y)*vx)/det,v=(ux*(j-y)-uy*(i-x))/det;
      if(u<-.0001 || v<-.0001 || u+v>1.0001) continue;
      const index=i+j*width;
      const d=z+uz*u+vz*v;
      depth[index]=back ? Math.min(depth[index]!,d) : Math.max(depth[index]!,d);
    }
  }
  return depth;
}
