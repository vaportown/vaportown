import { vestOptics } from "./fitness-fabric-visibility";
import { lapShade } from "./fitness-lap-shade";
import { gussetNormals } from "./fitness-sew-gusset";
import { shirtButtons } from "./fitness-sew-placket";
import { foldResponse, shirtFinish, zipFinish, trouserFinish } from "./fitness-fabric-tailoring";
import { clothLoad, runningFinish } from "./fitness-fabric-load";
import { thighLoad } from "./fitness-trunk-light";
import { hipContact, hipGLSL } from "./fitness-kinetic-hip";
import { respirationField } from "./fitness-kinetic-breath";
import { legActivation, legShader } from "./fitness-muscle-leg";
import { shortSleeves } from "./fitness-sew-caps";
import { azimuth, shell } from "./fitness-hem";
import { jacketFacing } from "./fitness-sew-facing";
import { bindWaist } from "./fitness-sew-hip";
import { innerShorts, trackBand, zipBend } from "./fitness-sew-track";
import { panelCharts } from "./fitness-sew-charts";
import { clothPrint } from "./fitness-cloth-print";
import { clothCoverage } from "./fitness-cloth-design";
import type { Profile } from "./roster";
import { clothGrain } from "./fitness-fabric-grain";
import { bendFrames, calfLighting, kneeFrames, kneeLighting, kneeWidth, legSegments } from "./fitness-knee-light";
import { shoulderSlide, slideShader } from "./fitness-flex";
import { softShadow } from "./fitness-light";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { inertia } from "./fitness-inertia";
import type { garmentSurface } from "./fitness-surface";
import { tailor } from "./fitness-drape";
import * as T from "three";
import { fabrics } from "./fitness-fabric-presets";

export const kneeShift=(ratio:number,motion:string)=>
  ["table","cat","heels","hero"].includes(motion) ? 0 : (ratio-1)*.023;

// A shape edit can move a row in or out of the curved part of the knee.
// Retain the original influences only for rows touched by this corrective.
const kneeRows=new WeakMap<T.BufferGeometry,Map<number,[T.Vector4,T.Vector4]>>();
const rowAt=(a:T.BufferAttribute|T.InterleavedBufferAttribute,i:number)=>new T.Vector4(a.getX(i),a.getY(i),a.getZ(i),a.getW(i));

// A panel can be cut after a different body shape has been fitted.
// Read the neutral joint split, then let the panel apply its own wrap
// at its final height. Otherwise the first thigh size remains baked in.
export function segmentSource(g:T.BufferGeometry) {
  const raw=kneeRows.get(g),bone=g.getAttribute("skinIndex"),weight=g.getAttribute("skinWeight");
  return {
    joint:(i:number,k:number)=>raw?.get(i)?.[0].getComponent(k)??bone.getComponent(i,k),
    ratio:(i:number,k:number)=>raw?.get(i)?.[1].getComponent(k)??weight.getComponent(i,k),
  };
}

// The moving shin already translates its weighted vertices. Subtract that
// component before applying a continuous hip-knee-ankle length adjustment.
export function segmentField(g:T.BufferGeometry,skeleton:T.Skeleton,wrap=false) {
  const position=g.getAttribute("position");
  const bones=g.getAttribute("skinIndex"), weights=g.getAttribute("skinWeight");
  if(wrap && !kneeRows.has(g)) kneeRows.set(g,new Map());
  const bind=wrap ? kneeRows.get(g) : undefined;
  const shift=g.getAttribute("segmentOffset")??new T.BufferAttribute(new Float32Array(position.count*3),3);
  const sides=legSegments(skeleton);
  const leg=(id:number)=>id===sides[0]!.thigh || id===sides[1]!.thigh;
  const wrapLength=.159;
  for(let i=0;i<position.count;i++) {
    const {axis,hip,knee,ankle,thigh,shin}=sides[position.getX(i)>0 ? 0 : 1]!;
    const y=position.getY(i);
    // A coarse pair of trousers has far fewer rings around the knee
    // than the skin. Give both the same bend as a function of distance
    // along the leg. The atlas retains its rigid registrations.
    const saved=bind?.get(i);
    if(bind && Math.abs(y-knee.y)<wrapLength) {
      if(!saved) bind.set(i,[rowAt(bones,i),rowAt(weights,i)]);
      // Spread compression along the posterior crease. A narrow blend
      // reverses the order of adjacent rows as the calf approaches the thigh.
      const width=kneeWidth(position.getZ(i));
      const u=T.MathUtils.smoothstep(y-knee.y,-width,width);
      bones.setXYZW(i,thigh,shin,0,0);
      weights.setXYZW(i,u,1-u,0,0);
    } else if(saved && bind) {
      const [ids,blend]=saved;
      bones.setXYZW(i,ids.x,ids.y,ids.z,ids.w);
      weights.setXYZW(i,blend.x,blend.y,blend.z,blend.w);
      if(y<=knee.y || y>=.82) bind.delete(i);
    }
    // At the top of the knee wrap the femur has the entire row. Cap
    // the rate at which load transfers back to the pelvis. A sudden
    // release buckles the front of a full thigh during a deep squat.
    // Scale by group to preserve the split across legs and spine joints.
    const rise=y-knee.y-wrapLength;
    if(bind && rise>=0 && y<.82) {
      const rate=3.56+.72*T.MathUtils.smoothstep(rise,.004,.05);
      const target=(1-rate*rise)*(1-T.MathUtils.smoothstep(y,.773,.82));
      let contact=0;
      for(let j=0;j<4;j++) if(leg(bones.getComponent(i,j))) contact+=weights.getComponent(i,j);
      if(contact>0 && contact<target) {
        if(!saved) bind.set(i,[rowAt(bones,i),rowAt(weights,i)]);
        for(let j=0;j<4;j++) {
          const scale=leg(bones.getComponent(i,j)) ? target/contact : (1-target)/(1-contact);
          weights.setComponent(i,j,weights.getComponent(i,j)*scale);
        }
      }
    }
    let factor=Math.max(0,Math.min((hip.y-y)/(hip.y-knee.y),(y-ankle.y)/(knee.y-ankle.y)));
    for(let j=0;j<4;j++) if(bones.getComponent(i,j)===shin) factor-=weights.getComponent(i,j);
    shift.setXYZ(i,axis.x*factor,axis.y*factor,axis.z*factor);
  }
  if(wrap) {
    bones.needsUpdate=true;
    weights.needsUpdate=true;
  }
  shift.needsUpdate=true;
  g.setAttribute("segmentOffset",shift);
}

