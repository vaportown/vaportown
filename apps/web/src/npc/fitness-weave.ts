import { clothCoverage, fabricSurface } from "./fitness-cloth-design";
import { clothPrint } from "./fitness-cloth-print";
import { firstCutBottom, firstCutTop } from "./fitness-cut-book";
import { getFabricIndex } from "./fitness-fabric-presets";
import { trimFinish } from "./fitness-cut-trim";
import { sweaterFinish } from "./fitness-sew-sweater";
import { shellLoads, panelRelief } from "./fitness-sew-stress";
import { pressFinish } from "./fitness-sew-trouser";
import { weltGrade } from "./fitness-sew-welts";
import { poloFinish } from "./fitness-sew-polo";
import { poplinChart, poplinFinish, poplinPoint } from "./fitness-sew-poplin";
import { foldResponse } from "./fitness-fabric-tailoring";
import { clothLoad } from "./fitness-fabric-load";
import { printFinish } from "./fitness-fabric-print";
import { dressFinish } from "./fitness-sew-bodice";
import { coatDye, fieldFinish } from "./fitness-sew-field";
import { suiting, suitFinish, tailoredLight } from "./fitness-sew-canvas";
import { closureFinish } from "./fitness-sew-buttons";
import { panelCharts } from "./fitness-sew-charts";
import { clothGrain, fabricMoment } from "./fitness-fabric-grain";
import { fiberFrame } from "./fitness-light";
import { BufferAttribute, Color, DynamicDrawUsage, Vector3, Vector4, type BufferGeometry, type SkinnedMesh, type Skeleton, type MeshPhysicalMaterial, type WebGLProgramParametersWithUniforms } from "three";
import { fabrics } from "./fitness-motion";
import { garmentMaps } from "./fitness-wardrobe";
import type { Profile } from "./roster";

// Physical coordinates stay on the cut when the garment moves. Sleeves
// and trouser legs replace these trunk coordinates with their own axes.
export function grain(g:BufferGeometry,coat?:number,rig?:Skeleton) {
  const p=g.getAttribute("position"),warp=new Float32Array(p.count*4);
  const axis=new Int8Array(p.count*3);
  for(let i=0;i<p.count;i++) {
    axis[3*i+1]=127;
    warp[4*i]=p.getX(i);
    warp[4*i+1]=p.getZ(i)-.025;
    warp[4*i+2]=1.24-p.getY(i);
  }
  const pieces=panelCharts(g)(p);
  if(coat===6 || coat===7) poplinChart(g,pieces,rig);
  else if(coat!==undefined) suiting(g,pieces,coat);
  g.setAttribute("warpAxis",new BufferAttribute(axis,3,true));
  g.setAttribute("warp",new BufferAttribute(warp,4).setUsage(DynamicDrawUsage));
  g.setAttribute("cutPosition",new BufferAttribute(Float32Array.from(p.array),3));
  return pieces;
}

