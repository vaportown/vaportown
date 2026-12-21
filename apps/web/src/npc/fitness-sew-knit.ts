
import { MathUtils, type BufferGeometry } from "three";
import { limitPress } from "./fitness-sew-press";
const {smoothstep:smooth,lerp}=MathUtils;

// A jersey panel spans the concavity between chest and abdominal wall.
// In a front projection the lateral support can look almost vertical.
// Solve in cylindrical sections so the wrap around each side remains
// one continuous piece, with the fitted garment as its obstacle.
export function bridgeKnit(g:BufferGeometry,weld:number[],front:(i:number)=>boolean,ease:number) {
  const p=g.getAttribute("position"),faces=g.index!.array;
  const columns=73,rows=53,step=.008,angle=.038,origin=.023;
  const support=new Float32Array(columns*rows);
  const u=new Float64Array(p.count),v=u.slice(),radius=u.slice();
  const center=(columns-1)*.5;
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)-origin;
    if(y<.986 || y>1.481 || z<.009 || !front(i)) continue;
    u[i]=center+Math.atan2(x,z)/angle;
    v[i]=(y-1.016)/step;
    radius[i]=Math.sqrt(x*x+z*z);
  }
  for(let j=0;j<faces.length;j+=3) {
    const a=faces[j]!,b=faces[j+1]!,c=faces[j+2]!;
    if(!radius[a] || !radius[b] || !radius[c]) continue;
    const x=u[a]!,y=v[a]!,r=radius[a]!;
    const dx=u[b]!-x,dy=v[b]!-y,ex=u[c]!-x,ey=v[c]!-y;
    const det=dx*ey-dy*ex;
    if(Math.abs(det)<1e-9) continue;
    const left=Math.max(0,Math.ceil(x+Math.min(0,dx,ex))),right=Math.min(columns-1,x+Math.max(0,dx,ex));
    const low=Math.max(0,Math.ceil(y+Math.min(0,dy,ey))),high=Math.min(rows-1,y+Math.max(0,dy,ey));
    for(let h=low;h<=high;h++) for(let k=left;k<=right;k++) {
      const f=((k-x)*ey-(h-y)*ex)/det,t=((h-y)*dx-(k-x)*dy)/det;
      if(f<0 || t<0 || f+t>1) continue;
      const i=h*columns+k;
      support[i]=Math.max(support[i]!,r+(radius[b]!-r)*f+(radius[c]!-r)*t);
    }
  }
  // Project alternating sweeps of a tensioned membrane. The upper
  // station carries a larger fraction of the hanging panel's load.
  const work=support.slice(),fall=[.000076,.000096,.000064,.000049][ease]!;
  for(let pass=0;pass<40;pass++) {
    const dir=pass%2 ? 1 : -1;
    for(let h=dir>0 ? 1 : rows-2;h>0 && h<rows-1;h+=dir)
      for(let k=dir>0 ? 1 : columns-2;k>0 && k<columns-1;k+=dir) {
        const i=columns*h+k;
        if(!support[i]) continue;
        const above=work[i+columns]!,below=work[i-columns]!,left=work[i-1]!,right=work[i+1]!;
        if(!above || !below || !left || !right) continue;
        const target=.404*above+.326*below+.135*(left+right)-fall;
        work[i]=Math.max(support[i]!,work[i]!+1.59*(target-work[i]!));
      }
  }
  // Filter grid-scale ripples before projecting back to the cut.
  // The final displacement can only add room above the obstacle.
  for(let j=0;j<2;j++) {
    const prev=work.slice();
    for(let i=columns+1;i<work.length-columns-1;i++) if(prev[i] && prev[i-1] && prev[i+1] && prev[i-columns] && prev[i+columns])
      work[i]=.28*prev[i]!+.18*(prev[i-1]!+prev[i+1]!+prev[i-columns]!+prev[i+columns]!);
  }
  const pressure=new Float64Array(p.count),room=pressure.slice();
  for(let i=0;i<p.count;i++) {
    if(weld[i]!==i || !radius[i]) continue;
    const x=u[i]!,y=v[i]!,k=Math.floor(x),h=Math.floor(y);
    if(k<0 || k>=columns-1 || h<0 || h>=rows-1) continue;
    const j=h*columns+k;
    const at=(j:number)=>lerp(work[j]!,work[j+1]!,x-k);
    const target=lerp(at(j),at(j+columns),y-h);
    const coverage=smooth(y,0,13)*(1-smooth(y,33,45))*(1-smooth(Math.abs(x-center),25,34));
    room[i]=.026*coverage;
    const d=target-radius[i]!-.00011;
    pressure[i]=Math.min(room[i]!,Math.max(0,d)*smooth(d,0,.0011)*coverage);
  }
  limitPress(g,weld,room,.39,pressure);

  // Projection can bunch neighboring samples where the panel turns
  // underneath a curved support. Let the knit slide there. Relax angle,
  // height and radius together so each course keeps its orientation
  // as well as its clearance. Anchor the placket and the arm seams.
  const area:number[]=[],edges:number[]=[],neighbours=new Uint8Array(p.count);
  // Reuse the two projection buffers as per-vertex limits and weights.
  const floor=room,weight=pressure,rings=radius.slice();
  for(let i=0;i<p.count;i++) {
    if(!radius[i] || weld[i]!==i) continue;
    const a=Math.abs((u[i]!-center)*angle),y=p.getY(i);
    rings[i]=radius[i]!+pressure[i]!;
    floor[i]=Math.max(radius[i]!-.0008,rings[i]!-.0014);
    weight[i]=smooth(a,.112,.32)*(1-smooth(a,.89,1.21))*smooth(y,1.074,1.146)*(1-smooth(y,1.257,1.341));
    if(weight[i]) area.push(i);
  }
  for(let k=0;k<faces.length;k++) {
    const i=weld[faces[k]!]!,j=weld[faces[k%3===2 ? k-2 : k+1]!]!;
    if(weight[i] && radius[j]) {
      edges.push(i,j);
      neighbours[i]=neighbours[i]!+1;
    }
  }
  const delta=radius;
  for(const i of area) weight[i]=.48*weight[i]!/Math.max(1,neighbours[i]!);
  for(let pass=0;pass<2;pass++) for(const field of [u,v,rings]) {
    for(const i of area) delta[i]=0;
    for(let k=0;k<edges.length;k+=2) {
      const i=edges[k]!,j=edges[k+1]!;
      delta[i]=delta[i]!+field[j]!-field[i]!;
    }
    for(const i of area) field[i]=field[i]!+weight[i]!*delta[i]!;
  }
  for(const i of area) {
    // Roll the last fraction of a millimetre into the contact set.
    const d=floor[i]!-rings[i]!;
    if(d>-.0008) rings[i]=rings[i]!+(d>=.0008 ? d : (d+.0008)**2/.0032);
  }
  for(let i=0;i<p.count;i++) {
    const j=weld[i]!,r=rings[j]!;
    if(!r) continue;
    const a=(u[j]!-center)*angle;
    p.setXYZ(i,r*Math.sin(a),1.016+v[j]!*step,origin+r*Math.cos(a));
  }
}