// Blend from thigh to pelvis over a longer arc on the front of the
// hip. Adjacent rows must keep their order under deep hip flexion.
// The neutral rig is in metres. The medial band shares the load between
// thighs and narrows toward the inseam so a stride can separate the legs.
export function hipBand(mesh:T.SkinnedMesh) {
  const g=mesh.geometry,p=g.getAttribute("position"),ids=g.getAttribute("skinIndex"),w=g.getAttribute("skinWeight");
  const rig=["Hips","LeftUpLeg","RightUpLeg","Spine","Spine1","Spine2"]
    .map(name=>mesh.skeleton.bones.findIndex(b=>b.name===name));
  const smooth=T.MathUtils.smoothstep,saturate=(t:number)=>T.MathUtils.clamp(t,0,1);
  const base=new Float64Array(6),next=new Float64Array(6);
  const order=[0,1,2,3,4,5];
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    if(y<.645 || y>1.189) continue;
    base.fill(0);
    for(let k=0;k<4;k++) {
      const id=rig.indexOf(ids.getComponent(i,k));
      if(id>=0) base[id]=base[id]!+w.getComponent(i,k);
    }
    if(base.reduce((sum,value)=>sum+value,0)<.98) continue;
    const front=smooth(z,-.046,.102),side=smooth(Math.abs(x),.04,.202);
    // Spread the forward crease down the thigh while leaving its top
    // attachment nearly fixed. A wider symmetric band would pull the
    // lower abdomen toward the knee during a floor pickup.
    const crease=smooth(z,.01,.11);
    const width=.171+.42*Math.max(0,z-.06)+.041*crease;
    const center=.872+.021*side-.015*(1-front)-.046*crease;
    const transition=saturate(.5+.5*(y-center)/width);
    const span=.139*(.33+.67*smooth(y,.76,.97));
    const leg=smooth(x,-span,span);
    // Keep the center of the inseam close to the pelvis in a stride.
    // This cubic curve flattens the change of sides near the midline
    // while preserving full attachment on the outside of each leg.
    const inner=smooth(y,.701,.809)*(1-smooth(y,.852,.957));
    const left=leg-inner*leg*(1-leg)*(2*leg-1);
    const trunk=saturate(.5+.5*(y-1)/.215);
    const strength=smooth(y,.645,.747)*(1-smooth(y,1.034,1.189))*(.865+.135*front);
    const above=base[3]!+base[4]!+base[5]!;
    const scale=above>.025 ? transition*trunk/above : 0;
    next[0]=transition*(1-trunk);
    next[1]=(1-transition)*left;
    next[2]=(1-transition)*(1-left);
    next[3]=scale ? base[3]!*scale : transition*trunk;
    next[4]=base[4]!*scale;
    next[5]=base[5]!*scale;
    for(let k=0;k<6;k++) next[k]=T.MathUtils.lerp(base[k]!,next[k]!,strength);
    // A vertex has four joint slots. Release both thighs continuously
    // into the pelvis before sharing the trunk load between vertebrae.
    // Sorting six active weights here drops a thigh for a single row
    // whenever a spine weight overtakes it, opening a notch on flexion.
    const split=smooth(y,1.057,1.148);
    const release=smooth(y,1.005,1.057);
    next[0]=next[0]!+release*(next[1]!+next[2]!);
    next[1]=next[1]!*(1-release);
    next[2]=next[2]!*(1-release);
    next[3]=next[3]!+(1-split)*(next[4]!+next[5]!);
    next[4]=next[4]!*split;
    next[5]=next[5]!*split;
    order.sort((a,b)=>next[b]!-next[a]! || a-b);
    const total=next[order[0]!]!+next[order[1]!]!+next[order[2]!]!+next[order[3]!]!;
    for(let k=0;k<4;k++) {
      const id=order[k]!;
      ids.setComponent(i,k,rig[id]!);
      w.setComponent(i,k,next[id]!/total);
    }
  }
  ids.needsUpdate=w.needsUpdate=true;
}


