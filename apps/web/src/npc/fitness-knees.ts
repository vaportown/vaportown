import * as T from "three";
import { contourShader, segmentField } from "./fitness-layers";
import { jointGradients } from "./fitness-joint-light";
import { relaxShape } from "./fitness-relax";
import { adiposity } from "./fitness-physique";
import { garmentSurface, skinPatch } from "./fitness-surface";
import type { Profile } from "./roster";

type Field=Parameters<typeof contourShader>[1];
const smooth=T.MathUtils.smoothstep;
const bell=(d:number,r:number)=>Math.exp(-((d/r)**2));

// A shadow vertex needs the same shin/thigh rotations, knee clearance
// and hip correction as the colour pass. Three normally skips the skin
// matrix in this material when there is no displacement texture.
function legDepth(field:Field) {
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
  depth.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace("#ifdef USE_DISPLACEMENTMAP",
      "#if defined(USE_DISPLACEMENTMAP) || defined(USE_SKINNING)");
    contourShader(shader,field);
  };
  return depth;
}

// Add the shallow facets either side of the patellar tendon, the tibial
// crest and the two unequal heads of the calf. Locate them on the common
// bind surface so a larger or smaller limb retains the same landmarks.
// This is a surface correction in metres. Segment lengths do not change.
function contour(g:T.BufferGeometry,p:Profile) {
  const position=g.getAttribute("position"),normal=g.getAttribute("normal"),rest=g.getAttribute("headRest");
  const bone=1-.6*adiposity(p),muscle=bone*(.5+.25*p.definition);
  const r=new T.Vector3(),n=new T.Vector3(),q=new T.Vector3();
  for(let i=0;i<position.count;i++) {
    r.fromBufferAttribute(rest,i);
    const y=r.y;
    const margin=smooth(y,.185,.244)*(1-smooth(y,.574,.609));
    if(!margin) continue;
    n.fromBufferAttribute(normal,i);
    const x=Math.abs(r.x),lat=n.x*Math.sign(r.x);
    const u=x-.136+.128*(y-.514);
    const front=smooth(n.z,.12,.81),rear=1-smooth(n.z,-.83,-.19);
    const patella=bell(u,.024)*bell(y-.517,.022);
    const lip=bell(u+.003,.021)*bell(y-.498-.28*Math.abs(u),.009);
    const tendon=bell(u+.003,.010)*bell(y-.477,.022);
    const pad=bell(Math.abs(u)-.021,.009)*bell(y-.477+.095*u,.017);
    const medial=bell(u+.034,.017)*bell(y-.55-.57*u,.028);
    const cap=.0023*patella+.0011*lip+.0014*tendon-.00091*pad+.0017*medial;
    const tibia=bell(lat+.158,.149)*bell(y-.357,.096);
    const medialHead=bell(lat+.38,.3)*bell(y-.352,.074);
    const outerHead=bell(lat-.42,.33)*bell(y-.382,.056);
    const fork=bell(lat-.087-.6*(y-.4),.136)*bell(y-.389,.052);
    const calf=.0027*medialHead+.00173*outerHead-.00129*fork;
    const hollow=bell(y-.506-.005*lat,.016)*bell(lat,.5);
    const relief=bone*(front*(cap+.00152*tibia)-rear*.00142*hollow)+muscle*rear*calf;
    q.fromBufferAttribute(position,i).addScaledVector(n,margin*relief);
    position.setXYZ(i,q.x,q.y,q.z);
  }
}

// Retain the registered training surface for garments, collision and the
// ensemble view. Allocate the extra draw patch once, on first inspection.
export function kneeSurface(body:T.SkinnedMesh,field:Field) {
  body.customDepthMaterial=legDepth(field);
  // Partition in the neutral pose. A fitted knee can move across the
  // shin weight cutoff when the wearer changes build.
  const {base,source,ids,rim,rep,copy,show}=skinPatch(body,(p,i)=>{
    const y=p.getY(i);
    return y>.157 && y<.627;
  });
  show(false);
  function build() {
    const free=(i:number)=>!rim.has(rep[i]!);
    const relax=relaxShape(source,rep,rim,(_,y,z)=>
      .71*smooth(y,.344,.401)*(1-smooth(y,.461,.505))*smooth(z,.018,.062));
    const surface=garmentSurface(source,()=>.87,(_,i)=>free(i) ? 1 : 0);
    surface.interpolate("headRest");
    const g=surface.geometry;
    const gradients=jointGradients(g,surface.weld,"proximity");
    const mesh=new T.SkinnedMesh(g,body.material);
    mesh.name="Knee surface";
    mesh.bind(body.skeleton,body.bindMatrix);
    mesh.castShadow=mesh.receiveShadow=true;
    mesh.frustumCulled=false;
    mesh.customDepthMaterial=body.customDepthMaterial;
    body.parent!.add(mesh);
    // The first close-up can be requested mid-stride after the skeleton
    // and parent have already been updated for this frame.
    mesh.updateMatrixWorld(true);
    function fit(profile:Profile) {
      copy("position",3);
      relax(10);
      for(const name of ["baseCut","proximity","fade","cavity","covered"]) {
        const attr=base.getAttribute(name);
        if(!attr) continue;
        copy(name,attr.itemSize);
        surface.interpolate(name);
      }
      surface.update();
      contour(g,profile);
      surface.normals(g);
      segmentField(g,body.skeleton,true);
      for(const name of ["normal","skinIndex","skinWeight","segmentOffset"]) {
        const from=base.getAttribute(name),to=g.getAttribute(name);
        for(let i=0;i<ids.length;i++) if(!free(i))
          for(let k=0;k<to.itemSize;k++) to.setComponent(i,k,from.getComponent(ids[i]!,k));
        to.needsUpdate=true;
      }
      gradients();
    }
    return {mesh,fit,show};
  }
  let patch:ReturnType<typeof build>|undefined,profile:Profile|undefined,dirty=true;
  return {
    fit(p:Profile,exposed:boolean) {profile=exposed && !p.surface ? p : undefined;dirty=true;},
    move(active:boolean) {
      if(!active || !profile) {
        if(patch) {
          patch.show(false);
          patch.mesh.visible=false;
        }
        return;
      }
      const {mesh,show,fit}=patch??=build();
      show(true);
      mesh.material=body.material;
      mesh.visible=true;
      if(dirty) fit(profile);
      dirty=false;
    },
  };
}
