import { handle } from "./fitness-hands";
import { moveGroom } from "./fitness-hair-motion";
import { frameEnvelope } from "./fitness-hair-optics";
import { combEnvelope, type HairShell } from "./fitness-hair-contact";
import * as T from "three";
import { actorScale, adiposity } from "./fitness-physique";
import { headKey } from "./fitness-head";
import { scalpGrid } from "./fitness-follicles";
import { comb, needsHairContact } from "./fitness-locks";
import { strands } from "./fitness-strands";
import { millinery } from "./fitness-headwear-runtime";
import { hatPressure } from "./fitness-headwear-fit";
import { undercoat } from "./fitness-roots-field";
import type { TransitionTissue } from "./fitness-kinetic-transition";
import type { RigPath } from "./fitness-inertia";
import type { Impact } from "./fitness-impact";
import type { Profile } from "./roster";

// The crossfade interpolates local joint rotations and re-solves
// foot support. Sample contact against that displayed pose, including
// the actual hand and shoulder paths at interrupted motion switches.
function contactPalette(skin:T.SkinnedMesh) {
  const {bones,boneInverses}=skin.skeleton;
  const indices=new Map<string,number>(),ids:number[]=[];
  for(let i=0;i<bones.length;i++) {
    const name=bones[i]!.name;
    if(!/^(Head|Neck|Spine[12]?|Hips|(Left|Right)(Shoulder|Arm|ForeArm|Hand))$/.test(name)) continue;
    indices.set(name,ids.length);
    ids.push(i);
  }
  const row=ids.map(()=>new T.Matrix4());
  const pose:RigPath={distance:0,frames:[row],indices};
  return ()=>{
    for(let i=0;i<ids.length;i++) {
      const j=ids[i]!;
      row[i]!.multiplyMatrices(bones[j]!.matrixWorld,boneInverses[j]!);
    }
    return pose;
  };
}