// The casual suit contains a separate tee and leggings with a real
// overlap. Fit the two edge loops in their own material charts and
// preserve their order after body edits. A single plane through both
// pieces would paint the underside of the tee as a second waistband.
export function seatJersey(g:T.BufferGeometry,body:T.BufferGeometry,skin:T.SkinnedMesh,teeFit:boolean,pair:boolean,overlay=false,shirtVisible=true,teeOverBand=false,elastic=false) {
  if(shirtVisible) shortSleeves(g,skin,teeFit);
  if(!pair && !teeOverBand) return;
  const p=g.getAttribute("position"),uv=g.getAttribute("uv");
  const smooth=T.MathUtils.smoothstep,clamp=T.MathUtils.clamp;
  const shirt=(i:number)=>uv.getY(i)<.431;
  const tee=shell(g,shirt),leg=shell(g,i=>!shirt(i));
  const support=shell(body,()=>true,true);
  // Bridge hollows between neighbouring rows of a shirt while keeping
  // both faces of a belt close to the narrower abdominal section.
  const backing=(a:number,h:number)=>{
    const middle=support.at(a,h);
    const sides=.5*(support.at(a-.79,h)+support.at(a+.79,h));
    const vertical=.5*(support.at(a,h-.025)+support.at(a,h+.025));
    const bias=.3*sides+.31*vertical+.39*middle;
    return Math.max(middle-.0012,Math.min(middle+.0078,bias));
  };
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    if(y<(overlay ? .72 : .87) || y>1.221 || Math.abs(x)>.34) continue;
    const upper=shirt(i),radius=Math.hypot(x,z-.025);
    if(radius<.058) continue;
    if(upper ? !shirtVisible : !pair) continue;
    const a=azimuth(x,z),edge=upper ? tee.lower(a) : leg.upper(a);
    const side=smooth(Math.abs(x),.044,.193);
    const aim=upper ? .972+.011*side-.009*(1-smooth(z,-.083,.024))
      : (elastic || (overlay && !shirtVisible) ? 1.036 : 1.016)-.007*side;
    const h=y+clamp(aim-edge,-.046,elastic ? .085 : .056)*(1-smooth(Math.abs(y-edge),.008,.132));
    const hip=overlay && !upper ? smooth(y,.751,.845)*smooth(Math.abs(x),.091,.145)
      *(1-smooth(Math.abs(z-.025),.062,.159)) : 0;
    const tuck=upper && teeFit;
    const weight=Math.max(hip,smooth(y,.87,tuck ? .932 : .962))*
      (1-(tuck ? smooth(y,1.107,1.213) : smooth(y,1.046,1.16)));
    if(!weight) continue;
    const contact=tuck ? backing(a,h) : support.at(a,h);
    if(contact<.06) continue;
    const rib=1-smooth(Math.abs(h-aim),.005,.025);
    const front=smooth(z,.046,.119);
    const guard=overlay && !elastic ? (.0014+.0033*front)*(1-smooth(Math.abs(h-aim),.023,.071)) : 0;
    const turn=tuck ? .0016*smooth(z,.089,.158)+.0021*(1-smooth(z,-.084,-.037)) : 0;
    // Allow the front fold to turn outward when the lower abdomen
    // rotates toward a compressed hip. Blend the extra ease into the
    // strip above and below the belt, as on a cut with more front rise.
    const fold=tuck ? (.0048+.0021*smooth(z,.174,.224))*front*
      (1-smooth(Math.abs(x),.039,.113))*(1-smooth(Math.abs(h-1.008),.022,.075)) : 0;
    const space=guard+turn+fold+(upper ? .0101+.00083*rib : .0035+.0007*rib);
    const bias=upper ? .91 : .83;
    const gap=contact+space-radius;
    const delta=weight*clamp(gap*(gap<0 ? bias : 1),-.043,.062);
    const scale=1+delta/radius;
    p.setXYZ(i,x*scale,h,.025+(z-.025)*scale);
  }
  p.needsUpdate=true;
}

export function bindContours(model:T.Object3D) {
  const tissue=inertia(),shoulders=shoulderSlide(model),breath=respirationField(),hinge=hipContact();
  const load={value:new T.Vector4()};
  const ground={value:0};
  const definition={value:0};
  const shift={value:0};
  const hips=model.getObjectByName("Hips")!,spine=model.getObjectByName("Spine1")!;
  const skeleton=(model.getObjectsByProperty("isSkinnedMesh",true)[0] as T.SkinnedMesh).skeleton;
  const bones=skeleton.bones,frames=bendFrames(skeleton);
  const index=(name:string)=>bones.findIndex(b=>b.name===name);
  const roll={value:new T.Vector4(index("LeftUpLeg"),index("RightUpLeg"),0,0)};
  const legs=["Left","Right"].map(side=>["UpLeg","Leg","Foot","ToeBase"].map(name=>model.getObjectByName(side+name)!));
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
  const studio=new T.Matrix4();
  function bend(start:T.Object3D,mid:T.Object3D,end:T.Object3D) {
    b.setFromMatrixPosition(mid.matrixWorld);
    a.setFromMatrixPosition(start.matrixWorld).sub(b);
    c.setFromMatrixPosition(end.matrixWorld).sub(b);
    return Math.PI-a.angleTo(c);
  }
  return {lap:lapShade(),breath,hinge,shoulders,frames,load,roll,ground,definition,shift,elastic:{value:new T.Vector4()},study:{value:0},tissue,wind:0,trim:{value:0},
    travel:{value:0},weave:{value:0},cloth:{value:new T.Vector2(1,.7)},
    bottomTravel:{value:0},bottomWeave:{value:0},bottomCloth:{value:new T.Vector2(1,.7)},
    update(stroke=0){
    breath.move(stroke);
    ground.value=-model.position.y;
    shoulders.update();
    if(model.parent) studio.copy(model.parent.matrixWorld).invert();
    else studio.identity();
    legs.forEach(([hip,knee,foot,toe],i)=>{
      const flexion=bend(hip!,knee!,foot!);
      const ankle=bend(knee!,foot!,toe!);
      // In a shallow bend the front of the thigh follows the femur.
      // Spread the load as the abdomen approaches the leg. Use the same
      // corrective on inner layers, tailored panels and the contact shell.
      a.setFromMatrixPosition(hips.matrixWorld).sub(c.setFromMatrixPosition(spine.matrixWorld));
      b.setFromMatrixPosition(knee!.matrixWorld).sub(c.setFromMatrixPosition(hip!.matrixWorld));
      roll.value.setComponent(i+2,1-T.MathUtils.smoothstep(a.angleTo(b),.86,1.64));
      const heelY=a.setFromMatrixPosition(foot!.matrixWorld).applyMatrix4(studio).y;
      const toeY=b.setFromMatrixPosition(toe!.matrixWorld).applyMatrix4(studio).y;
      legActivation(load.value,i,flexion,ankle,heelY,toeY,tissue.stance);
    });
    hinge.move(roll.value,ground.value,tissue.stance);
  }};
}

