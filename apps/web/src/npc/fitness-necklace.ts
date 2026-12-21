import { Group, Matrix4, type BufferAttribute, type Object3D, type SkinnedMesh } from "three";
import type { Profile } from "./roster";
import { lightLoops } from "./fitness-light-loop";
import { fitKey } from "./fitness-size";
import { bodyKey } from "./fitness-physique";
import { collarKey } from "./fitness-garment-key";
import { necklaceAt } from "./fitness-jewelry-presets";
import { necklaceSupport } from "./fitness-necklace-support";
import { ornaments, wireGauge } from "./fitness-necklace-forms";
import { drape } from "./fitness-necklace-drape";
import type { bindContours } from "./fitness-layers";
import type { RigPath } from "./fitness-inertia";
import type { Impact } from "./fitness-impact";
import type { TransitionTissue } from "./fitness-kinetic-transition";

export function necklaces(model:Object3D,skin:SkinnedMesh,body:SkinnedMesh,field:ReturnType<typeof bindContours>,relaxed?:BufferAttribute) {
  let piece:ReturnType<typeof ornaments>|undefined;
  let support:ReturnType<typeof necklaceSupport>|undefined;
  let rig:ReturnType<typeof drape>|undefined;
  let glow:ReturnType<typeof lightLoops>|undefined;
  let lightPath:ReturnType<typeof drape>|undefined;
  let root:Group|undefined;
  let size="",design="";
  const inverse=new Matrix4();
  function clear() {
    glow?.dispose();
    glow=lightPath=undefined;
    piece?.dispose();
    piece=rig=undefined;
    design="";
  }
  return {
    apply(p:Profile) {
      if((!p.necklace && !p.neckLight) || p.surface) {
        clear();
        root?.removeFromParent();
        support=undefined;
        size="";
        return;
      }
      if(!root) {
        root=new Group();
        root.name="Necklace";
        root.matrixAutoUpdate=false;
      }
      if(!root.parent) model.add(root);
      const layer=model.getObjectByName("Upper garment") as SkinnedMesh|undefined;
      const outside=(name:string)=>(model.getObjectByName(name) as SkinnedMesh|undefined)?.geometry.id??0;
      const key=[outside("Cut details"),outside("Outer garment"),outside("Costume panels"),bodyKey(p),fitKey(p),collarKey(skin.geometry)(),p.top,p.bottom,p.sleeves,p.ease,p.support,p.fabric,
        layer?.visible ? layer.geometry.id : 0].join("/");
      if(size!==key || !support) {
        clear();
        support=necklaceSupport(model,skin,body,field,p,relaxed);
        size=key;
      }
      const {metal,gem,finish}=necklaceAt(p);
      const id=[p.necklace,p.neckGauge,p.neckLength,p.pendant,metal,gem,finish,p.neckLight,p.partyColor,p.pulse].join("/");
      if(id===design) return;
      clear();
      if(p.necklace) {
        const width=wireGauge(p);
        rig=drape(support,p,width);
        piece=ornaments(root,support,rig,p,width);
      }
      if(p.neckLight) {
        const collar=p.neckLight===3,double=p.neckLight===2;
        const width=collar ? .0093 : p.neckLight===4 ? .0106 : .0061;
        const length=collar ? 0 : p.necklace && p.neckLength===2 ? 3 : 2;
        lightPath=drape(support,{...p,necklace:double ? 9 : 5,neckLength:length,pendant:0},width);
        glow=lightLoops(root,lightPath,p,width);
      }
      design=id;
      root.visible=false;
    },
    move(path:RigPath|undefined,phase:number,seconds:number,wind:number,events:readonly Impact[],
        crowd:boolean,transition?:TransitionTissue) {
      if(!root || !support || (!rig && !lightPath)) return;
      rig?.move(path,phase,seconds,wind,events,transition);
      lightPath?.move(path,phase,seconds,wind,events,transition);
      piece?.move();
      glow?.move(phase);
      inverse.copy(model.matrixWorld).invert();
      root.matrix.multiplyMatrices(inverse,skin.matrixWorld).multiply(support.frame);
      root.matrixWorldNeedsUpdate=true;
      root.visible=true;
      for(const part of root.children) part.castShadow=!crowd;
    },
  };
}
