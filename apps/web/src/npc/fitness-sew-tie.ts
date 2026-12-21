import { MathUtils, Matrix4, Vector3, type BufferGeometry } from "three";
import { solveCloth, textiles } from "./fitness-cloth";
import { panelImpacts, type Impact } from "./fitness-impact";
import type { RigPath } from "./fitness-inertia";
import { Piece } from "./fitness-sew-canvas";
import { canStage, stageCloth } from "./fitness-sew-queue";
import { cover } from "./fitness-sew-cover";

const {smoothstep:smooth,clamp,lerp}=MathUtils;
const silk=1,columns=4,rows=9,step=.0175;
const mounted=new WeakMap<BufferGeometry,NonNullable<ReturnType<typeof ribbon>>>();

// The exposed blade moves between the knot and the crossing lapels.
// Measure the backs of both edges against the shirt independently.
// The short, double-breasted tie remains held between its facings.
export function setBlade(g:BufferGeometry,blade:number[],base:number) {
  const strip=ribbon(g,blade,base);
  if(strip) mounted.set(g,strip);
}

export function mountedBlade(g:BufferGeometry) {
  return mounted.get(g);
}

function ribbon(g:BufferGeometry,blade:number[],base:number) {
  const p=g.getAttribute("position"),seat=bladeFit(g,base);
  const top=base-.005;
  const v=new Vector3(),n=new Vector3();
  const points=new Float32Array(rows*columns*3),normals=points.slice();
  const limits=new Float32Array(rows*columns),gaps=limits.slice();
  const centers=new Float32Array(rows),widths=centers.slice();
  for(let row=0;row<rows;row++) {
    const y=top-step*row;
    let low=Infinity,high=-Infinity,depth=0,total=0;
    for(const i of blade) {
      const dy=Math.abs(p.getY(i)-y);
      if(dy>step) continue;
      const w=(step-dy)**2;
      depth+=p.getZ(i)*w;
      total+=w;
      low=Math.min(low,p.getX(i));
      high=Math.max(high,p.getX(i));
    }
    if(!total || high-low<.01) return;
    const middle=(high+low)*.5,width=high-low;
    centers[row]=middle;
    widths[row]=width;
    const t=row/(rows-1),release=smooth(t,0,.36)*(1-smooth(t,.56,1));
    for(let c=0;c<columns;c++) {
      const i=row*columns+c;
      points[3*i]=lerp(low,high,c/(columns-1));
      points[3*i+1]=y;
      points[3*i+2]=depth/total;
      limits[i]=.0078*release;
      gaps[i]=.0021*release;
    }
  }
  for(let i=0;i<points.length;i+=3) points[i+2]=points[i+2]!+seat(points[i+1]!);
  for(let i=0;i<limits.length;i++) {
    const a=i<columns ? i : i-columns,b=i>=limits.length-columns ? i : i+columns;
    n.set(0,points[3*b+2]!-points[3*a+2]!,points[3*a+1]!-points[3*b+1]!).normalize();
    n.toArray(normals,3*i);
  }
  const sample=new Float32Array(5*blade.length);
  let count=0;
  for(const i of blade) {
    p.setZ(i,p.getZ(i)+seat(p.getY(i)));
    const r=(top-p.getY(i))/step;
    if(r<=0 || r>=rows-1) continue;
    const y=Math.floor(r),t=r-y;
    const mid=lerp(centers[y]!,centers[y+1]!,t),w=lerp(widths[y]!,widths[y+1]!,t);
    const c=clamp(((p.getX(i)-mid)/w+.5)*(columns-1),0,columns-1.00001);
    const x=Math.floor(c);
    sample[count++]=i;
    sample[count++]=(y*columns+x)*3;
    sample[count++]=c-x;
    sample[count++]=t;
    sample[count++]=smooth(r,0,1.7)*(1-smooth(r,rows-2.9,rows-1));
  }
  const grid={points,columns,limits,gaps,open:true};
  const delta=points.slice(),capsules=new Float32Array(0),inverse=new Matrix4();
  function inputs(path:RigPath,seconds:number,wind:number,spine:number):Parameters<typeof solveCloth> {
    const frames=path.frames.map(f=>{
      const guide=points.slice(),outward=normals.slice(),m=f[spine]!;
      for(let i=0;i<guide.length;i+=3) {
        v.fromArray(points,i).applyMatrix4(m).toArray(guide,i);
        n.fromArray(normals,i).transformDirection(m).toArray(outward,i);
      }
      return {guide,outward,capsules};
    });
    return [grid,frames,textiles[silk]!,seconds,{wind,travel:path.distance,gravity:9.80665}];
  }
  let staged:{path:RigPath;seconds:number;wind:number;take:NonNullable<ReturnType<typeof stageCloth>>}|undefined;
  function stage(path:RigPath,seconds:number,wind:number,signal:AbortSignal) {
    const spine=path.indices.get("Spine2");
    if(spine===undefined || !canStage(signal)) return;
    staged?.take();
    const take=stageCloth(signal,inputs(path,seconds,wind,spine));
    staged=take ? {path,seconds,wind,take} : undefined;
  }
  function solve(path:RigPath,seconds:number,wind:number) {
    const spine=path.indices.get("Spine2");
    if(spine===undefined) return;
    const pending=staged?.take();
    const match=staged && staged.path===path && staged.seconds===seconds && staged.wind===wind ? pending : undefined;
    staged=undefined;
    const solved=match?.track??solveCloth(...(match?.inputs??inputs(path,seconds,wind,spine)));
    const at=(phase:number)=>{
      const i=Math.round((phase-Math.floor(phase))*solved.length)%solved.length;
      return inverse.copy(path.frames[i]![spine]!).invert();
    };
    const impact=panelImpacts(grid,silk,at);
    for(let j=0;j<solved.length;j++) {
      const frame=solved[j]!,m=at(j/solved.length);
      for(let i=0;i<frame.length;i+=3) {
        v.fromArray(frame,i).applyMatrix4(m).sub(n.fromArray(points,i)).toArray(frame,i);
      }
    }
    // A layered blade with an interlining sheds fine oscillations.
    // Smooth the periodic response in seconds, then add any live hit.
    const sigma=clamp(.035*solved.length/seconds,1.17,3.75);
    const taps=1+2*Math.ceil(2.25*sigma);
    const weights=Array.from({length:taps},(_,k)=>Math.exp(-.5*((k-(taps-1)*.5)/sigma)**2));
    const scale=1/weights.reduce((a,b)=>a+b,0);
    const track=solved.map((f,j)=>{
      const out=new Float32Array(f.length);
      for(let k=0;k<taps;k++) {
        const source=solved[(j+k-(taps-1)*.5+solved.length)%solved.length]!;
        const gain=weights[k]!*scale;
        for(let i=0;i<out.length;i++) out[i]=out[i]!+source[i]!*gain;
      }
      return out;
    });
    return (phase:number,events:readonly Impact[])=>{
      const t=(phase-Math.floor(phase))*track.length,i=Math.floor(t);
      const a=track[i]!,b=track[(i+1)%track.length]!;
      for(let k=0;k<delta.length;k++) delta[k]=lerp(a[k]!,b[k]!,t-i);
      if(events.length) impact(events,delta);
      for(let j=0;j<limits.length;j++) {
        v.fromArray(delta,3*j);n.fromArray(normals,3*j);
        // The neck and the fastening restrain extension down the
        // blade without locking sideways motion or lift.
        const along=-n.z*v.y+n.y*v.z;
        v.y+=.83*along*n.z;
        v.z-=.83*along*n.y;
        v.addScaledVector(n,Math.max(0,-gaps[j]!-n.dot(v)));
        v.clampLength(0,limits[j]!).toArray(delta,3*j);
      }
      for(let k=0;k<count;k+=5) {
        const j=sample[k]!,l=sample[k+1]!,u=sample[k+2]!,w=sample[k+3]!;
        for(let c=0;c<3;c++) {
          const r=l+c,s=r+columns*3;
          const x=lerp(delta[r]!,delta[r+3]!,u),y=lerp(delta[s]!,delta[s+3]!,u);
          p.setComponent(j,c,p.getComponent(j,c)+sample[k+4]!*lerp(x,y,w));
        }
      }
    };
  }
  return {stage,solve};
}


