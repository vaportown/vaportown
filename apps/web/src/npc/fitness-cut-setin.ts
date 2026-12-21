import { type BufferGeometry, MathUtils } from "three";
import { clipLine } from "./fitness-cut-edge";
import type { Pattern } from "./fitness-patterns";
import type { Profile } from "./roster";

// The dress panels are sleeveless. Attach a separately raised sleeve
// to the shoulder when a cut needs one. Each sleeve retains its own
// grain, bend, wrist clearance and impact response.
export function setIn(style:Pattern|undefined,p:Profile):Pattern|undefined {
  const shape=style?.shape;
  if(shape!=="gown" && shape!=="caftan") return;
  const short=shape==="gown" && (!p.sleeveShape || p.sleeveShape===3);
  return {name:style!.name,panel:short ? 10 : 8,cut:short ? "tee" : "shirt",shape};
}

export function armPiece(g:BufferGeometry) {
  const pos=g.getAttribute("position");
  const smooth=MathUtils.smoothstep;
  return clipLine(g,i=>{
    const x=Math.abs(pos.getX(i)),h=pos.getY(i);
    const edge=.167-.067*smooth(h,1.314,1.467)+.115*(1-smooth(h,1.132,1.257));
    const corner=.018*smooth(Math.abs(pos.getZ(i)-.01),.067,.133);
    return x-edge-corner;
  });
}