// Small folds follow local compression on the coarser moving panel.
// Generate the ridges in material coordinates and transport the gradient
// to the shaded surface. Fade the weave at its screen-space Nyquist limit.
// https://www.cs.ubc.ca/labs/imager/tr/2015/CoarseClothWrinkle/
const yarn=`
  varying vec4 warpField;
  varying vec3 clothCourse;
  varying vec3 clothRest,cutShift; varying vec4 materialPanel;
  uniform vec3 tint;
  uniform vec3 tailoring,yarnMoment;
  float yarnPower(vec2 p) {
    return dot(yarnMoment,vec3(p.x*p.x,2.*p.x*p.y,p.y*p.y));
  }
  uniform vec4 buttons[7],weltFrame[3],anchorLoads[2];
  uniform float textile, dye, suppleness, replaceAtlas, sheetFill;

  ${panelRelief}
  vec3 wrinkleNormal(vec3 n,vec3 point,float height,vec2 load) {
    vec3 dx=dFdx(point),dy=dFdy(point);
    vec3 r1=cross(dy,n),r2=cross(n,dx);
    float det=dot(dx,r1);
    vec2 grad=load+vec2(dFdx(height)+dot(n,dFdx(cutShift)),dFdy(height)+dot(n,dFdy(cutShift)));
    vec3 slope=(r1*grad.x+r2*grad.y)*(sign(det)/max(abs(det),.0000000001));
    return normalize(n-slope/max(1.,length(slope)*1.18));
  }
`;
const yarnLight=`
  #ifdef USE_ANISOTROPY
    // The yoke and cuff are turned on the flat piece. The tie blade
    // is cut on the bias and the wrap of the knot crosses the blade.
    vec2 direction=anisotropyV;
    if(silk) direction=piece==8. ? vec2(.61503,.78850) : vec2(.78850,-.61503);
    else if(poplin && (part==2. && clothRest.y>1.34 || part==3. && fabricPoint.y<.054))
      direction=vec2(-direction.y,direction.x);
    vec3 yarnAcross=clothCourse;
    vec3 yarnAlong=faceDirection*cross(normal,yarnAcross);
    // On the crown of a fold the warp can point into the surface.
    // Fade to isotropic reflection where that direction is undefined.
    float alignment=smoothstep(.0025,.0784,dot(yarnAlong,yarnAlong));
    material.anisotropy*=alignment;
    material.anisotropyT=yarnAcross*direction.x+yarnAlong*direction.y;
    material.anisotropyB=yarnAlong*direction.x-yarnAcross*direction.y;
    // Silk and button thread override the cloth response. Evaluate
    // GGX with the actual local roughness and directional spread.
    material.alphaT=mix(pow2(material.roughness),1.,pow2(material.anisotropy));
  #endif
`;