// Follow the closer of the two edges, including the return under the
// blade. A turned-up edge can land several millimetres behind its
// middle on a strongly curved front. Spread a required correction over
// the next few centimetres while keeping a smooth path for the lining.
function bladeFit(g:BufferGeometry,base:number) {
  const width=69,height=186,spacing=.0015;
  const low=base-(height-1)*spacing;
  const shirt=cover(g,-.051,low,width,height,spacing,Piece.Shirt);
  const back=cover(g,-.051,low,width,height,spacing,Piece.Tie,true);
  const pull=new Float32Array(height);
  for(let i=0;i<height;i++) {
    let gap=Infinity;
    for(let k=0;k<width;k++) {
      const j=i*width+k;
      if(shirt[j]!>0) gap=Math.min(gap,back[j]!-shirt[j]!);
    }
    const t=base-low-spacing*i;
    const room=.0032+.0065*(1-smooth(t,.031,.143));
    if(Number.isFinite(gap)) pull[i]=clamp(room-gap,-.012,.017);
  }
  const limit=.245*spacing;
  for(let i=1;i<height;i++) pull[i]=Math.max(pull[i]!,pull[i-1]!-limit);
  for(let i=height-2;i>=0;i--) pull[i]=Math.max(pull[i]!,pull[i+1]!-limit);
  for(const radius of [7,5,3]) {
    const raw=pull.slice();
    for(let i=0;i<height;i++) {
      const l=Math.max(0,i-radius),r=Math.min(height-1,i+radius);
      let sum=0;
      for(let j=l;j<=r;j++) sum+=raw[j]!;
      pull[i]=sum/(r-l+1);
    }
  }
  return (y:number)=>{
    const r=clamp((y-low)/spacing,0,height-1.00001),i=Math.floor(r),t=base-y;
    return lerp(pull[i]!,pull[i+1]!,r-i)*smooth(t,.003,.026)*(1-smooth(t,.208,.271));
  };
}
