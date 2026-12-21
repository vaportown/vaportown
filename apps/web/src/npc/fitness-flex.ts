import { trapeziusGLSL } from "./fitness-trapezius";
import { deltoidGLSL } from "./fitness-deltoid";
import { axillaryTravel } from "./fitness-axillary-fold";
import { forearmFlex } from "./fitness-muscle-arm";
import { pectoralMotion, pectoralGLSL } from "./fitness-muscle-girdle";
import { respirationGLSL, type respirationField } from "./fitness-kinetic-breath";
import { tissueGLSL, type tissueSurface } from "./fitness-tissue-field";
import * as T from "three";
import { bladeMotion, bladeGLSL } from "./fitness-scapula";
import { adiposity, strengths } from "./fitness-physique";
import { fittedTop } from "./fitness-underwear";
import { patterns } from "./fitness-patterns";
import type { Profile } from "./roster";
import type { garmentSurface } from "./fitness-surface";

const smooth=T.MathUtils.smoothstep;
const bell=(u:number)=>Math.exp(-u*u);

// Each morph has a stationary boundary. Subtracting oriented volumes
// therefore cancels its missing end caps. Project the residual onto a
// smooth normal field over the muscle belly, once in the bind pose.
export function preserveFlex(geometry:T.BufferGeometry,rest:T.BufferAttribute|T.InterleavedBufferAttribute,
  posed:T.BufferAttribute|T.InterleavedBufferAttribute,delta:T.BufferAttribute,
  normal:T.BufferAttribute|T.InterleavedBufferAttribute,gate:Float32Array) {
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),n=new T.Vector3();
  const index=geometry.index!;
  let residual=0,slope=0;
  for(let t=0;t<index.count;t+=3) {
    const i=index.getX(t),j=index.getX(t+1),k=index.getX(t+2);
    if(!gate[i] && !gate[j] && !gate[k]) continue;
    a.fromBufferAttribute(rest,i);
    b.fromBufferAttribute(rest,j).sub(a).cross(c.fromBufferAttribute(rest,k).sub(a));
    residual-=b.dot(a);
    a.fromBufferAttribute(posed,i);
    b.fromBufferAttribute(posed,j).sub(a).cross(c.fromBufferAttribute(posed,k).sub(a));
    residual+=b.dot(a);
    for(const h of [i,j,k]) slope+=gate[h]!*n.fromBufferAttribute(normal,h).dot(b);
  }
  if(Math.abs(slope)<1e-8) return;
  const distance=T.MathUtils.clamp(-residual/slope,-.002,.002);
  for(let i=0;i<gate.length;i++) if(gate[i]) {
    n.fromBufferAttribute(normal,i).multiplyScalar(distance*gate[i]!);
    a.fromBufferAttribute(delta,i).add(n);
    delta.setXYZ(i,a.x,a.y,a.z);
    a.fromBufferAttribute(posed,i).add(n);
    posed.setXYZ(i,a.x,a.y,a.z);
  }
}