// Distance weights come from the registered atlas, not a force measurement.
// Use the same continuous field on the base suit and its outer layers.
export function contourShader(shader:T.WebGLProgramParametersWithUniforms,field:ReturnType<typeof bindContours>,wrap={value:1},free?:{value:number}) {
  softShadow(shader);
  field.lap.bind(shader);
  slideShader(shader,field,free,true);
  shader.uniforms.ground=field.ground;
  shader.uniforms.wrapKnee=wrap;
  Object.assign(shader.uniforms,field.frames);
  shader.uniforms.legLoad=field.load;
  shader.uniforms.hipRoll=field.roll;
  shader.uniforms.hipSamples={value:field.hinge.table};
  shader.uniforms.adductorBand={value:field.hinge.band};
  shader.uniforms.hipBasis={value:field.hinge.basis};
  shader.uniforms.seatBalance={value:field.hinge.seatBalance};
  shader.uniforms.hipExpansion={value:field.hinge.expansion};
  shader.uniforms.foldedLeg={value:field.hinge.knee.frames};
  shader.uniforms.hipFlank={value:field.hinge.flank};
  shader.uniforms.definition=field.definition;
  shader.uniforms.kneeShift=field.shift;
  shader.vertexShader=`
    #ifdef HAND_SURFACE
      const vec3 proximity=vec3(0.),segmentOffset=vec3(0.);
    #else
      attribute vec3 proximity,segmentOffset;
    #endif
    uniform float kneeShift,ground,wrapKnee;
    uniform vec4 legLoad,hipRoll;
    ${thighLoad}
    uniform float definition;
    ${legShader}
    ${kneeFrames}
    ${hipGLSL}
    ${shader.vertexShader}`.replace("#include <begin_vertex>",`#include <begin_vertex>
    vec2 effort=position.x>0.?legLoad.xz:legLoad.yw;
    float h=position.y;
    float side=sign(position.x);
    vec3 limbDelta=limbShift(position,proximity,effort,definition);
    transformed+=limbDelta;
    transformed+=segmentOffset*kneeShift;`)
    .replace("#include <skinnormal_vertex>",`
      vec3 restNormal=objectNormal;
      vec4 restWeights=skinWeight;
      vec4 fittedWeights=distributeLoad(skinIndex,restWeights,position);
      #define skinWeight fittedWeights
      #include <skinnormal_vertex>
      // Keep the radial distance on the front of the joint. The inside
      // of the knee can compress. Rotate the light response along the
      // same arc as the surface, including close to full flexion.
      vec3 kneeOffset=vec3(0.);
      if(wrapKnee>.5 && position.y>.355 && position.y<.672 && skinWeight.x*skinWeight.y>0.) {
        mat3 thighRotation=mat3(bindMatrixInverse*boneMatX*bindMatrix);
        mat3 shinRotation=mat3(bindMatrixInverse*boneMatY*bindMatrix);
        vec3 a=normalize(thighRotation[2]);
        vec3 b=normalize(shinRotation[2]);
        float angle=acos(clamp(dot(a,b),-.99999,.99999));
        // The patella rotates more slowly than the tibia. Carry part of
        // that excursion into the overlying skin (PMCID PMC3740383, Fig. 4).
        float ratio=.45+.19*smoothstep(.48,1.58,angle);
        float track=limbBell((position.y-.515)/.055)*limbBell((abs(position.x)-.136)/.042);
        float turn=clamp(skinWeight.y+.62*(ratio-.5)*track,0.,1.);
        vec2 arc=sin(vec2(1.-turn,turn)*angle)/sin(angle)-skinWeight.xy;
        float rim=1.-smoothstep(.127,.154,abs(position.y-.514));
        vec3 forward=arc.x*a+arc.y*b;
        float cap=smoothstep(.014,.078,position.z);
        ${kneeLighting}
        kneeOffset=rim*reach*cap*forward;
      }
      ${calfLighting}`)
    .replace("#include <skinning_vertex>",`#include <skinning_vertex>
      #undef skinWeight
      vec3 hipOffset=hipCorrection(${free ? "cutPosition" : "position"});
      vec3 contactPoint=${free ? "cutPosition" : "position"};
      vec3 contactPosition=transformed+kneeOffset+hipOffset;
      #ifdef ELASTIC_EDGE
        // A folded trim compresses less than the soft surface behind it.
        contactPoint-=.78*bindingDelta;
        contactPosition-=.78*mat3(skinMatrix)*bindingDelta;
      #endif
      hipOffset+=kneeContact(contactPoint,contactPosition);
      ${free ? "hipOffset*=mix(1.,smoothstep(.76,.928,cutPosition.y),freeHem);" : ""}
      transformed+=kneeOffset+hipOffset;
      // A kneeling trouser rests on the shin all the way to its
      // hem. Stopping pressure at the calf leaves one row below ground.
      if(wrapKnee>.5 && ${free ? "" : "h>.31 && "}h<.673) {
        float lift=transformed.y-ground;
        if(lift<.014) transformed.y=ground+.001+.013*exp((lift-.014)/.013);
      }`);
}

