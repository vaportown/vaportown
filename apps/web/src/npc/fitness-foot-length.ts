import * as T from "three";
import { segmentField } from "./fitness-layers";

const {smoothstep:smooth,lerp}=T.MathUtils;
const turn=2*Math.PI;
const phase=(x:number,z:number)=>Math.atan2(z-.017,Math.abs(x)-.197);

// Transfer the shin's segment correction down the ankle along the
// meridians of the actual seam. Skin weights change too rapidly in
// this band to reuse the raw correction through the whole heel.
export function ankleLength(g:T.BufferGeometry,rig:T.Skeleton,rim:Set<number>) {
  const ref=g.getAttribute("headRest");
  const rings=[1,-1].map(side=>[...rim].filter(i=>side*ref.getX(i)>0)
    .map(i=>({i,theta:phase(ref.getX(i),ref.getZ(i)),h:0,delta:new T.Vector3()}))
    .sort((a,b)=>a.theta-b.theta));
  return (surface:T.BufferGeometry,shift:number)=>{
    if(!shift) return;
    segmentField(surface,rig);
    const rest=surface.getAttribute("headRest"),p=surface.getAttribute("position");
    const offset=surface.getAttribute("segmentOffset");
    for(const ring of rings) for(const anchor of ring) {
      anchor.h=p.getY(anchor.i);
      anchor.delta.fromBufferAttribute(offset,anchor.i);
    }
    for(let i=0;i<p.count;i++) {
      const h=p.getY(i);
      if(h<=.037) continue;
      const x=rest.getX(i),z=rest.getZ(i);
      const wall=1-smooth(z,.044,.091)*(1-smooth(rest.getY(i),.068,.108));
      if(!wall) continue;
      const theta=phase(x,z),ring=rings[x<0 ? 1 : 0]!;
      let j=0;
      while(j<ring.length && ring[j]!.theta<=theta) j++;
      const a=ring[j ? j-1 : ring.length-1]!,b=ring[j%ring.length]!;
      const start=a.theta-(j===0 ? turn : 0),end=b.theta+(j===ring.length ? turn : 0);
      const t=(theta-start)/(end-start);
      const gain=shift*wall*smooth(h,.037,lerp(a.h,b.h,t));
      p.setXYZ(i,p.getX(i)+gain*lerp(a.delta.x,b.delta.x,t),
        h+gain*lerp(a.delta.y,b.delta.y,t),p.getZ(i)+gain*lerp(a.delta.z,b.delta.z,t));
    }
    p.needsUpdate=true;
  };
}