// Pose-space displacement of the visible upper arm. Shorten the front
// muscle belly toward the shoulder, widen it across the middle, and taper
// it into the tendon. The back elongates. These are artistic amplitudes.
function bendShape(surface:ReturnType<typeof garmentSurface>,skin:T.SkinnedMesh) {
  const g=surface.geometry,rest=g.getAttribute("headRest");
  const geometry=new T.BufferGeometry().setIndex(g.index);
  geometry.setAttribute("position",rest);
  surface.normals(geometry);
  const normal=geometry.getAttribute("normal").clone();
  const positions:T.BufferAttribute[]=[],normals:T.BufferAttribute[]=[];
  const q=new T.Vector3(),delta=new T.Vector3();
  const {bones,boneInverses}=skin.skeleton;
  function joint(name:string) {
    const i=bones.findIndex(b=>b.name===name);
    return new T.Vector3().setFromMatrixPosition(boneInverses[i]!.clone().invert());
  }
  const arms=["Left","Right"].map((side,k)=>{
    const start=joint(side+"Arm"),elbow=joint(side+"ForeArm");
    const axis=elbow.clone().sub(start).normalize();
    const out=new T.Vector3(0,0,1).cross(axis).normalize();
    const front=axis.clone().cross(out);
    const span=elbow.distanceTo(start);
    const p=new T.Float32BufferAttribute(new Float32Array(rest.count*3),3);
    const posed=rest.clone(),carrier=new Float32Array(rest.count);
    for(let i=0;i<rest.count;i++) {
      q.fromBufferAttribute(rest,i).sub(start);
      const along=q.dot(axis)/span,outer=q.dot(out),z=q.dot(front);
      if(along<.27 || along>1.09 || outer*outer+z*z>.01) continue;
      const face=smooth(z,-.012,.032);
      const gate=(1-smooth(Math.hypot(outer,z),.052,.069))*smooth(along,.27,.43)*(1-smooth(along,.86,1.09));
      carrier[i]=gate;
      // The deep part of the distal belly shortens less than the
      // midportion (PMID 12015351). Integrate a smooth central strain
      // profile and let the tendon translate through the elbow crease.
      const peak=bell((along-.535)/.241),distal=bell((along-.852)/.169);
      const shorten=-.038*span*Math.tanh(5.7*(along-.521));
      const bulge=.0106*peak-.0045*distal;
      const extensor=.0038*bell((along-.67)/.26)-.0021*bell((along-.908)/.147);
      delta.copy(front).multiplyScalar(T.MathUtils.lerp(extensor,bulge,face))
        .addScaledVector(axis,face*shorten)
        .addScaledVector(out,outer*(.059*peak-.064*distal)*(.4+.6*face))
        .multiplyScalar(gate);
      p.setXYZ(i,delta.x,delta.y,delta.z);
      q.fromBufferAttribute(rest,i).add(delta);
      posed.setXYZ(i,q.x,q.y,q.z);
    }
    for(let i=0;i<rest.count;i++) {
      const load=forearmFlex(rest.getX(i),rest.getY(i),rest.getZ(i),k ? -1 : 1,delta);
      if(!load) continue;
      carrier[i]=Math.max(carrier[i]!,load);
      delta.add(q.fromBufferAttribute(p,i));
      p.setXYZ(i,delta.x,delta.y,delta.z);
      q.fromBufferAttribute(rest,i).add(delta);
      posed.setXYZ(i,q.x,q.y,q.z);
    }
    preserveFlex(g,rest,posed,p,normal,carrier);
    // Use the same welds and normals as the rest surface. The renderer
    // applies relative positions and normals before the bone transforms.
    geometry.setAttribute("position",posed);
    surface.normals(geometry);
    const n=geometry.getAttribute("normal").clone() as T.BufferAttribute;
    for(let i=0;i<n.count;i++) n.setXYZ(i,n.getX(i)-normal.getX(i),n.getY(i)-normal.getY(i),n.getZ(i)-normal.getZ(i));
    positions.push(p);
    normals.push(n);
    return {k,shoulder:bones.find(b=>b.name===side+"Arm")!,elbow:bones.find(b=>b.name===side+"ForeArm")!,
      hand:bones.find(b=>b.name===side+"Hand")!};
  });
  g.morphAttributes.position=positions;
  g.morphAttributes.normal=normals;
  g.morphTargetsRelative=true;
  return arms;
}

export function elbowFlex(surface:ReturnType<typeof garmentSurface>,skin:T.SkinnedMesh) {
  const joints=bendShape(surface,skin);
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
  let strength=0;
  return {
    fit(p:Profile) {
      const top=patterns(p).top;
      const bare=p.surface || fittedTop(p.top) || top?.cut==="dress" || p.top===10;
      const short=(!top && !p.sleeves) || top?.cut==="tee";
      const fabric=bare ? 1 : short ? .52 : .13;
      strength=fabric*(.38+.69*strengths(p).biceps)*(1-.5*adiposity(p));
      return bare || short ? 1 : 0;
    },
    move(mesh:T.SkinnedMesh) {
      for(const {k,shoulder,elbow,hand} of joints) {
        b.setFromMatrixPosition(elbow.matrixWorld);
        a.setFromMatrixPosition(shoulder.matrixWorld).sub(b);
        c.setFromMatrixPosition(hand.matrixWorld).sub(b);
        const bend=Math.PI-a.angleTo(c);
        mesh.morphTargetInfluences![k]=strength*smooth(bend,.16,2.04);
      }
    },
  };
}

