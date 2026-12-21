import * as T from "three";
import { hatFrame } from "./fitness-headwear-fit";
import { hatPattern } from "./fitness-headwear-pattern";
import { hatFinish } from "./fitness-headwear-finish";
import type { RigPath } from "./fitness-inertia";
import type { TransitionTissue } from "./fitness-kinetic-transition";
import type { Impact } from "./fitness-impact";
import { festival } from "./fitness-headwear-festival";
import { helmet } from "./fitness-headwear-helmet";
import { periodHat } from "./fitness-headwear-period";
import { wrappedHat } from "./fitness-headwear-wrap";
import { trimHat } from "./fitness-headwear-trim";
import { buildShell } from "./fitness-headwear-shell";
import type { Surface } from "./fitness-follicles";
import type { Profile } from "./roster";

export function fittedHat(surface:Surface,p:Profile,quality:number) {
  const frame=hatFrame(surface,p),pattern=hatPattern(frame,p,quality);
  const band=buildShell(pattern);
  wrappedHat(pattern,band);
  periodHat(pattern);
  helmet(pattern);
  trimHat(pattern,band);
  festival(pattern);
  return pattern.finish();
}

export function millinery(parent:T.Object3D) {
  const cloth=hatFinish();
  let active:T.Mesh|undefined,key="";
  return (surface:Surface,p:Profile,quality:number,skull:string,phase=0,wind=0,hits:readonly Impact[]=[],path?:RigPath,duration?:number,bridge?:TransitionTissue)=>{
    if(!p.headwear) {
      if(active) active.visible=false;
      return;
    }
    const next=[skull,quality,p.headwear,p.hatFit,p.hatBrim,p.hatTrim,p.headwear>=29 ? p.hatScale : 0].join("/");
    if(!active || next!==key) {
      const geometry=fittedHat(surface,p,quality);
      if(active) {
        active.geometry.dispose();
        active.geometry=geometry;
      } else {
        active=new T.Mesh(geometry,cloth.material);
        active.name="Headwear";
        active.customDepthMaterial=cloth.depth;
        active.castShadow=active.receiveShadow=true;
        active.frustumCulled=false;
        parent.add(active);
      }
      key=next;
    }
    active.visible=true;
    cloth.apply(p);
    if(p.headwear===13 || p.headwear===21 || p.headwear===22) cloth.move(parent.matrixWorld,phase,wind,hits,path,duration,bridge);
  };
}