// Style 1 is shorts over the tights, style 2 a zip jacket over the tee.
export function outerLayer(suit:T.SkinnedMesh,surface:ReturnType<typeof garmentSurface>,field:ReturnType<typeof bindContours>,tint:T.Color,kind:1|2,bottom=tint) {
  const weave=kind===1 ? field.bottomWeave : field.weave;
  const response=kind===1 ? field.bottomCloth : field.cloth;
  const travel=kind===1 ? field.bottomTravel : field.travel;
  const material=new T.MeshPhysicalMaterial({roughness:.73,sheen:.22,sheenColor:0xfaf7f1,side:T.DoubleSide,
    polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4});
  material.customProgramCacheKey=()=>"training-shell-"+kind;
  material.transparent=true;

  const hemGLSL=`float hemHeight(float style,float x) {
    return style==1. ? .694+.032*smoothstep(.143,.21,x) : 1.005-.024*smoothstep(.02,.14,x);
  }\n`;
  const printing=clothPrint(kind===1 ? "bottom" : "top");
  const solid={value:1},lowerColor={value:0};
  const style={value:kind},cut={value:1},wrapped={value:0},flex={value:1},grain=clothGrain();
  const geometry=new T.BufferGeometry().setIndex(suit.geometry.index);
  for(const [key,attr] of Object.entries(suit.geometry.attributes))
    if(key!=="normal") geometry.setAttribute(key,attr);
  const size=geometry.getAttribute("position").count*3;
  const movement=new T.BufferAttribute(new Float32Array(size),3).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute("clothDelta",movement);
  // Fold both bind transforms into each joint once per frame. The
  // anchor and its contact point then share four affine samples.
  const joint=surface.base.getAttribute("skinIndex"),load=surface.base.getAttribute("skinWeight");
  const weights=new Float32Array(joint.count*4);
  const matrices=new Map<number,T.Matrix4>();
  const palette:Array<T.Matrix4["elements"]>=[];
  function assign() {
    for(let i=0;i<joint.count;i++) for(let j=0;j<4;j++) {
      const id=joint.getComponent(i,j),w=load.getComponent(i,j);
      weights[4*i+j]=w;
      if(!w) continue;
      if(!matrices.has(id)) matrices.set(id,new T.Matrix4());
      palette[4*i+j]=matrices.get(id)!.elements;
    }
  }
  function transform(id:number,v:T.Vector3) {
    const {x,y,z}=v;
    let a=0,b=0,c=0;
    for(let k=id*4;k<id*4+4;k++) {
      const w=weights[k]!;
      if(!w) continue;
      const m=palette[k]!;
      a+=w*(m[0]*x+m[4]*y+m[8]*z+m[12]);
      b+=w*(m[1]*x+m[5]*y+m[9]*z+m[13]);
      c+=w*(m[2]*x+m[6]*y+m[10]*z+m[14]);
    }
    v.x=a;v.y=b;v.z=c;
  }
  let garment:ReturnType<typeof tailor>|undefined;
  let charts:ReturnType<typeof panelCharts>|undefined;
  const offset=new T.BufferAttribute(new Float32Array(size),3);
  const relaxed=new T.BufferAttribute(new Float32Array(size),3);
  geometry.setAttribute("draped",offset);
  // Offset in bind space before skinning, so the fitted layer shares the
  // underlying seam weights but retains its own hem, silhouette and material.
  material.onBeforeCompile=shader=>{
    contourShader(shader,field);
    clothLoad(shader);
    grain.shader(shader);
    shader.uniforms.sheetFill=solid;
    shader.uniforms.useLower=lowerColor;
    shader.uniforms.layerStyle=style;
    shader.uniforms.garmentCut=cut;
    shader.uniforms.wrapHem=wrapped;
    shader.uniforms.clothFlex=flex;
    shader.uniforms.bottomTint={value:bottom};

    shader.uniforms.weave=weave;

    shader.uniforms.tint={value:tint};
    shader.vertexShader=hemGLSL+"attribute vec4 sleeveFrame; attribute vec3 draped,clothDelta,panelCut,binding; varying float onLeg,zipRim; varying vec3 materialPanel; varying vec3 shiftView; uniform float layerStyle; varying vec3 panel;\n"+shader.vertexShader.replace(
      "#include <skinning_vertex>",`panel=position; materialPanel=panelCut; onLeg=step(.431,uv.y); zipRim=binding.x;
      // Ease the outer layer into the waistband. Keep its upper edge
      // against the backing even on a projected abdomen in profile.
      float ease=layerStyle==1. ? 1.-.93*smoothstep(.947,1.012,panel.y) : 1.;
      if(layerStyle==1.) ease*=1.-smoothstep(.991,1.016,panel.y);
      transformed+=draped*ease;
      #include <skinning_vertex>
      transformed+=clothDelta*ease;
      shiftView=mat3(modelViewMatrix)*(clothDelta*ease*(1.-sleeveFrame.w));`)
      .replace("#include <defaultnormal_vertex>",`
        if(sleeveFrame.w>0.) objectNormal=normalize(mix(objectNormal,sleeveFrame.xyz,sleeveFrame.w));
        #include <defaultnormal_vertex>`);
    shader.fragmentShader=foldResponse+hemGLSL+"varying vec3 shiftView,materialPanel; varying float onLeg,zipRim; uniform float sheetFill,useLower,layerStyle,weave,garmentCut,clothFlex,wrapHem; uniform vec3 tint,bottomTint; varying vec3 panel;\n"+
      shader.fragmentShader.replace("#include <color_fragment>",`#include <color_fragment>
      float x=abs(panel.x), y=panel.y;
      bool work=garmentCut>=3.;
      bool pants=work && layerStyle==1.;
      bool vest=layerStyle==2. && garmentCut==4.;
      float low=pants ? .105 : hemHeight(layerStyle,x);
      if(work && layerStyle==2.) low-=.032;
      float opening=mix(.267,.149,smoothstep(1.183,1.403,y))-.009*smoothstep(1.391,1.477,y);
      if(vest && x>opening) discard;
      float hem=wrapHem>.5 ? mix(zipRim,y-low,smoothstep(1.08,1.166,y)) : y-low;
      bool runningShorts=layerStyle==1. && !work;
      if(runningShorts && (onLeg<.5 || y>1.115)) discard;
      // The source leggings overlap the tee at the waist. Keep a
      // single copy of the zip jacket's hem and reflective binding.
      if(layerStyle==2. && (wrapHem>.5 || vest) && onLeg>.5 && y<1.115) discard;
      float border=pants ? min(hem,1.012-y) : hem;
      float pixel=max(.0001,.55*fwidth(border));
      if(border < -pixel) discard;
      diffuseColor.a*=smoothstep(-pixel,pixel,border);
      vec3 fabric=pants || useLower>.5 ? bottomTint : tint;
      if(vest) fabric=vec3(.634,.858,.0027);
      // Filter the knit as it falls below a pixel. Keep bound hems opaque.
      vec2 thread=materialPanel.xy*115.;
      float detail=1.-smoothstep(.32,1.,length(fwidth(thread)));
      float hole=1.-smoothstep(.21,.36,length(fract(thread)-.5));
      if(hem>.023 && (layerStyle==1. ? y<.969 : x>.012)) {
        if(weave==2.) diffuseColor.a*=mix(.68,1.-hole,detail);
        if(weave==3.) diffuseColor.a*=.36+.17*detail*cos(thread.y*6.283);
        if(weave>17.5)
          diffuseColor.a*=sheetAlpha(materialPanel.xy,weave,sheetFill,dot(normalize(vViewPosition),normalize(vNormal)));
      }
      vec3 finishYarn=coatSurface(materialPanel.xy,panel,weave,abs(dot(normalize(vViewPosition),normalize(vNormal))));
      float distanceToSeam=materialPanel.z;
      // Use one continuous centre seam on both halves of the shorts.
      // UV islands divide some stitches diagonally across the front.
      if(runningShorts && x<.057 && y>.743)
        distanceToSeam=mix(distanceToSeam,min(.021,x),smoothstep(.743,.817,y));
      finishYarn.y*=smoothstep(.0009,.004,distanceToSeam);
      float seamAA=.00013+.51*fwidth(distanceToSeam);
      float stitch=1.-smoothstep(.00014,.00029+seamAA,abs(distanceToSeam-.004));
      float joined=1.-smoothstep(-seamAA,.0019+seamAA,distanceToSeam);
      float seamRise=exp(-pow(abs(distanceToSeam-.002)/.0018,2.));
      float weld=stitch*min(1.,.00068/seamAA);
      finishYarn.y+=.00073*seamRise-.00035*weld;
      fabric*=finishYarn.x*(1.-.24*joined-.25*weld+.04*seamRise);
      vec4 yarnLoad=clothStrain(panel,.031);
      vec2 clothSlope=vec2(0.);
      if(work) foldResponse(panel,yarnLoad,clothFlex,vest ? .522 : 1.,pants ? -1. : 1.,clothSlope,fabric);
      if(pants) {
        ${trouserFinish}
      } else if(vest) {
        ${vestOptics}
      } else if(work) {
        ${shirtFinish}
      } else if(layerStyle==1.) {
        ${runningFinish}
      } else {
        foldResponse(panel,yarnLoad,clothFlex,.79,1.,clothSlope,fabric);
        ${zipFinish}
      }
      float aa=clamp(.6*fwidth(hem),.00032,.0036);
      float trim=gl_FrontFacing ? 1.-smoothstep(.003-aa,.003+aa,abs(hem-.012)) : 0.;
      diffuseColor.rgb=mix(fabric,vec3(.86,.83,.73),trim*(work ? .046 : .69));`)
      .replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+finishYarn.z,.19,1.);`)
      .replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
      // Transport the smooth normal through the additional cloth displacement.
      vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
      vec3 axis=cross(dx,dy);
      axis*=inversesqrt(max(1.e-24,dot(axis,axis)));
      normal=normalize(mix(normal,axis,1.-smoothstep(.13,.54,dot(axis,normal))));
      vec3 u=cross(dy,normal),v=cross(normal,dx);
      float det=dot(dx,u);
      vec3 slope=(dot(normal,dFdx(shiftView))+dFdx(finishYarn.y))*u+(dot(normal,dFdy(shiftView))+dFdy(finishYarn.y))*v;
      slope+=clothSlope.x*u+clothSlope.y*v;
      vec3 shift=sign(det)*slope/max(abs(det),1.e-9);
      normal=normalize(normal-shift/max(1.,length(shift)*1.65));`);
    printing.shader(shader,"materialPanel.xy","vest ? 0. : (1.-trim)*(layerStyle==2. ? smoothstep(.005,.019,x) : 1.)");
  };
  const shell=new T.SkinnedMesh(geometry,material);
  shell.name=kind===1 ? "Shorts" : "Jacket";
  shell.frustumCulled=false;
  shell.bind(suit.skeleton,suit.bindMatrix);
  suit.parent!.add(shell);
  let fasteners:ReturnType<typeof shirtButtons>|undefined;
  let facing:ReturnType<typeof jacketFacing>|undefined;
  const local=["position","skinIndex","skinWeight"] as const;
  let graded:T.BufferAttribute[]|undefined;
  let foldBand:ReturnType<typeof zipBend>|undefined;
  let inseam:ReturnType<typeof innerShorts>|undefined;
  const armhole=kind===2 ? gussetNormals(shell,{rest:relaxed,delta:movement}) : undefined;
  function move(crowd=false) {
    if(!shell.visible || !garment) return;
    for(const [id,m] of matrices) m.multiplyMatrices(suit.bindMatrixInverse,suit.skeleton.bones[id]!.matrixWorld)
      .multiply(suit.skeleton.boneInverses[id]!).multiply(suit.bindMatrix);
    surface.offsets(garment.fit(transform,travel.value,field.wind,crowd),movement);
    foldBand?.();
    inseam?.(movement);
    armhole?.move();
    fasteners?.move();
    facing?.move();
  }
  function apply(visible:boolean,roughness:number,pattern:number,under?:T.BufferAttribute,body?:T.BufferGeometry,band?:T.BufferGeometry) {
    cut.value=pattern;
    material.roughness=roughness;
    grain.set(weave.value);
    solid.value=clothCoverage(weave.value);
    material.metalness=weave.value===35 ? .87 : weave.value===26 ? .62 : 0;
    const cloth=fabrics[weave.value]!;
    flex.value=.612+.392*cloth.flex;
    material.sheen=cloth.sheen;
    material.sheenRoughness=cloth.sheenRoughness;
    material.sheenColor.copy(tint).lerp(new T.Color(0xfff4e5),.31);
    shell.visible=visible;
    foldBand=undefined;
    // Both the outer shirt and the zip top need one continuous
    // opening over the fitted tee, without a second legging edge.
    const shirt=!!band && (pattern===3 || pattern===5);
    const wrap=visible && kind===2 && (pattern===1 || shirt);
    wrapped.value=Number(wrap);
    if(graded && !wrap)
      for(const name of local) geometry.setAttribute(name,suit.geometry.getAttribute(name));
    if(facing) facing.mesh.visible=wrap;
    if(!visible) {fasteners?.apply(0);return;}
    assign();
    movement.array.fill(0);
    garment=tailor(surface.base,kind===1,response.value.x,response.value.y,
      kind===1 && pattern>=3,kind===2 && pattern===1,kind===2 && pattern===4);
    surface.offsets(garment.cut,offset);
    geometry.setAttribute("binding",suit.geometry.getAttribute("binding"));
    inseam=kind===1 && pattern===1 ? innerShorts(geometry,offset) : undefined;
    if(wrap) {
      graded??=local.map(name=>(suit.geometry.getAttribute(name) as T.BufferAttribute).clone());
      local.forEach((name,i)=>{
        const attribute=graded![i]!;
        attribute.array.set(suit.geometry.getAttribute(name).array);
        geometry.setAttribute(name,attribute);
      });
      trackBand(geometry,offset,under,band,shirt);
      bindWaist(geometry,body??suit.geometry);
      foldBand=zipBend(shell,{roll:field.roll.value,hinge:field.hinge,world:shell.matrixWorld},band);
    }
    // Recompute lighting on the relaxed surface without writing into the
    // backing mesh. Bind positions remain the pattern coordinates.
    const base=geometry.getAttribute("position");
    for(let i=0;i<base.count;i++) relaxed.setXYZ(i,base.getX(i)+offset.getX(i),
      base.getY(i)+offset.getY(i),base.getZ(i)+offset.getZ(i));
    charts??=panelCharts(geometry);
    charts(relaxed);
    geometry.setAttribute("position",relaxed);
    surface.normals(geometry);
    geometry.setAttribute("position",base);
    if(wrap) {
      facing??=jacketFacing(shell,field);
      facing.fit(tint);
    }
    if(kind===2 && (pattern===3 || pattern===5)) {
      fasteners??=shirtButtons(shell,relaxed,movement,shader=>contourShader(shader,field));
    }
    armhole?.fit(true);
    fasteners?.apply(pattern);
  }
  return {apply,move,relaxed,movement,
    print(p:Profile) {
      lowerColor.value=Number(kind===1 && !!p.bottomPalette);
      printing.set(p);
    },
  };
}

