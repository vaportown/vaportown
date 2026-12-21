import { type Color, type SkinnedMesh } from "three";
import { waistFacing } from "./fitness-sew-facing";
import { bindWaist } from "./fitness-sew-hip";
import type { bindContours } from "./fitness-layers";
import type { garmentSurface } from "./fitness-surface";

// The tights and the abdomen have independent cuts. Transfer the local
// support and joint blend from the fitted abdomen to the exposed edge,
// easing back to the thigh weights through the elastic strip.
export function elasticWaist(garment:SkinnedMesh,body:SkinnedMesh,field:ReturnType<typeof bindContours>,
  surface:ReturnType<typeof garmentSurface>) {
  let facing:ReturnType<typeof waistFacing>|undefined;
  return (visible:boolean,tint:Color)=>{
    if(facing) facing.mesh.visible=visible;
    if(!visible) return;
    bindWaist(garment.geometry,body.geometry,true);
    surface.normals(garment.geometry);
    facing??=waistFacing(garment,field);
    facing.fit(tint);
  };
}