// Each side has its own material program. Keep the needlework for
// sleeves, lapels and buttons out of the trouser fragment, and the
// denim atlas and pressed pleats out of the upper garment.
const lowerFinish=`
  float piece=1.,coatShade=1.,foldHold=1.;
  bool coat=false,lapel=false,silk=false,button=false;
`+pressFinish;
const upperFinish=[poplinFinish,poloFinish,suitFinish,fieldFinish,sweaterFinish].join("\n");
const pigment=(lower:boolean)=>`
  vec2 across=warpField.xy/max(length(warpField.xy),.012);
  float along=warpField.z;
  float theta=atan(across.x,across.y+.00001);
  float stretch=warpField.w;
  float compressed=smoothstep(.005,.26,stretch);
  float ridge=along*(114.+24.*suppleness)+1.8*across.y+.67*sin(30.*along+3.*across.x);
  float bias=.84*sin(5.*theta+.48*ridge)+.43*sin(3.*theta-.35*ridge);
  float pleat=sin(ridge+bias)+.27*sin(2.*ridge+2.*bias+.49);
  float flap=.5+.5*sin(along*54.+across.x*3.09-1.1*across.y);
  float gather=(.15+.85*flap)*compressed*suppleness;
  float cutoff=1.-smoothstep(.006,.020,fwidth(along));
  float ripple=gather*cutoff;
  float valley=clamp(.35-.67*pleat,0.,1.)*ripple;
  float wrinkle=ripple*(.0037*pleat+.0009*sin(ridge*1.54-2.4*across.x));
  float pinched=smoothstep(1.006,1.21,length(warpField.xy));
  float foldAngle=54.*theta+.74*sin(8.*theta+9.*along)+.83*sin(4.*theta-22.*along);
  float visibility=1.-smoothstep(.54,2.46,fwidth(foldAngle));
  float vertical=(.68+.32*flap)*pinched*visibility*suppleness;
  float flute=sin(foldAngle)+.23*cos(2.*foldAngle+.52);
  wrinkle+=.0026*vertical*flute;
  valley+=clamp(-flute,0.,1.)*.73*vertical;
  ${printFinish}
  ${lower ? "" : poplinPoint+coatDye}
  // Keep the atlas dye. Suppress the baked-in ribs on the sweater
  // since its yarn tile supplies lighting at the fitted gauge.
  if(tailoring.z==.25) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.357,.0373,.0373),.83);
  float luminance=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
  float preserve=smoothstep(.40,.79,luminance);
  float weight=dye*(1.-preserve);
  vec3 colorway=tint*pow(vec3(max(.006,luminance)*6.4),vec3(.56));
  diffuseColor.rgb=mix(diffuseColor.rgb,colorway,weight);
  // New cuts share the source's graded panel.
  // Preserve the procedural needlework below but suppress printed
  // flowers, highlights, and stitch normals from the old textile.
  if(replaceAtlas>.5) diffuseColor.rgb=tint*.828;
  diffuseColor.rgb*=1.-.25*valley;

  // Woven UV islands vary in size. Project a millimetre scale onto the
  // cut so that the same mesh gauge can be worn on different sleeves.
  float turns=textile==2. ? 106. : 285.;
  vec2 yarn=fabricPoint*turns;
  float detail=1.-smoothstep(.26,.81,max(fwidth(yarn.x),fwidth(yarn.y)));
  vec2 thread=yarn*6.2831853;
  float relief=sin(thread.y)*cos(thread.x);
  float bump=.000047;
  float roughChange=0.;
  float shadow=1.;
  if(textile==1.) {
    float visible=1.-smoothstep(.19,.44,turns*1.93*fwidth(fabricPoint.y));
    float pick=1.93*thread.y+.43*sin(18.*fabricPoint.x);
    relief=sin(pick)*.117*visible;
    roughChange=.008*cos(pick)*visible;
  } else if(textile==2.) {
    vec2 hole=fract(yarn+vec2(.5*mod(floor(yarn.y),2.),0.))-.5;
    float dist=length(hole*vec2(.97,1.16));
    float aa=min(.21,.5*fwidth(dist))+.003;
    float yarnMask=smoothstep(.266-aa,.266+aa,dist);
    diffuseColor.a*=mix(.765,yarnMask,detail);
    relief=sin(dist*11.-2.83);
    bump=.00034;
    shadow=.89+.11*yarnMask;
  } else if(textile==3.) {
    float viewCos=abs(dot(normalize(vViewPosition),normalize(vNormal)));
    diffuseColor.a*=mix(.73,.39,smoothstep(0.,.875,viewCos))+.065*detail*relief;
    bump=.000012;
  } else if(textile==4.) {
    relief=sin(thread.x+thread.y+.38*cos(thread.y*2.));
    bump=.000066;
  } else if(textile==5.) {
    relief=.42*cos(thread.x+sin(thread.y*.12))+.58*cos(thread.y+.35*sin(thread.x*.07));
    shadow=.93+.07*sin(1.2+thread.x*.36);
    bump=.000094;
  } else if(textile==6.) {
    // The mipmapped ripstop sample carries both reinforcing yarns.
    relief=0.;
    bump=0.;
  } else if(textile==7.) {
    relief=.32*sin(thread.x+.7*thread.y)+.68*cos(thread.y-.85*sin(thread.x));
    bump=.00014;
  }
  vec3 finishYarn=coatSurface(fabricPoint,clothRest,textile,abs(dot(normalize(vViewPosition),normalize(vNormal))));
  diffuseColor.rgb*=finishYarn.x*mix(1.,shadow+.043*relief,detail);
  // A mipmapped height can still alias when it is differentiated
  // over a two-pixel quad. Filter the slope separately from pigment.
  // Project the measured spectrum onto each side of a screen pixel.
  vec2 dx=dFdx(fabricPoint),dy=dFdy(fabricPoint);
  float power=max(yarnPower(dx),yarnPower(dy))*gauge.x*gauge.x;
  float limitYarn=1.-smoothstep(.0144,.1444,power);
  vec2 threadSlope=limitYarn*vec2(dFdx(finishYarn.y),dFdy(finishYarn.y));
  float threadRate=max(length(dx),length(dy));
  if(textile==4.) threadRate=max(threadRate,max(abs(dx.x+dx.y),abs(dy.x+dy.y)));
  bump*=1.-smoothstep(.12,.38,turns*threadRate);
  if(textile>7.5) bump=0.;
  ${lower ? lowerFinish : upperFinish}
  ${dressFinish}
  ${lower ? "" : closureFinish}
  // The coarse panels track the longer waves. The deformed cloth
  // supplies local shear and shortening at the folds between them.
  vec2 loadSlope=threadSlope;
  vec4 strain=clothStrain(clothRest,.018);
  float response=tailoring.x*foldHold*(1.-.63*ripple)*(1.-.51*vertical);
  if(lapel || silk || button) response=0.;
  else if(piece==5.) response*=.46;
  else if(piece==3.) response*=1.27;
  foldResponse(clothRest,strain,suppleness,response,tailoring.y,loadSlope,diffuseColor.rgb);
  bool poplin=tailoring.z>.5;
  float part=poplin ? floor(4.*materialPanel.w+.5) : piece;
  if((poplin || coat) && !button && (part==2. || part==3. || (poplin && part==1.))) {
    float reliefGain=(poplin ? 1.14 : 1.52)*tailoring.x*suppleness;
    panelRelief(clothRest,strain,reliefGain,poplin,part==3.,loadSlope,diffuseColor.rgb);
  }
  if(textile>17.5 && !button && !silk && materialPanel.z> -1.5)
    diffuseColor.a*=sheetAlpha(fabricPoint,textile,sheetFill,dot(normalize(vViewPosition),normalize(vNormal)));
  if(diffuseColor.a<.015) discard;
`;