// Hair cards overlap in space. Classify whole connected cards by whether
// they descend past the nape instead of cutting across the scalp.
export function tailMask(geometry:T.BufferGeometry) {
  const p=geometry.getAttribute("position"),ix=geometry.index!;
  const roots=Uint32Array.from({length:p.count},(_,i)=>i);
  function find(i:number):number {
    while(roots[i]!==i) {
      roots[i]=roots[roots[i]!]!;
      i=roots[i]!;
    }
    return i;
  }
  for(let i=0;i<ix.count;i+=3) {
    const first=find(ix.getX(i));
    roots[find(ix.getX(i+1))]=first;
    roots[find(ix.getX(i+2))]=first;
  }
  const mask=new Uint8Array(p.count);
  for(let i=0;i<p.count;i++) if(p.getY(i)<1.525) mask[find(i)]=1;
  return new T.BufferAttribute(Float32Array.from(roots,(_,i)=>mask[find(i)]!),1);
}

export function hairPiece(model:T.Object3D) {
  const head=model.getObjectByName("Head")!;
  const root=new T.Group();
  root.position.set(0,1.707,-.077);
  root.updateMatrix();
  root.applyMatrix4(head.matrixWorld.clone().invert());
  head.add(root);
  const plait:T.BufferGeometry[]=[];
  const material=new T.MeshStandardMaterial({roughness:.69});
  material.onBeforeCompile=shader=>{
    shader.vertexShader="varying vec2 fiberUV;\n"+shader.vertexShader.replace("#include <begin_vertex>",
      "#include <begin_vertex>\nfiberUV=uv;");
    shader.fragmentShader="varying vec2 fiberUV;\n"+shader.fragmentShader.replace("#include <color_fragment>",`#include <color_fragment>
      float band=fiberUV.y*115.+fiberUV.x*32.;
      float light=sin(band)+.45*sin(band*2.8);
      diffuseColor.rgb*=.84+.22*light*(1.-smoothstep(.7,3.,fwidth(band)));`);
  };
  const variants=[new T.Group(),new T.Group()];
  root.add(...variants);
  const clasp=new T.Mesh(new T.SphereGeometry(.026,24,16),new T.MeshStandardMaterial({color:0x382820}));
  clasp.scale.set(1,.53,1);
  clasp.position.set(0,-.006,-.006);
  variants[0]!.add(clasp);
  for(let strand=0;strand<3;strand++) {
    for(const [i,group] of variants.entries()) {
      const points=Array.from({length:121},(_,k)=>{
        const u=k/120;
        const angle=u*Math.PI*(i ? 5 : 7)+strand*2*Math.PI/3;
        const radius=i ? .043*Math.sin(Math.PI*u)**.6 : .021*(1-.61*u);
        return i ? new T.Vector3(radius*Math.sin(angle),radius*Math.cos(angle)-.015,-.086*u)
          : new T.Vector3(radius*Math.sin(angle),-.316*u,-.047*Math.sin(Math.PI*u*.67)+radius*.52*Math.sin(2*angle));
      });
      const curve=new T.CatmullRomCurve3(points);
      const geometry=new T.TubeGeometry(curve,116,i ? .017 : .012,12,false);
      if(!i) {
        const pos=geometry.getAttribute("position");
        for(let j=0;j<pos.count;j++) {
          const u=geometry.getAttribute("uv").getX(j);
          const center=curve.getPointAt(u);
          const v=new T.Vector3().fromBufferAttribute(pos,j).lerp(center,.53*u);
          pos.setXYZ(j,v.x,v.y,v.z);
        }
        geometry.computeVertexNormals();
        plait.push(geometry);
        continue;
      }
      const piece=new T.Mesh(geometry,material);
      piece.frustumCulled=false;
      group.add(piece);
    }
  }
  // Express the high plait in the same bind frame as the low braid.
  // The clasp remains on the rigid tie while the three locks bend together.
  const braid=mergeGeometries(plait);
  const origin=new T.Vector3(0,1.707,-.077);
  braid.translate(origin.x,origin.y,origin.z);
  const layer=new T.Mesh(braid,material);
  layer.position.copy(origin).negate();
  layer.frustumCulled=false;
  variants[0]!.add(layer);
  const p=braid.getAttribute("position"),source=p.clone();
  return {
    braid,
    apply(style:number,length:number,color:number) {
      variants.forEach((group,i)=>group.visible=style===i+1);
      if(style===1) {
        for(let j=0;j<p.count;j++) {
          const y=origin.y+(source.getY(j)-origin.y)*(1-.225*length);
          p.setXYZ(j,source.getX(j),y,source.getZ(j));
        }
        p.needsUpdate=true;
        braid.computeVertexNormals();
      }
      variants[1]!.scale.setScalar(1-.1*length);
      material.color.setHex(color).multiplyScalar(.26);
    },
  };
}