// Carry the deltoid with the arm and the blade with the rib cage. Distinguish
// a forward reach from abduction in the current thorax frame. Removing the
// model transform keeps stature, display rotation and camera out of the fit.
export function shoulderSlide(model:T.Object3D) {
  const mesh=model.getObjectsByProperty("isSkinnedMesh",true)[0] as T.SkinnedMesh;
  const {bones,boneInverses}=mesh.skeleton;
  const joint=(name:string)=>bones.findIndex(b=>b.name===name);
  const chest=joint("Spine2");
  const shoulders=["Left","Right"].map((side,i)=>({
    root:joint(side+"Shoulder"),blade:new T.Vector4(1,0,0,.57),
    top:joint(side+"Arm"),end:joint(side+"ForeArm"),side:i===0 ? 1 : -1,
    slide:new T.Vector3(),radial:new T.Vector3(),axis:new T.Vector3(),drive:new T.Vector3(),
  }));
  const pectoral=pectoralMotion(),spine=new T.Matrix4(),collar=new T.Matrix4();
  let relief=.57;
  const bladeAxis={value:shoulders.map(a=>a.blade)};
  const direction={value:shoulders.map(a=>a.slide)};
  const radial={value:shoulders.map(a=>a.radial)};
  const shaft={value:shoulders.map(a=>a.axis)};
  const drive={value:shoulders.map(a=>a.drive)};
  const frame={value:new T.Matrix3()};
  const inverse=new T.Matrix4(),pose=new T.Matrix4();
  const across=new T.Vector3(),up=new T.Vector3(),front=new T.Vector3(),d=new T.Vector3(),q=new T.Vector3();
  const relative=(i:number)=>pose.multiplyMatrices(inverse,bones[i]!.matrixWorld).multiply(boneInverses[i]!);
  return {
    direction,radial,shaft,drive,frame,bladeAxis,folds:pectoral.folds,drift:pectoral.drift,pecSample:pectoral.sample,
    fit(p:Profile,body?:T.SkinnedMesh,skin?:T.SkinnedMesh,arm?:T.SkinnedMesh) {
      pectoral.fit(p,body,skin,arm);
      relief=(.49+.64*strengths(p).back+.11*p.definition)*(1-.67*adiposity(p));
    },
    update() {
      inverse.copy(mesh.matrixWorld).invert();
      frame.value.setFromMatrix4(spine.copy(relative(chest)));
      frame.value.extractBasis(across,up,front);
      pectoral.refresh(relative,across,up,front);
      shoulders.forEach(({root,top,end,side,slide,drive,radial,axis,blade})=>{
        d.setFromMatrixPosition(bones[end]!.matrixWorld).sub(q.setFromMatrixPosition(bones[top]!.matrixWorld))
          .transformDirection(inverse);
        axis.copy(d);
        const vertical=T.MathUtils.clamp(d.dot(up),-1,1);
        const angle=Math.acos(-vertical);
        const lateral=smooth(side*d.dot(across),.15,.65);
        const reach=smooth(d.dot(front),.08,.91);
        const lift=smooth(vertical,-.45,.64);
        slide.copy(across).multiplyScalar(-side*.029*lift*(.63+.37*lateral));
        // Bind-space upper arm points along (±.669,-.743,0).
        collar.copy(relative(root));
        const arm=relative(top);
        radial.set(side*.743,.669,0).transformDirection(arm);
        pectoral.move(side,spine,collar,arm,up,across,d.dot(front),relative,reach);
        drive.set(smooth(angle,.33,2.47),reach,smooth(angle,.44,1.96));
        d.setFromMatrixPosition(bones[top]!.matrixWorld).sub(q.setFromMatrixPosition(bones[root]!.matrixWorld))
          .transformDirection(inverse);
        const yaw=Math.atan2(d.dot(front),side*d.dot(across));
        bladeMotion(blade,yaw,reach,drive.x,relief);
      });
    },
  };
}

