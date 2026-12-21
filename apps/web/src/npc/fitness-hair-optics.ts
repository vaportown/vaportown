import { Vector3, type BufferAttribute, type InterleavedBufferAttribute } from "three";
import type { HairShell } from "./fitness-hair-contact";

type Positions=BufferAttribute|InterleavedBufferAttribute;

// The fitted glasses and the comb share the head's rest coordinates.
// Trace the curved lenses and the rails separately so the hair can
// slide off the lower edge of a lens and drop alongside the cheek.
export function frameEnvelope(lenses:Positions,frame:Positions) {
  const shells:HairShell[]=[];
  const add=(a:Vector3,b:Vector3,radius:number)=>shells.push({bone:"Head",patch:true,a,b,radius});
  for(const sign of [-1,1]) {
    let inner=Infinity,outer=0,top=0,bottom=Infinity,front=0,back=Infinity;
    for(let i=0;i<lenses.count;i++) {
      const x=sign*lenses.getX(i);
      if(x<=0) continue;
      const y=lenses.getY(i),z=lenses.getZ(i);
      inner=Math.min(inner,x);outer=Math.max(outer,x);
      bottom=Math.min(bottom,y);top=Math.max(top,y);
      back=Math.min(back,z);front=Math.max(front,z);
    }
    if(!(outer>inner && top>bottom)) continue;
    const center=(top+bottom)/2;
    const v=(x:number,y:number,z:number)=>new Vector3(sign*x,y,z);
    // Two overlapping rows approximate the shallow lens curvature.
    // Include the thickness of the acetate rim at the lower edge.
    const r=.027;
    for(const y of [bottom+.009,top-.011]) {
      add(v(inner+.004,y,front-r+.0058),v(outer-.008,y,back-r+.0088),r);
    }
    if(sign>0) {
      let bridge=front;
      for(let i=0;i<frame.count;i++) if(Math.abs(frame.getX(i))<inner) bridge=Math.max(bridge,frame.getZ(i));
      add(v(-inner,center+.009,bridge-.014),v(inner,center+.009,bridge-.014),.017);
    }
    // The rail bends behind the ear. Follow its outside edge from
    // the hinge and leave a short run along the temple below the part.
    let width=0,ear=0;
    for(let i=0;i<frame.count;i++) {
      const x=sign*frame.getX(i),z=frame.getZ(i);
      if(z<.032 || z>=back-.007) continue;
      if(z>.088) width=Math.max(width,x);
      else ear=Math.max(ear,x);
    }
    if(width && ear) {
      const hinge=v(outer-.009,center+.006,back-.012);
      const mid=v(width-.021,center+.011,.111);
      add(hinge,mid,.025);
      add(mid,v(ear-.021,center+.017,.048),.025);
    }
  }
  return shells;
}
