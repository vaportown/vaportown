import { type BufferAttribute, type Color, type SkinnedMesh } from "three";
import { hemContact, type HemSource } from "./fitness-cut-guard";
import { patterns } from "./fitness-patterns";
import { type bindContours } from "./fitness-layers";
import { fitKey } from "./fitness-size";
import { bodyKey } from "./fitness-physique";
import { collarKey } from "./fitness-garment-key";
import { fabrics, getFabricIndex } from "./fitness-fabric-presets";
import { type Profile } from "./roster";
import { type Impact } from "./fitness-impact";
import { type RigPath } from "./fitness-inertia";
import { cutSurface, gradeLayer } from "./fitness-cut-surface";
import { cutChart } from "./fitness-cut-chart";
import { details, upperPattern } from "./fitness-cut-details";
import { outerPattern } from "./fitness-cut-style";
import { layerMotion } from "./fitness-cut-motion";

// Build optional pieces only after the shirt, its moving sleeves and
// the chosen lower half have been fitted. A change of dye or print
// should keep both their contact map and the periodic cloth track.
export function cutLayers(skin:SkinnedMesh,body:SkinnedMesh,field:ReturnType<typeof bindContours>,
    top:SkinnedMesh,bottom:SkinnedMesh,topTint:Color,outerTint:Color) {
  const neck=collarKey(skin.geometry);
  const model=skin.parent!;
  function layer(outer:boolean) {
    const part=outer ? "outer" : "top";
    let material:ReturnType<typeof cutSurface>|undefined;
    let mesh:SkinnedMesh|undefined;
    let motion:ReturnType<typeof layerMotion>|undefined;
    let key="",fabric=0;
    function clear() {
      mesh?.removeFromParent();
      mesh?.geometry.dispose();
      material?.dispose();
      material=mesh=motion=undefined;
      key="";
    }
    function apply(p:Profile,relaxed?:BufferAttribute,below?:SkinnedMesh) {
      if(p.surface || (outer ? !p.outer : !details(p))) {
        if(material) clear();
        return;
      }
      material??=cutSurface(skin,field,part);
      material.set(p,outer ? outerTint : topTint);
      fabric=getFabricIndex(p,part);
      const cut=[bodyKey(p),fitKey(p),neck(),p.top,p.bottom,p.ease,p.support,p.sleeves,p.sleeveShape,p.neckline,
        p.hemLength,p.legLength,fabric,p.fabric,p.bottomFabric,
        ...(outer ? [p.outer,p.outerLength,p.fastening,below?.geometry.id] : []),
        top.visible ? top.geometry.id : 0,bottom.visible ? bottom.geometry.id : 0].join("/");
      if(key===cut) return mesh;
      const chart=cutChart(model,skin,body,p,relaxed,below);
      const plan=outer ? outerPattern(p,chart) : upperPattern(p,chart,top.geometry);
      const axis=gradeLayer(plan.geometry,chart,skin,fabrics[fabric]!.response.thickness);
      const mobile=outer ? p.outer<8 || p.outer===10 : plan.free;
      const layers=patterns(p);
      const under:HemSource[]=[
        {geometry:body.geometry,free:false},
      ];
      if(layers.top && top.visible) under.push({geometry:top.geometry,free:layers.top.cut==="dress"});
      if(layers.bottom && bottom.visible) under.push({geometry:bottom.geometry,
        free:layers.bottom.cut==="skirt",trousers:layers.bottom.cut==="trousers" || layers.bottom.cut==="shorts"});
      if(below) under.push({geometry:below.geometry,free:false});
      const pose={roll:field.roll.value,world:skin.matrixWorld,hinge:field.hinge};
      const guard=plan.end<.945 ? hemContact(plan.geometry,skin.skeleton,under,pose) : undefined;
      motion=layerMotion(plan,chart,skin.skeleton,axis,mobile,guard);
      if(!mesh) mesh=material.panel(plan.geometry);
      else {
        mesh.geometry.dispose();
        mesh.geometry=plan.geometry;
      }
      key=cut;
      return mesh;
    }
    function move(path:RigPath|undefined,t:number,seconds:number,wind:number,events:readonly Impact[],crowd:boolean,_fullView:boolean) {
      if(!mesh || !motion) return;
      mesh.castShadow=!crowd;
      motion(path,t,seconds,fabric,wind,events,crowd);
    }
    return {apply,move};
  }
  const upper=layer(false),over=layer(true);
  return {
    apply(p:Profile,relaxed?:BufferAttribute) {
      const under=upper.apply(p,relaxed);
      over.apply(p,relaxed,under);
    },
    move(...args:Parameters<typeof upper.move>) {
      upper.move(...args);
      over.move(...args);
    },
  };
}