type BodyMotion={breath:ReturnType<typeof respirationField>;shoulders:ReturnType<typeof shoulderSlide>;study:{value:number};tissue:{surface:ReturnType<typeof tissueSurface>}};

// Sample the same continuous vector field on the skin, the fitted lining,
// and every layer. Rest coordinates keep a patch attached while it swings.
// The map measures the length of this displacement alone, in studio mm.
export function slideShader(shader:T.WebGLProgramParametersWithUniforms,field:BodyMotion,free?:{value:number},legs=false) {
  shader.uniforms.ribTravel=field.breath;
  shader.uniforms.inward=field.shoulders.direction;
  shader.uniforms.torsoFrame=field.shoulders.frame;
  shader.uniforms.capAxis=field.shoulders.radial;
  shader.uniforms.armAxis=field.shoulders.shaft;
  shader.uniforms.bladeDrive=field.shoulders.drive;
  shader.uniforms.pecDrift=field.shoulders.drift;
  shader.uniforms.pecResponse=field.shoulders.folds;
  shader.uniforms.bladeAxis=field.shoulders.bladeAxis;
  shader.uniforms.study=field.study;
  if(free) shader.uniforms.freeHem=free;
  const {centers,local,rotation,tensors}=field.tissue.surface;
  shader.uniforms.tissueMetric={value:tensors};
  shader.uniforms.tissueCenter={value:centers};
  shader.uniforms.tissueLocal={value:local};
  shader.uniforms.tissueRotation={value:rotation};
  shader.vertexShader=`${legs ? "" : "attribute vec3 armFold;"}
    uniform vec3 inward[2];
    varying vec3 slideView;
    varying float travelMM;
    ${free ? "uniform float freeHem;" : ""}
    float responseFalloff(float x) { return exp(-x*x); }
    uniform mat3 torsoFrame;
    uniform vec3 capAxis[2],bladeDrive[2],armAxis[2];
    float shoulderPatch(vec3 d) { return exp(-dot(d,d)); }
    ${bladeGLSL}
    ${pectoralGLSL}
    ${deltoidGLSL}
    vec3 shoulderShift(vec3 p) {
      float x=abs(p.x),h=p.y,side=sign(p.x);
      if(h<1.125 || h>1.534 || x<.012 || x>.381) return vec3(0.);
      int i=p.x>0.?0:1;
      vec3 drive=bladeDrive[i];
      vec4 response=pecResponse[i];
      float lift=drive.x,reach=drive.y;
      ${axillaryTravel}
      float flank=1.-.58*smoothstep(.058,.146,abs(p.z-.023));
      vec3 base=inward[i]*axis*sidewall*flank;
      // Restore the lost outer radius where the rotating cap narrows
      // into its insertion. The middle tapers to leave a curved ridge.
      vec2 d=vec2(x-.181,h-1.4);
      float along=dot(d,vec2(.669,-.743));
      float rad=dot(d,vec2(.743,.669));
      vec3 outer=armContour(p,i,along,rad);
      // The anterior and posterior folds run from the chest and back
      // toward the arm at different heights. Leave a hollow between them.
      float pec=shoulderPatch(vec3((x-.157)/.065,(h-1.30-.76*(x-.131))/.025,(p.z-.076)/.052));
      float lat=shoulderPatch(vec3((x-.157)/.051,(h-1.271-.9*(x-.119))/.036,(p.z+.039)/.051));
      float hollow=drive.z*shoulderPatch(vec3((x-.18)/.029,(h-1.321)/.03,(p.z-.015)/.042));
      vec3 q=vec3(.0026*pec+.0031*lat,.0046*pec+.0056*lat,.0061*pec-.0047*lat)*lift;
      q+=vec3(.0043,-.0036,-.0013)*hollow;
      if(p.z<.008 && x<.255) q+=bladeShift(vec3(x,h,p.z),bladeAxis[i],lift);
      ${trapeziusGLSL}
      // The chest and upper arm pull in different directions across
      // the front lip of the axilla. Spread the turn over a diagonal
      // strip. Preserve the closed fold during a loaded forward reach.
      float lip=(x-.1805-.84*(h-1.35)+.23*(p.z-.095))/.021;
      float roundness=shoulderPatch(vec3(lip,(h-1.35)/.049,(p.z-.094)/.047));
      float raised=lift*smoothstep(.48,.97,drive.z)*(1.-.79*reach);
      q+=raised*roundness*(vec3(-.00168,-.00148,-.00378)+lip*vec3(.0012,-.00053,-.00094));
      // At high abduction the rear deltoid rotates over the scapula.
      // Spread that turn along the humeral shaft, with opposite shear
      // at the proximal and distal edges of the muscle belly.
      float crown=(along-.043-.23*(rad-.06))/.034;
      float rear=smoothstep(.016,.054,rad)*responseFalloff(crown)*responseFalloff((p.z+.003)/.069);
      q+=raised*rear*(vec3(.006,.00226,-.00161)+crown*vec3(-.00116,.005,-.005));
      q+=pectoralFold(vec3(x,h,p.z),response,pecDrift[i]);
      if(pecDrift[i].z>0.) q+=pecDrift[i].z*axillarySlide(vec3(x,h,p.z));
      q.x*=side;
      float gate=smoothstep(.012,.058,x)*(1.-smoothstep(.32,.381,x))
        *smoothstep(1.125,1.196,h)*(1.-smoothstep(1.473,1.534,h));
      return base+gate*(outer+torsoFrame*q);
    }
    ${respirationGLSL}
    ${tissueGLSL}
    `+shader.vertexShader.replace("#include <skinning_vertex>",`
    vec3 expansion=ribShift(${free ? "cutPosition" : "position"});
    transformed+=expansion;
    #include <skinning_vertex>
    vec3 secondaryShift=tissueShift(${free ? "cutPosition" : "position"});
    ${free ? "secondaryShift*=mix(1.,smoothstep(.72,.928,cutPosition.y),freeHem);" : ""}
    transformed+=secondaryShift;
    slideView=mat3(modelViewMatrix)*secondaryShift;
    travelMM=position.y>1.48 ? -1. : 1000.*length(slideView);
    vec3 shoulderOffset=shoulderShift(position);
    vec3 shift=shoulderOffset${legs ? "" : "+armFold"};
    transformed+=shift;
    // Joint lighting already transports the arm normal through the
    // shoulder. Preserve the slope of pressure folds and breathing.
    vec3 remaining=shift+torsoFrame*expansion;
    #ifdef ARM_NORMAL_DERIVATIVE
      remaining-=shoulderSlope*shoulderOffset;
    #endif
    slideView+=mat3(modelViewMatrix)*remaining;
    ${legs ? "slideView+=mat3(modelViewMatrix)*(mat3(skinMatrix)*limbDelta+hipOffset);" : ""}`);
  shader.fragmentShader=`varying vec3 slideView;
    varying float travelMM;
    uniform float study;
    vec3 surfaceMap(float mm) {
      vec3 cool=mix(vec3(.026,.08,.24),vec3(.035,.52,.52),smoothstep(0.,6.,mm));
      return mix(cool,vec3(1.,.55,.04),smoothstep(6.,18.,mm));
    }
    `+shader.fragmentShader.replace("#include <opaque_fragment>",`
    if(study>.5 && travelMM>=0.) outgoingLight=surfaceMap(travelMM)*(.48+.52*abs(normal.z));
    #include <opaque_fragment>`).replace(
    "#include <normal_fragment_maps>",`#include <normal_fragment_maps>
    {
      vec3 a=dFdx(-vViewPosition),b=dFdy(-vViewPosition);
      vec3 s=cross(b,normal),t=cross(normal,a);
      float area=dot(s,a);
      vec3 offset=dot(normal,dFdx(slideView))*s+dot(normal,dFdy(slideView))*t;
      normal=normalize(normal-sign(area)*offset/max(abs(area),2.*length(offset)+1.e-10));
    }`);
}
