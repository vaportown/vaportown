import { Vector3, type SkinnedMesh } from "three";
import type { floorContact } from "./fitness-ground";
import { handFrame } from "./fitness-palms";

type Draw=ReturnType<ReturnType<typeof floorContact>["prepare"]>;

// Sample the palmar surface in bind space. Prefer the underside in each
// 5 mm square, including the gaps between the digits. Keeping a fixed set
// of sample indices avoids flicker when two vertices trade height.
export function handprint(mesh:SkinnedMesh) {
  const g=mesh.geometry;
  const rest=g.getAttribute("headRest"),volar=g.getAttribute("volar");
  const rows=Array.from({length:2},()=>new Map<number,{i:number;z:number;v:Vector3}>());
  for(let i=0;i<rest.count;i++) {
    if(volar.getX(i)<.58) continue;
    const [u,y,z]=handFrame(rest.getX(i),rest.getY(i),rest.getZ(i));
    if(u<0) continue;
    const hand=rows[Number(rest.getX(i)<0)]!;
    const key=100*Math.floor(u/5)+Math.floor(y/5);
    if(z<(hand.get(key)?.z??Infinity)) hand.set(key,{i,z,v:new Vector3()});
  }
  const samples=rows.map(hand=>Array.from(hand.values()));
  const center=new Vector3();
  const empty:{i:number;v:Vector3}[]=[];
  return (draw:Draw)=>{
    for(let side=0;side<2;side++) {
      const hand=samples[side]!;
      if(!hand.length) continue;
      let low=Infinity;
      center.setScalar(0);
      for(const {i,v} of hand) {
        mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld);
        center.add(v);
        low=Math.min(low,v.y);
      }
      center.multiplyScalar(1/hand.length);
      center.y=low;
      draw(side,center,center,hand,empty);
    }
  };
}
