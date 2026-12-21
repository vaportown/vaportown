import * as T from "three";
import { ankleLength } from "./fitness-foot-length";
import { garmentSurface, skinPatch } from "./fitness-surface";
import { footLight } from "./fitness-foot-skin";
import { heelSeat, insideLast } from "./fitness-foot-seat";
import { shoeLast } from "./fitness-sole-last";
import { bootCut, raisedCut } from "./fitness-footwear";
import { flatLining } from "./fitness-foot-opening";
import { footLoad } from "./fitness-foot-load";
import { nailPlates } from "./fitness-toes";
import { ankleBand, footChart, footWeights, shapeFoot } from "./fitness-foot-shape";
import type { Profile } from "./roster";

// Both parts of the skin use the same weight at the ankle seam.
// The source transfers weight to the shin earlier on one side. That
// difference lifts the lower leg in a symmetrical kneeling pose.
export function ankleWeights(skin:T.SkinnedMesh,body:T.SkinnedMesh) {
  const {smoothstep:smooth,lerp}=T.MathUtils;
  const ids=["LeftLeg","LeftFoot","RightLeg","RightFoot"].map(name=>
    skin.skeleton.bones.findIndex(b=>b.name===name));
  for(const mesh of [skin,body]) {
    const g=mesh.geometry,p=g.getAttribute("position");
    const index=g.getAttribute("skinIndex"),weights=g.getAttribute("skinWeight");
    for(let i=0;i<p.count;i++) {
      const h=p.getY(i);
      if(h<.053 || h>.284) continue;
      const z=p.getZ(i),side=p.getX(i)<0 ? 2 : 0;
      let a=-1,b=-1;
      for(let j=0;j<4;j++) {
        const joint=index.getComponent(i,j);
        if(joint===ids[side]) a=j;
        if(joint===ids[side+1]) b=j;
      }
      if(a<0 || b<0) continue;
      const shin=weights.getComponent(i,a),sum=shin+weights.getComponent(i,b);
      if(sum<.98) continue;
      // Fade out above the calcaneus and into the lower calf.
      // The foot keeps its influence higher along the instep.
      const gain=smooth(h,.053,.081)*(1-smooth(h,.197,.284));
      const front=smooth(z,.012,.062);
      const rim=.847-.121*front;
      const curve=rim*smooth(h,.032+.009*front,.139+.007*front)+(1-rim)*smooth(h,.111,.30);
      const leg=lerp(shin,sum*curve,gain);
      weights.setComponent(i,a,leg);
      weights.setComponent(i,b,sum-leg);
    }
    weights.needsUpdate=true;
  }
}

// Three UV islands meet below the ankle, including two copies of
// the Achilles ridge. Blend their common tone along the registered shin.
// The heel and shin anchors are linear samples from the body atlas.
export const anklePigment=`
  if(browPoint.y>.039 && browPoint.y<.114) {
    float u=abs(browPoint.x)-.192;
    float level=browPoint.y+.19*u+.003*smoothstep(.01,.06,browPoint.z);
    float ring=1.-smoothstep(.0038,.028,abs(level-.101));
    float cord=(1.-smoothstep(.003,.016,abs(u)))*(1.-smoothstep(-.017,-.008,browPoint.z));
    float edge=smoothstep(.039,.066,browPoint.y)*(1.-smoothstep(.102,.114,browPoint.y));
    float weight=edge*max(ring*(.96-.37*smoothstep(.01,.054,browPoint.z)),.62*cord);
    vec3 ankle=mix(vec3(.708,.384,.25),vec3(.565,.277,.176),smoothstep(.055,.117,browPoint.y));
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuse*ankle,weight);
  }
`;

// The lining masks the same area of the registered foot in both
// passes. Otherwise a hidden toe can cast a shadow onto the upper.
export const shoeLiner=`
  if(shod>.001 && shod<.01) {
    // Use the toe chart in the standing foot, before arch elevation.
    if((browPoint.z>.16 && browPoint.y<.088) || (browPoint.z>.139 && browPoint.y<.021)) discard;
  } else if(shod>.01) {
    float liner=shod;
    if(shod<.03) liner+=.026*smoothstep(.144,.179,collarP.z)+.012*(1.-smoothstep(-.038,-.018,collarP.z));
    if(collarP.y<liner) discard;
  }
`;

function footDepth(shod:{value:number}) {
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
  depth.customProgramCacheKey=()=>"fitness-shod";
  depth.onBeforeCompile=shader=>{
    shader.uniforms.shod=shod;
    shader.vertexShader="attribute vec3 headRest; varying vec3 browPoint,collarP;\n"+shader.vertexShader.replace("#include <begin_vertex>",
      "#include <begin_vertex>\ncollarP=position; browPoint=headRest;");
    shader.fragmentShader="uniform float shod; varying vec3 browPoint,collarP;\n"+shader.fragmentShader.replace(
      "#include <clipping_planes_fragment>","#include <clipping_planes_fragment>\n"+shoeLiner);
  };
  return depth;
}

