import { Color } from "three";
import { toneAt } from "./fitness-cloth-presets";
import { printAt, printPalette } from "./fitness-print-book";
import type { FabricLayer } from "./fitness-fabric-presets";
import type { Profile } from "./roster";

export function blockColors(p:Profile,layer:FabricLayer) {
  const base=new Color(toneAt(p,layer));
  const {color}=printAt(p,layer);
  const [,u,v,w]=printPalette(color);
  const tone=(value:number,black:number,white:number)=>
    color ? new Color(value) : base.clone().multiplyScalar(1-black).lerp(new Color(0xfff9e9),white);
  return [base,tone(u,.804,.002),tone(v,.062,.427),tone(w,.008,.837)] as const;
}