export function fullGroom(model:T.Object3D,skin:T.SkinnedMesh) {
  const root=new T.Group();
  const head=model.getObjectByName("Head")!;
  root.name="Groom";
  root.frustumCulled=false;
  root.matrixAutoUpdate=false;
  root.matrix.copy(skin.skeleton.boneInverses[skin.skeleton.bones.indexOf(head as T.Bone)]!);
  head.add(root);
  let hat:ReturnType<typeof millinery>|undefined;
  let fitted:Profile|undefined,dye=0,key="",shapeKey="",scalpKey="",boundKey="";
  let surface:ReturnType<typeof scalpGrid>|undefined;
  let prior:RigPath|undefined,priorPhase=NaN,priorPeriod=0,priorWind=0;
  let tote:T.Object3D|null|undefined;
  const toTote=new T.Matrix4(),priorTote=new T.Matrix4();
  let placed=false;
  let simulation:ReturnType<typeof moveGroom>|undefined;
  let capture:ReturnType<typeof contactPalette>|undefined;
  let shells:HairShell[]=[];
  let drawing:ReturnType<typeof strands>|undefined;
  let bed:ReturnType<typeof undercoat>|undefined;
  let live:T.Vector3[][]|undefined,neutral=new Float64Array();
  let impacted=false,tipShift=0;
  const scale=new T.Vector3(),delta=new T.Vector3();
  return {
    get tipShift() {return root.visible ? tipShift : 0;},
    apply(_id:number,p:Profile,color:number) {
      root.visible=p.surface===0;
      fitted=p;
      scale.set(...actorScale(p));
      scalpKey=[headKey(p),p.definition,adiposity(p)].join("/");
      shapeKey=[scalpKey,p.style,p.density,p.length,p.crest,p.sideFade,p.hairTexture,p.grooming,p.headwear,p.headwear ? p.hatFit : 0,p.headwear ? p.hatBrim : 0,
        p.headwear>=29 ? p.hatScale : 0,p.headwear>=29 && p.hatTrim===1].join("/");
      dye=color;
    },
    conform(surfaces:T.SkinnedMesh[],margin:number,pocket?:T.BufferAttribute|T.InterleavedBufferAttribute) {
      const upper=model.getObjectByName("Upper garment") as T.SkinnedMesh|undefined;
      // The display buffer may hold a previous frame's drape when a
      // fitted garment is reused. Its cut retains the fitted rest pose.
      const cut=upper?.visible ? upper.geometry.getAttribute("cutPosition") : undefined;
      shells=fitted && root.visible && needsHairContact(fitted) ? combEnvelope(surfaces,margin,cut,pocket,fitted.top===2 || !!pocket) : [];
      const frame=shells.length ? model.getObjectByName("Eyewear") : undefined;
      if(frame?.visible) {
        const lens=frame.getObjectByName("Lenses") as T.Mesh|undefined;
        const rim=frame.getObjectByName("Eyeglass frame") as T.Mesh|undefined;
        if(lens && rim) shells.push(...frameEnvelope(lens.geometry.getAttribute("position"),rim.geometry.getAttribute("position")));
      }
      priorPhase=NaN;
      simulation?.fit(shells);
    },
    move(track:RigPath|undefined,phase:number,duration:number,wind=0,impacts:readonly Impact[]=[],quality=1,
         transition?:TransitionTissue,portrait?:{mesh:T.SkinnedMesh;scalpRest():T.BufferAttribute}) {
      if(!fitted || !root.visible) return;
      const p=fitted;
      // The subdivided skull can lie several millimetres below the
      // coarse cage. Rebuild its grid when crossing the portrait cut.
      const refined=portrait ? "/portrait" : "";
      const id=shapeKey+"/"+quality+refined;
      if(!drawing || !simulation || !bed || key!==id) {
        drawing?.dispose();
        bed?.dispose();
        if(!surface || boundKey!==scalpKey+refined) {
          const skull=portrait?.mesh??skin;
          if(portrait) skull.updateMatrixWorld();
          surface=scalpGrid(skull.geometry,skull,portrait?.scalpRest());
          boundKey=scalpKey+refined;
        }
        const shape=comb(surface,p,quality);
        const pressure=p.headwear ? hatPressure(shape,surface,p) : undefined;
        bed=undercoat(surface,p,quality);
        drawing=strands(shape,quality,surface.motion,pressure);
        simulation=moveGroom(shape);
        neutral=new Float64Array(3*shape.locks.length);
        simulation.fit(shells);
        drawing.mesh.add(bed.mesh);
        root.add(drawing.mesh);
        key=id;
        priorPhase=NaN;
      }
      const bridge=transition && transition.amount<1 ? transition : undefined;
      const loose=needsHairContact(p);
      const posed=bridge && loose ? (capture??=contactPalette(skin))() : undefined;
      // The actor receives the tote after its look is bound. The live
      // transform follows grip fitting, hip placement, and pose switches.
      if(loose && tote===undefined) tote=model.getObjectByName(handle.name)?.parent??null;
      const box=loose && tote?.visible ? toTote.copy(tote.matrixWorld).invert().multiply(root.matrixWorld) : undefined;
      const same=!bridge && phase===priorPhase && track===prior && duration===priorPeriod && wind===priorWind &&
        (box ? placed && toTote.equals(priorTote) : !placed);
      if(!same || impacted || impacts.length) {
        // Sample mutates its output in place. Preserve only the neutral
        // tips when an impulse starts, then reuse them throughout a
        // recovery scrub, even if the direction of the impulse changes.
        if(impacts.length && (!same || !impacted)) {
          const rest=same && live ? live : simulation.sample(track,phase,duration,wind,[],bridge,posed,box);
          for(let i=0;i<rest.length;i++) rest[i]!.at(-1)!.toArray(neutral,i*3);
        }
        live=simulation.sample(track,phase,duration,wind,impacts,bridge,posed,box);
        surface?.motion?.update();
        bed?.update();
        drawing.update(live,simulation.response,simulation.floor,box);
        impacted=impacts.length>0;
        let maximum=0;
        if(impacted) for(let i=0;i<live.length;i++) {
          delta.fromArray(neutral,i*3).sub(live[i]!.at(-1)!).multiply(scale);
          maximum=Math.max(maximum,delta.lengthSq());
        }
        tipShift=Math.sqrt(maximum);
        placed=!!box;
        if(box) priorTote.copy(box);
        prior=track;
        priorPhase=bridge ? NaN : phase;
        priorPeriod=duration;
        priorWind=wind;
      }
      if(surface && (p.headwear || hat)) (hat??=millinery(root))(surface,p,quality,boundKey,phase,wind,impacts,track,duration,bridge);
      drawing.dye(p);
      bed.dye(p);
      bed.tint(dye,(skin.material as T.MeshStandardMaterial).color);
      drawing.mesh.material.color.setHex(dye).multiplyScalar(.96);
    },
  };
}