// This is a separate draw range on the original skin. The coarser
// registered feet stay in the contact and shoe fitting calculations,
// independent of both the camera and the chosen rendering tier.
export function footSurface(skin:T.SkinnedMesh,body:T.SkinnedMesh,tone={value:new T.Vector4()}) {
  const align=ankleBand(skin,body);
  const {source,base,rep,rim,copy,ids}=skinPatch(skin,(p,i)=>p.getY(i)<.202);
  const compensate=ankleLength(source,skin.skeleton,rim);
  const free=(i:number)=>!rim.has(rep[i]!);
  copy("normal",3);
  copy("lidFit",3);
  const material=skin.material as T.MeshStandardMaterial;
  const mesh=new T.SkinnedMesh(source,material);
  mesh.name="Foot surface";
  mesh.bind(skin.skeleton,skin.bindMatrix);
  mesh.frustumCulled=false;
  mesh.castShadow=mesh.receiveShadow=true;
  skin.parent!.add(mesh);
  let profile:Profile|undefined,highShift=NaN,lowShift=0;
  function build() {
    // Derive stencils in the common reference shape, even when the
    // first person inspected wears a different size.
    const position=source.getAttribute("position") as T.BufferAttribute;
    position.array.set(source.getAttribute("headRest").array);
    const first=garmentSurface(source,()=>.81,(_,i)=>free(i) ? 1 : 0);
    for(const key of ["headRest","baseCut"]) first.interpolate(key);
    const second=garmentSurface(first.geometry,()=>.72,(_,i)=>
      i<ids.length && !free(i) ? 0 : 1);
    for(const key of ["headRest","baseCut"]) second.interpolate(key);
    const g=second.geometry;
    const count=g.getAttribute("position").count;
    g.setAttribute("lidFit",new T.BufferAttribute(new Float32Array(3*count),3));
    footChart(g);
    footWeights(g,skin.skeleton);
    const load=footLoad(skin,source,g),seat=heelSeat(g,i=>i>=ids.length || free(i));
    const plates=nailPlates(skin,g,tone,load.contact);
    const m=material.clone();
    m.color=material.color;
    m.customProgramCacheKey=()=>"fitness-foot";
    m.onBeforeCompile=(shader,renderer)=>{
      material.onBeforeCompile(shader,renderer);
      footLight(shader,load.signals,load.plantar);
    };
    function refit(p:Profile,shift:number,closed:boolean) {
      copy("position",3).needsUpdate=true;
      lowShift=0;
      first.update();
      second.update();
      if(base.hasAttribute("covered")) {
        copy("covered",1);
        first.interpolate("covered");
        second.interpolate("covered");
      }
      shapeFoot(g,p);
      compensate(g,shift);
      if(closed) seat(0,shoeLast(p));
      load.fit(p);
      if(!closed) plates.refit(p);
    }
    function pose(drop:number,closed:boolean) {
      if(!load.pose()) return;
      if(drop) seat(drop);
      second.normals(g);
      const normal=g.getAttribute("normal"),bn=base.getAttribute("normal");
      for(let i=0;i<ids.length;i++) if(!free(i)) {
        const k=ids[i]!;
        normal.setXYZ(i,bn.getX(k),bn.getY(k),bn.getZ(k));
      }
      normal.needsUpdate=true;
      if(!closed) plates.pose();
    }
    return {geometry:g,material:m,refit,plates:plates.mesh,pose};
  }
  const coverage={value:0};
  let cutout:T.MeshDepthMaterial|undefined;
  let detailed:ReturnType<typeof build>|undefined;
  let inner:ReturnType<typeof insideLast>|undefined;
  let lining:ReturnType<typeof flatLining>|undefined,flat:T.BufferGeometry|undefined;
  let flatRest:Float32Array|undefined,flatShift=0,heelDrop=0,priorDrop=0,priorClosed=false;
  return {
    align,
    fit(p:Profile,last?:T.BufferGeometry) {
      profile=p;
      highShift=NaN;
      lowShift=flatShift=0;
      if(detailed) detailed.plates.visible=false;
      copy("position",3).needsUpdate=true;
      copy("normal",3).needsUpdate=true;
      if(base.hasAttribute("covered")) copy("covered",1).needsUpdate=true;
      flat=last && !p.surface && p.footwear===6 ? (lining??=flatLining(source,skin.skeleton)).fit(p,last) : undefined;
      heelDrop=!p.surface && raisedCut(p.footwear) ? shoeLast(p).drop : 0;
      if(last && !p.surface && p.footwear>=12 && !bootCut(p.footwear) && p.footwear!==32)
        flat=(inner??=insideLast(source,free))(p);
      if(flat) {
        const pos=flat.getAttribute("position");
        (flatRest??=new Float32Array(pos.array.length)).set(pos.array);
      }
      mesh.material=skin.material as T.MeshStandardMaterial;
      mesh.geometry=source;
    },
    move(active:boolean,shod:number,shift=0) {
      coverage.value=shod;
      mesh.customDepthMaterial=shod>0 ? (cutout??=footDepth(coverage)) : undefined;
      const drop=shod>0 && shod<.01 ? heelDrop : 0;
      const closed=shod>.001 && shod<.01;
      if(!profile || !active || (shod>0 && !drop && !closed) || profile.surface) {
        if(detailed) detailed.plates.visible=false;
        if(flat && shod>0) {
          if(flatShift!==shift) {
            const pos=flat.getAttribute("position");
            pos.array.set(flatRest!);
            pos.needsUpdate=true;
            compensate(flat,shift);
            flatShift=shift;
          }
          mesh.geometry=flat;
        } else {
          if(lowShift!==shift) {
            copy("position",3).needsUpdate=true;
            compensate(source,shift);
            lowShift=shift;
          }
          mesh.geometry=source;
        }
        mesh.material=skin.material as T.MeshStandardMaterial;
        return;
      }
      const high=detailed??=build();
      if(highShift!==shift || priorDrop!==drop || priorClosed!==closed) {
        high.refit(profile,shift,closed);
        priorClosed=closed;
        highShift=shift;
        priorDrop=drop;
      } else if(lowShift) {
        copy("position",3).needsUpdate=true;
        lowShift=0;
      }
      high.pose(drop,closed);
      high.plates.visible=!closed;
      mesh.material=high.material;
      mesh.geometry=high.geometry;
    },
  };
}