export function fabricFinish(material:MeshPhysicalMaterial,tint:Color,lower=false) {
  const layer=lower ? "bottom" : "top";
  const trim=trimFinish(lower),grain=clothGrain(),printing=clothPrint(layer);
  const replaceAtlas={value:0},sheetFill={value:1};
  const tailoring={value:new Vector3(1,lower ? -1 : 1,0)};
  const buttons={value:Array.from({length:7},()=>new Vector4(0,0,0,0))};
  const anchorLoads={value:[new Vector4(),new Vector4()]};
  let loaded:(()=>void)|undefined;
  const weltFrame={value:Array.from({length:3},()=>new Vector4(0,0,0,0))};
  const yarnMoment={value:new Vector3()};
  const proxy={value:0},textile={value:0},dye={value:0},suppleness={value:1};
  return {
    load() {loaded?.();},
    mounts(g:BufferGeometry,mesh?:SkinnedMesh,poplin=false) {
      loaded=mesh ? shellLoads(mesh,g,poplin,anchorLoads.value) : undefined;
      const rows=weltGrade(g);
      for(const [i,v] of weltFrame.value.entries()) {
        if(rows) v.copy(rows[i]!);
        else v.setScalar(0);
      }
      for(const v of buttons.value) v.setScalar(0);
      return buttons.value;
    },
    shader(shader:WebGLProgramParametersWithUniforms) {
      clothLoad(shader);
      garmentMaps(shader);
      grain.shader(shader);
      Object.assign(shader.uniforms,{replaceAtlas,sheetFill,buttons,weltFrame,anchorLoads,tailoring,proxy,textile,yarnMoment,dye,tint:{value:tint},suppleness});
      shader.vertexShader="uniform float proxy; attribute vec4 warp; attribute vec3 cutPosition,warpAxis; varying vec3 clothCourse; attribute vec4 panelCut; varying vec4 warpField; varying vec3 clothRest,cutShift; varying vec4 materialPanel;\n"+shader.vertexShader.replace(
        "#include <begin_vertex>","#include <begin_vertex>\nwarpField=warp; clothRest=cutPosition; materialPanel=panelCut;")
        .replace("#include <skinning_vertex>",`#include <skinning_vertex>
          // Carry the yarn crossing on the articulated sleeve, in the
          // local tangent plane of the folded surface. Differentiating
          // UV islands per triangle leaves glints at each diagonal.
          clothCourse=mat3(modelViewMatrix)*mat3(skinMatrix)*cross(warpAxis,normal);
          // In group views, transport the smooth normal of the cut
          // through the actual displacement in view space.
          cutShift=proxy*mat3(modelViewMatrix)*mat3(skinMatrix)*(position-cutPosition);`)
        .replace("#include <project_vertex>",`
          // The fitted gusset already has a smooth normal from both
          // sewn panels. Transfer broad muscle motion through the fabric
          // but limit the per-triangle slope of the axillary crease.
          float settle=smoothstep(.117,.163,abs(position.x))*(1.-smoothstep(.25,.37,abs(position.x)));
          settle*=smoothstep(1.135,1.201,position.y)*(1.-smoothstep(1.343,1.434,position.y));
          slideView-=.86*settle*(1.-proxy)*mat3(modelViewMatrix)*shift;
          #include <project_vertex>`);
      shader.fragmentShader=foldResponse+yarn+shader.fragmentShader
        .replace("#include <color_fragment>","#include <color_fragment>"+pigment(lower))
        .replace("#include <metalnessmap_fragment>",`#include <metalnessmap_fragment>
          if(materialPanel.z< -1.5) metalnessFactor=.71;
          if(tailoring.z==.25 || replaceAtlas>.5) roughnessFactor=roughness;
          roughnessFactor=button ? .31 : silk ? .395+.14*finishYarn.z : piece==5. ? .821 : clamp(.63*roughnessFactor+.37*roughness+roughChange*detail+finishYarn.z,.19,1.);`)
        .replace("mapN.xy*=normalScale;","mapN.xy*=normalScale; if(silk) mapN.xy*=.178; if(tailoring.z<-.5) mapN.xy*=.267; if(tailoring.z==.375) mapN.xy*=.46; if(tailoring.z>.5) mapN.xy*=.31*smoothstep(.01,.064,abs(clothRest.x)); if(piece==5.) mapN.xy*=.18; if(button || tailoring.z==.25 || replaceAtlas>.5) mapN=vec3(0.,0.,1.);")
        .replace("#include <opaque_fragment>",`outgoingLight*=coatShade;
          #include <opaque_fragment>`)
        .replace("#include <lights_physical_fragment>",`normal=wrinkleNormal(normal,-vViewPosition,wrinkle+detail*bump*relief,loadSlope);
          // A bent sleeve can turn far enough for the interpolated
          // normal to face away from the viewer. Reconcile it with the
          // visible side of the cloth before evaluating anisotropic GGX.
          vec3 eyeRay=isOrthographic ? vec3(0.,0.,1.) : normalize(vViewPosition);
          vec3 faceAxis=cross(dFdx(vViewPosition),dFdy(vViewPosition));
          faceAxis/=max(1.e-12,length(faceAxis));
          float facing=dot(normal,eyeRay);
          float restore=1.-smoothstep(-.28,.17,facing);
          normal=normalize(mix(normal,faceAxis,restore));
          normal=normalize(normal+eyeRay*max(0.,.018-dot(normal,eyeRay)));
          #include <lights_physical_fragment>
          ${tailoredLight}
          ${yarnLight}
          ${fiberFrame}`);
      printing.shader(shader,"fabricPoint","button || silk || materialPanel.z< -1.5 ? 0. : 1.");
      trim.shader(shader);
    },
    crowd(value:boolean) { proxy.value=Number(value); },
    set(p:Profile,id:number) {
      trim.set(p,id);
      const f=getFabricIndex(p,layer),settings=fabrics[f]!;
      sheetFill.value=clothCoverage(f);
      const fresh=lower ? p.bottom>=firstCutBottom : p.top>=firstCutTop;
      printing.set(p);
      const switched=!lower && id===8 && f!==0 && f!==10 && f!==30;
      replaceAtlas.value=Number(fresh || switched || !!(lower ? p.bottomPrint : p.print));
      const spread=lower ? id===7 ? .81 : .668 : id<4 ? .53 : id===5 ? .52 : id===8 ? .73 : id>=12 ? .601 : .83;
      const belt=id===4 ? -.125 : id===11 ? -.15625 : id===17 ? -.09375 : id===16 ? -.0625 : 0;
      tailoring.value.z=lower ? id<4 ? (id<2 ? -.25 : -.375) : belt :
        id===2 ? .125 : id===4 ? -1 : id===6 ? 1 : id===7 ? 2 : id===8 ? .25 : id===9 ? .375 : 0;
      tailoring.value.x=spread*[1,.78,1.15,1.26][p.ease]!;
      textile.value=f;
      grain.set(f);
      yarnMoment.value.copy(fabricMoment(f));
      const original=lower && p.bottomPalette ? p.bottomPalette===13 : p.palette===12;
      dye.value=replaceAtlas.value ? .952 : original ? 0 : [2,3,6,7].includes(id) ? .69 : .78;
      suppleness.value=.57+.52*settings.flex;
      fabricSurface(material,f,tint,sheetFill.value,dye.value);
    },
  };
}
