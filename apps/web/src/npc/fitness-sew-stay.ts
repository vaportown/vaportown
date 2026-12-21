import { BufferAttribute, MathUtils, type BufferGeometry } from "three";
import { azimuth, shell, waistColumns } from "./fitness-hem";

const {clamp,lerp,smoothstep:smooth}=MathUtils;

// The rise and pitch of a waistband belong to its cut. A coarse
// height grid starts releasing a tucked tee up to one cell before
// the rim, which becomes visible in a forward bend.
const stays=new WeakMap<BufferGeometry,(u:number)=>number>();
export function beltRise(g:BufferGeometry) {return stays.get(g);}

// Trace the upper opening on the actual cut. Its front, side and
// back rise differ, and a single horizontal seam would clip the top
// at the hips. Collapse only coincident points on the UV split.
export function fitBelt(g:BufferGeometry,weld:ArrayLike<number>,body:BufferGeometry,ease:number,casual=false,turned=false) {
  const p=g.getAttribute("position"),n=p.count,ix=g.index!.array;
  const border=new Map<number,number>();
  for(let i=0;i<ix.length;i+=3) for(let j=i;j<i+3;j++) {
    const a=weld[ix[j]!]!,b=weld[ix[j===i+2 ? i : j+1]!]!;
    if(a===b || p.getY(a)<.875 || p.getY(b)<.875) continue;
    const key=Math.min(a,b)*n+Math.max(a,b);
    if(!border.delete(key)) border.set(key,a);
  }
  const rim=Array.from(new Set(border.values()),i=>({u:azimuth(p.getX(i),p.getZ(i)),h:p.getY(i)}));
  if(rim.length<18) return;
  rim.sort((a,b)=>a.u-b.u);
  const first=rim[0]!,last=rim.at(-1)!;
  rim.unshift({u:last.u-waistColumns,h:last.h});
  rim.push({u:first.u+waistColumns,h:first.h});
  function height(u:number) {
    let lo=0,i=rim.length-1;
    while(i-lo>1) {
      const j=(i+lo)>>1;
      if(rim[j]!.u<u) lo=j;
      else i=j;
    }
    const a=rim[i-1]!,b=rim[i]!;
    return lerp(a.h,b.h,(u-a.u)/Math.max(1.e-7,b.u-a.u));
  }
  let mean=0;
  for(let i=0;i<waistColumns;i++) mean+=height(i)/waistColumns;
  function rise(u:number,h=height(u)) {
    const arch=.2*(height((u-1.2+waistColumns)%waistColumns)+height((u+1.2)%waistColumns)-2*h);
    return h+clamp(.33*(mean-h)+arch,-.012,.009);
  }
  if(casual) stays.set(g,rise);
  const torso=shell(body,()=>true),depth=new Float32Array(n);
  const slack=[0,-.0011,.00135,.00245][ease]!;
  // Preserve the relief of the wider pleated cuts and rigid denim.
  // Fit the circumference as a whole and retain small offsets from it.
  const relief=casual ? shell(g,()=>true) : undefined;
  for(let i=0;i<n;i++) {
    const y=p.getY(i);
    if(y<.785) continue;
    const x=p.getX(i),z=p.getZ(i)-.025,r=Math.sqrt(x*x+z*z);
    if(r<.06) {depth[i]=.22;continue;}
    const u=azimuth(x,z+.025),h=height(u);
    const lower=h-y;
    const pressure=1-smooth(lower,.005,.118);
    // The doubled tape holds its length across the point of the hip,
    // then relaxes into the cut of the seat and fly.
    const target=rise(u,h);
    const t=y+(target-h)*pressure;
    const d=target-t;
    depth[i]=d;
    if(!pressure) continue;
    const support=torso.at(u,t);
    if(support<.05) continue;
    const slope=.5*(torso.at(u-.72,t)+torso.at(u+.72,t));
    const line=Math.max(support-.001,lerp(support,slope,.49));
    const join=.0013*smooth(d,.029,.038)*(1-smooth(d,.039,.049));
    const lip=.00057*(1-smooth(d,.002,.014));
    const reserve=.0084+slack+.0012*smooth(t,1.002,1.10);
    let contour=line+reserve+join+lip;
    if(relief) {
      const rear=1-smooth(z,-.08,.025);
      const high=turned ? smooth(target,1.04,1.067)*(1-smooth(z,-.129,-.081)) : 0;
      const back=(.0026-.00202*high)*rear*(1-smooth(d,.029,.071));
      // Press the very top of the tape around the convex front,
      // fading the pull into the facing to avoid a sharp outer lip.
      const front=smooth(z,.142,.216)*(1-smooth(d,-.005,.022));
      contour-=.0037*front;
      const original=r-relief.at(u,y);
      contour+=.00086+back+(turned ? clamp(original,-.0045,.0045) : .69*clamp(original,-.003,.005));
    }
    const radius=r+pressure*clamp(contour-r,-.016,.009);
    p.setXYZ(i,x*radius/r,t,.025+z*radius/r);
  }
  p.needsUpdate=true;
  function mark(chart:ReturnType<BufferGeometry["getAttribute"]>) {
    if(chart.itemSize<4) {
      const mapped=new BufferAttribute(new Float32Array(n*4),4);
      for(let i=0;i<n;i++) mapped.setXYZW(i,chart.getX(i),chart.getY(i),chart.getZ(i),1.);
      g.setAttribute("panelCut",mapped);
      chart=mapped;
    }
    for(let i=0;i<n;i++) if(p.getY(i)>.785) chart.setW(i,.94+depth[i]!);
  }
  return mark;
}
