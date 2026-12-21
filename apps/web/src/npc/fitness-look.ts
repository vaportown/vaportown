import { costumes } from "./fitness-costume";
import { makeup } from "./fitness-makeup";
import { faceGems } from "./fitness-face-gems";
import { getFabricIndex } from "./fitness-fabric-presets";
import { speaking } from "./fitness-kinetic-dialogue";
import { restingHands } from "./fitness-hand-rest";
import { lapMap, type LapMap } from "./fitness-hand-support";
import type { TransitionTissue } from "./fitness-kinetic-transition";
import { abdominalRelief, sculpt } from "./fitness-abdomen";
import { torsoForm } from "./fitness-muscle-torso";
import { ankleCuff, leggingFit } from "./fitness-muscle-fit";
import { wristProfile } from "./fitness-forearm";
import { armSection } from "./fitness-muscle-arm";
import { shoulderShape } from "./fitness-muscle";
import { portraitMix, scanColor } from "./fitness-portrait";
import { flightModel } from "./fitness-flight";
import { materialImpacts, type Impact } from "./fitness-impact";
import { slideShader } from "./fitness-flex";
import { contactPatches } from "./fitness-contact";
import { trunkLight } from "./fitness-trunk-light";
import { jointGradients, jointLight } from "./fitness-joint-light";
import { jointAngles, jointShader } from "./fitness-joints";
import { kneeSurface } from "./fitness-knees";
import { dermis } from "./fitness-dermis";
import { skinLight } from "./fitness-diffusion";
import { softShadow } from "./fitness-light";
import { inspectCut } from "./fitness-measure";
import { gradeEase } from "./fitness-size";
import { chestSupport, gradeJersey } from "./fitness-chest";
import { elasticContact } from "./fitness-elastic";
import { activewear, fitWaist, supportFit } from "./fitness-activewear";
import { elasticWaist } from "./fitness-sew-belt";
import { actorScale, adiposity, physique } from "./fitness-physique";
import type { FootPlacement } from "./fitness-capture";
import { armContact } from "./fitness-reach";
import { crosswinds } from "./roster";
import { separates, liningShader } from "./fitness-tailor";
import { fittedTop, fittedBottom, dressForm, foundationTop, supportLevel } from "./fitness-underwear";
import { patterns } from "./fitness-patterns";
import { mannequin, type Outfits } from "./fitness-wardrobe";
import { shoeRack } from "./fitness-shoes";
import { backProfile, guidedHair } from "./fitness-tresses";
import { mouthReach, type MouthState } from "./fitness-kinetic-mouth";
import { withActivity } from "./fitness-activity-face";
import { handItems } from "./fitness-activity";
import { posesFor } from "./fitness-inertia";
import { firstCut, hanging, shavedStyle } from "./fitness-hair";
import { fullGroom } from "./fitness-hair-system";
import { lipMarginGLSL, oralContact } from "./fitness-oral";
import { facePerformance } from "./fitness-voice";
import { animateBrows, bindMouth, facialMotion } from "./fitness-expression";
import { browSpread } from "./fitness-brow-hairs";
import { browFibres } from "./fitness-brows";
import { eyelids, eyelashes, rimGLSL } from "./fitness-lids";
import { ocularSurface } from "./fitness-ocular";
import { bindHead, headKey, type Head } from "./fitness-head";
import { shirtCollar } from "./fitness-collar";
import { complexionGLSL, portraitColor, portraitNormals } from "./fitness-complexion";
import { sleeves as makeSleeves } from "./fitness-sleeves";
import { portraitGroom } from "./fitness-groom";
import { neckProfile } from "./fitness-neck-bind";
import { armSurface, garmentSurface, portraitSurface, shoulderCaps, type NeutralSurfaces } from "./fitness-surface";
import { wristMotion } from "./fitness-wrist";
import { toneAt } from "./fitness-cloth-presets";
import { tattoos } from "./fitness-ink";
import { piercings } from "./fitness-piercings";
import { necklaces } from "./fitness-necklace";
import { handJewelry } from "./fitness-jewelry-hands";
import { handSurface } from "./fitness-fingers";
import { anklePigment, ankleWeights, footSurface, shoeLiner } from "./fitness-feet";
import { eyeTrack } from "./fitness-gaze";
import { fabrics, hemTravel } from "./fitness-motion";
import { shades } from "./fitness-shades";
import * as T from "three";
import { finish } from "./studio";
import { sleeveFacing } from "./fitness-sew-facing";
import { gussetNormals } from "./fitness-sew-gusset";
import { bindShortSleeves } from "./fitness-sew-caps";
import { bindJersey, jerseyShader } from "./fitness-fabric-jersey";
import { tuckJersey } from "./fitness-sew-tuck";
import { hipBand, seatJersey, bindContours, contourShader, hairPiece, kneeShift, outerLayer, segmentField, tailMask } from "./fitness-layers";
import { garmentGLSL, hairShell, seams, shapeChannels, trainingMesh, type Training } from "./fitness-body";
import type { Profile } from "./roster";

const skins=[0xffede1,0xc09377,0x704e40,0xfff7f4,0xdea17c,0xc4a079,0x976044,0x604338];
const hairs=[0x362727,0xad6039,0xdeaf75,0x201c1e,0x6c392a,0x654e42,0xa6a39e,0xe4d2b4];
const irises=[0x5b3725,0x6d6541,0x547288,0x34241c,0x616234,0x677678,0x46684e,0x875325];
const smooth=T.MathUtils.smoothstep;
const bell=(x:number,width:number)=>Math.exp(-((x/width)**2));

// Which surface shows each half of the torso and legs. The suit covers a
// half unless the profile wears a sports bra, training singlet, or spandex shorts
// there. The restored body shows exactly the other halves.
export function coverage(p:Pick<Profile,"top"|"bottom">) {
  const {top,bottom,complete}=patterns(p);
  const training=fittedTop(p.top),knit=fittedBottom(p.bottom);
  return {suitTop:!training && !top,suitBottom:!knit && !bottom && !complete,
    jacket:!training && !top && (p.top===1 || p.top>=3),shorts:!complete && !bottom && !knit && (p.bottom===1 || p.bottom>=3)};
}

// Workspace tests can load meshes from a second Three.js installation, so
// check the public type flag instead of the constructor.
// The rig's meshes all use one MeshStandardMaterial each.
const skinned=(node:T.Object3D):node is T.SkinnedMesh<T.BufferGeometry,T.MeshStandardMaterial>=>
  (node as T.SkinnedMesh).isSkinnedMesh===true;

// The vertical centre of the brow at each vertex's horizontal position.
function browCenters(rest:Float32Array) {
  const bins=new Map<number,[number,number]>();
  const bin=(x:number)=>Math.round(x*400);
  for(let i=0;i<rest.length;i+=3) {
    const b=bins.get(bin(rest[i]!))??[0,0];
    bins.set(bin(rest[i]!),[b[0]+rest[i+1]!,b[1]+1]);
  }
  return Float32Array.from({length:rest.length/3},(_,i)=>{
    const [sum,count]=bins.get(bin(rest[i*3]!))!;
    return sum/count;
  });
}

export function bindLook(model:T.Object3D,weights:Uint8Array,training:Training,portrait:Head,outfits?:Outfits,panels?:NeutralSurfaces) {
  const field=bindContours(model);
  const jersey=jerseyShader(field.weave,field.bottomWeave);
  const style={value:0},closure={value:0};
  let tied:ReturnType<typeof guidedHair>|undefined;
  let suitMesh:T.SkinnedMesh|undefined, skinMesh:T.SkinnedMesh|undefined, hairMesh:T.SkinnedMesh|undefined;
  model.traverse(node=>{
    if(!skinned(node)) return;
    if(node.material.name.endsWith(".body")) skinMesh=node;
    if(node.material.name.includes("ponytail")) hairMesh=node;
  });
  if(!skinMesh || !hairMesh) throw Error("Missing skin");
  const folds=jointAngles(skinMesh);
  const ink=tattoos(),powder=makeup();
  const shape=bindHead(portrait,skinMesh.geometry);
  const expression=facialMotion(model,skinMesh,portrait);
  const mouth=oralContact(skinMesh);
  const lids=eyelids(skinMesh);
  const lashes=eyelashes(skinMesh,lids);
  const body=trainingMesh(training,skinMesh);
  ankleWeights(skinMesh,body);
  hipBand(body);
  const form=physique(training);
  const reach=armContact(skinMesh,body);
  const throat=neckProfile(skinMesh.geometry);
  const smoothCaps=shoulderCaps(skinMesh.geometry,body.geometry);
  const joins=seams(body.geometry,skinMesh.geometry);
  const reliefAmount={value:new T.Vector4()},navel={value:new T.Vector4()},tone={value:new T.Vector4()};
  const elastic=field.elastic;
  const uniforms={
    ...lids.uniforms,tension:{value:new T.Vector3()},
    portraitAtlas:{value:portrait.complexions},skinRelief:{value:portrait.relief},
    scanAlbedo:{value:portrait.scanAlbedo},scanSurface:{value:portrait.scanSurface},scanIndex:{value:new T.Vector3()},
    skinRatio:{value:new T.Color()},faceTile:{value:new T.Vector4()},
    freckles:{value:0},stubble:{value:0},shortTemple:{value:0},creases:{value:0},
    lidCurve:{value:new T.Vector2()},browMask:{value:browFibres()},browDetail:{value:new T.Vector2()},pupil:{value:1.82},browTint:{value:new T.Color()},browWidth:{value:1},
    topColor:{value:new T.Color()},bottomColor:{value:new T.Color()},iris:{value:new T.Color()},
    anatomy:{value:0},shod:{value:0},
    topStyle:{value:0},bottomStyle:{value:0},suitTop:{value:1},suitBottom:{value:1},
  };
  const wrists=wristMotion(skinMesh);
  const ocular=ocularSurface(skinMesh,lids,uniforms);
  const sight=eyeTrack(skinMesh);
  const lensPose=new T.Vector3();
  const faceLens=(lens:T.Vector3)=>ocular.move(lensPose.x,lensPose.y,lensPose.z,lens);
  let gaze=0,seed=0,mood=0;
  const eyes:((blink:number,horizontal:number)=>void)[]=[];
  const edits:((p:Profile)=>void)[]=[];
  model.traverse(node=>{
    if(!skinned(node)) return;
    node.frustumCulled=false;
    const name=node.material.name;
    const skin=name.endsWith(".body"), hair=name.includes("ponytail"), suit=name.includes("casualsuit");
    // The imported eye has flat pigment under a transparent shell.
    // Its replacement is fitted to the shaped lids in the skull frame.
    if(name.includes("high-poly")) {
      node.visible=false;
      node.castShadow=false;
      return;
    }
    const restored=node===body;
    if(suit) {
      suitMesh=node;
      hipBand(node);
      segmentField(node.geometry,node.skeleton,true);
      if(weights.length!==node.geometry.getAttribute("position").count*3) throw Error("Unexpected contour table");
      node.geometry.setAttribute("proximity",new T.BufferAttribute(weights,3,true));
      // Fabric wins close depth ties with the restored skin beneath it.
      const m=new T.MeshStandardMaterial({normalMap:node.material.normalMap,normalScale:new T.Vector2(.21,-.21),
        side:T.DoubleSide,roughness:.76,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
      node.material=m;
      m.onBeforeRender=jersey.set;
      m.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,uniforms);
        contourShader(shader,field);
        shader.vertexShader="varying vec3 fitP;\n"+shader.vertexShader.replace("#include <begin_vertex>",
          "#include <begin_vertex>\nfitP=position;");
        shader.fragmentShader=`varying vec3 fitP; uniform vec3 topColor,bottomColor;
          uniform float anatomy,topStyle,bottomStyle,suitTop,suitBottom;\n`+
          shader.fragmentShader.replace("#include <color_fragment>",`#include <color_fragment>
          float h=fitP.y, x=abs(fitP.x);
          if(anatomy>.5 && h<.737) discard;
          float waist=h-1.025+.009*smoothstep(.035,.165,x);
          // Keep the entire tee panel when tucked inside a fitted waistband
          // or hanging over the tights. Exclude the hidden leggings panel.
          bool overlap=bottomStyle<=1. || (bottomStyle==2. && topStyle==0.) || (bottomStyle>=5. && suitTop>.5);
          bool upper=overlap ? h>1.18 || jerseyCut.y<.431 : waist>0.;
          if(upper ? suitTop<.5 : suitBottom<.5) discard;
          vec3 cloth=upper ? topColor : bottomColor;
          // Trim the hems only. Both sides of the overlap meet at the waist.
          float edge=1.;
          if(bottomStyle==1.) {
            float hem=h-.706-.065*x;
            if(hem>0. && !upper) cloth=mix(topColor,bottomColor,.21);
          }
          if(topStyle==1.) {
            float panel=h+abs(x-.12)*.65-1.342;
            if(panel>0.) cloth=bottomColor;
            edge=min(edge,abs(panel));
          }
          if(!upper && waist>-.045) cloth=bottomColor*.74;
          if(anatomy>.5 && h<.755) cloth=mix(bottomColor,topColor,.28);
          if(h<.115 && bottomStyle>1.) cloth*=.72;
          float trim=1.-smoothstep(.001,.003+fwidth(edge),abs(edge-.008));
          diffuseColor.rgb=mix(cloth,vec3(.86,.83,.73),trim*.48);`);
        jersey.shader(shader);
      };
    } else if(restored) {
      segmentField(node.geometry,node.skeleton,true);
      node.material=new T.MeshStandardMaterial({name:"Human.training.body",
        map:(skinMesh!.material as T.MeshStandardMaterial).map});
      finish(node);
      const m=node.material as T.MeshStandardMaterial;
      m.roughness=.62;
      // The limb and torso must contribute the same first surface to
      // the shadow map. A change of side lights up the arm seam.
      m.shadowSide=T.FrontSide;
      const original=m.onBeforeCompile.bind(m);
      m.customProgramCacheKey=()=>"fitness-training";
      m.onBeforeCompile=(shader,renderer)=>{
        original(shader,renderer);
        if(outfits) liningShader(shader);
        // The atlas paints the source's anatomy on the torso. Use one
        // sampled belly tone there, and the full atlas only at the rings
        // where the restored body meets the textured skin.
        shader.fragmentShader=shader.fragmentShader.replace("#include <map_fragment>",
          "diffuseColor.rgb*=mix(texture2D(map,vec2(.44,.4),5.).rgb,texture2D(map,vMapUv).rgb,1.-ringFade);");
        Object.assign(shader.uniforms,uniforms);
        contourShader(shader,field);
        shader.vertexShader=`attribute float fade,cavity; attribute vec2 baseCut; varying vec2 cut; varying float ringFade,groove; varying vec3 fitP;
          uniform float topStyle,suitTop,suitBottom;
          ${garmentGLSL}\n`+shader.vertexShader.replace("#include <skinning_vertex>",`
          ringFade=fade; groove=cavity; fitP=position; cut=baseCut;
          float waist=waistLine(position);
          // Tuck the body under a suit hem that covers the other half, blending
          // across the waist line so no step opens there. Offsets use the bind
          // normal: objectNormal is already posed at this point.
          float hemmed=mix(suitTop,suitBottom,smoothstep(-.006,.006,waist))*(1.-smoothstep(.0,.03,abs(waist)));
          float tuck=topStyle==2. && suitBottom>.5 ? .00115 : .01;
          transformed-=normal*(tuck*hemmed);
          #include <skinning_vertex>`);
        shader.fragmentShader=`varying vec2 cut; varying float ringFade,groove; varying vec3 fitP; uniform vec3 topColor,bottomColor;
          uniform float anatomy,shod,topStyle,bottomStyle,suitTop,suitBottom;
          ${garmentGLSL}\n`+shader.fragmentShader.replace("#include <color_fragment>",`#include <color_fragment>
          float waist=waistLine(fitP);
          // Overlap the suit by 1.2 cm so no gap opens at the waistband.
          if((waist>.012 && suitTop>.5) || (waist<-.012 && suitBottom>.5)) discard;
          if((anatomy>.5 && fitP.y<.737) || fitP.y<shod) discard;
          // The overlap is part of the neighboring garment. At an oblique
          // angle its backing can sit in front of the suit.
          // An opaque inner layer, inset from the sewn outside edges.
          float topLiner=topStyle==2. ? smoothstep(.002,.006,cut.x) : 0.;
          float legLiner=bottomStyle==2. ? smoothstep(.002,.006,cut.y) : 0.;
          float worn=max(topLiner,legLiner);
          if(topStyle>=6. && waist>0.) {
            float back=1.-smoothstep(-.015,.115,fitP.z);
            float edge=1.326-.096*back*float(topStyle==16.);
            worn=1.-smoothstep(edge-.009,edge,fitP.y);
          }
          if(waist<=0. && bottomStyle>=5.) worn=smoothstep(.826,.83,fitP.y);
          vec3 fabric=waist>0. && legLiner==0. ? topColor : bottomColor;
          if(topStyle>=6. && waist>0.) fabric*=.57+.28*smoothstep(.012,.069,waist);
          if(suitTop>.5 && waist>-.012) {worn=1.;fabric=waist>0. ? topColor : bottomColor*.74;}
          if(waist<=0. && suitBottom>.5) {worn=1.;fabric=bottomColor*.74;}
          diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.42*groove),fabric*(1.-.18*groove),worn);`);
        sculpt(shader,reliefAmount,navel);
        dermis(shader,tone,false,smoothArms.pose);
        ink.bind(shader,false);
        jointShader(shader,false,portrait.limbs,folds.angle);
        jointLight(shader);
        trunkLight(shader);
        elasticContact(shader,elastic,true);
      };
    } else {
      finish(node);
      const m=node.material as T.MeshStandardMaterial;
      if(skin) m.roughness=.56;
      if(/teeth_base|tongue/.test(name)) {
        bindMouth(node,name.includes("tongue"),mouth);
        const shade=m.onBeforeCompile.bind(m);
        m.onBeforeCompile=(shader,renderer)=>{shade(shader,renderer);softShadow(shader);};
      }
      if(name.includes("eyebrows") || name.includes("eyelashes")) {
        node.castShadow=false;
        // Keep the authored morph targets for expression transfer.
        // Portrait fibres and the filtered undercoat cover both LODs.
        node.visible=false;
      }
      if(hair) {
        m.roughness=.61;
        m.alphaTest=.1;
        node.geometry.setAttribute("tail",tailMask(node.geometry));
        m.onBeforeCompile=shader=>{
          shader.uniforms.style=style;
          shader.vertexShader="attribute float tail; varying float strand;\n"+shader.vertexShader.replace(
            "#include <begin_vertex>","#include <begin_vertex>\nstrand=tail;");
          shader.fragmentShader="uniform float style; varying float strand;\n"+shader.fragmentShader.replace(
            "#include <color_fragment>",`#include <color_fragment>
            if(style>.5 && strand>.5) discard;
            float phase=vMapUv.x*1870.+sin(vMapUv.y*23.)*1.5;
            float filament=sin(phase)+.45*sin(phase*1.63);
            diffuseColor.rgb*=1.+.21*filament*(1.-smoothstep(.35,3.,fwidth(phase)));`)
            .replace("#include <opaque_fragment>","outgoingLight-=totalSpecular*.47;\n#include <opaque_fragment>");
        };
      }
      const original=m.onBeforeCompile.bind(m);
      if(skin) {
        m.shadowSide=T.FrontSide;
        m.customProgramCacheKey=()=>"fitness-skin";
        m.onBeforeCompile=(shader,renderer)=>{
          original(shader,renderer);
          softShadow(shader);
          Object.assign(shader.uniforms,uniforms);
          if(outfits) liningShader(shader);
          shader.uniforms.closure=closure;
          shader.uniforms.aperture=mouth.uniforms.aperture;
          shader.vertexShader="attribute vec3 lidFit; uniform float lidClosure; attribute vec2 baseCut; varying vec2 cut; attribute vec3 headRest; varying vec3 lidPoint; varying vec3 browPoint; varying vec3 collarP; varying float restHeight;\n"+shader.vertexShader.replace("#include <begin_vertex>",
            "#include <begin_vertex>\nrestHeight=position.y; collarP=position; browPoint=headRest; cut=baseCut;").replace(
              "#include <skinning_vertex>","transformed+=lidFit*lidClosure; lidPoint=transformed;\n#include <skinning_vertex>");
          shader.fragmentShader=rimGLSL+lipMarginGLSL+complexionGLSL+"varying vec2 cut; uniform sampler2D scanAlbedo,scanSurface; uniform vec3 scanIndex; uniform vec2 lidCurve; uniform float closure,browWidth; uniform vec2 browDetail; varying vec3 lidPoint; uniform vec3 browTint; varying vec3 browPoint; varying vec3 collarP; varying float restHeight; uniform float anatomy,shod,topStyle; uniform vec3 topColor;\n"+shader.fragmentShader.replace(
            "#include <color_fragment>",`#include <color_fragment>
            ${anklePigment}
            // Pigment and soft contact shading stay in head coordinates.
            ${portraitColor}
            ${scanColor}
            vec3 facePoint=vec3(abs(browPoint.x),browPoint.yz);
            float faceMask=smoothstep(.086,.127,facePoint.z);
            vec2 socket=(facePoint.xy-vec2(.033,1.654))/vec2(.022,.012);
            float lid=faceMask*exp(-dot(socket,socket));
            float eyelidRelief=0.;
            if(lid>.045) {
              vec4 edge=rimDistance(lidPoint);
              float ends=smoothstep(-.0007,.0035,min(edge.z,edge.w));
              float upper=exp(-pow(abs(edge.x+.00028)/.00094,2.));
              float lower=exp(-pow(abs(edge.y+.00021)/.00094,2.));
              float arc=edge.z/max(.003,edge.w+edge.z);
              float pinch=smoothstep(-.001,.007,edge.z)*(1.-smoothstep(.78,1.11,arc));
              float dx=edge.x+lidCurve.x+.0009*cos(4.21*arc+.492)+.0002*cos(13.2*arc);
              float fold=exp(-pow(abs(dx)/.0008,2.))*(1.-closure)*pinch*lidCurve.y;
              float high=exp(-pow(abs(dx+.0017)/.00123,2.))*(1.-closure)*pinch;
              float width=exp(-pow(abs(edge.y+.003)/.0015,2.))*ends;
              eyelidRelief=(-.000243*fold+.000167*high+.00013*width)*faceMask;
              diffuseColor.rgb*=1.-vec3(.216,.278,.268)*fold;
              float water=exp(-pow(abs(edge.y+.00023)/.00039,2.));
              float pin=exp(-pow(abs(facePoint.x-.034)/.012,2.));
              diffuseColor.rgb+=vec3(.014,.009,.009)*water*pin*ends*(1.-closure);
              vec2 roots=vec2(.5*(step(0.,browPoint.x)+(facePoint.x-.016)/.036),(facePoint.y-1.64)/.021);
              float rootShadow=texture2D(browMask,roots).g*ends*faceMask;
              diffuseColor.rgb*=1.-rootShadow*vec3(.47,.53,.48);
              eyelidRelief-=rootShadow*.000066;
              float skinSide=ends*faceMask;
              diffuseColor.rgb*=vec3(1.)-skinSide*(vec3(.51,.58,.58)*upper+
                vec3(.093,.195,.19)*lower+vec3(.095,.12,.111)*fold);
            }
            vec2 cheekUV=(facePoint.xy-vec2(.046,1.626))/vec2(.026,.021);
            float flush=faceMask*exp(-dot(cheekUV,cheekUV));
            vec4 lip=lipSurface(browPoint,lidPoint.x,diffuseColor.rgb);
            float mouth=lip.x;
            diffuseColor.rgb*=vec3(1.)-lid*vec3(.185,.235,.245)
              -flush*vec3(0.,.105,.08)-mouth*vec3(.035,.139,.111);
            // Anchor a soft base beneath the sparse brow hairs before
            // face edits, so the arch follows the orbit through each pose.
            float bx=abs(browPoint.x);
            float arch=1.668-.005*pow(abs(bx-.037)/.022,2.);
            float thickness=browWidth*(1.-.55*smoothstep(.036,.06,bx));
            float brow=exp(-pow(abs(browPoint.y-arch)/thickness,2.));
            brow*=smoothstep(.01,.019,bx)*(1.-smoothstep(.05,.061,bx));
            float offset=(browPoint.y-arch)/(browWidth*4.27);
            vec2 browUV=vec2((bx-.008)/.056,.25+.5*(step(0.,browPoint.x)+offset));
            float density=texture2D(browMask,browUV).r*(1.-smoothstep(.35,.498,abs(offset)));
            float shadow=faceMask*mix(.53,.31,browDetail.x)*brow*browDetail.y;
            float undercoat=faceMask*mix(.95,.65,browDetail.x)*density*browDetail.y;
            diffuseColor.rgb=mix(diffuseColor.rgb*(1.-shadow),browTint,undercoat);
            vec3 textured=complexion(diffuseColor.rgb,browPoint,browTint,mouth,flush);
            float faceGloss=0.,heightFace=0.;
            if(restHeight>1.49) {
              diffuseColor.rgb=textured;
              heightFace=faceDetail(browPoint,lidPoint,mouth,lid,flush,diffuseColor.rgb,faceGloss)+eyelidRelief+lip.w;
              heightFace+=capturedHeight*scanWeight*(.6*fineSkin+.4*highContrast);
              faceGloss+=capturedGloss*.29*scanWeight;
            }
            if(topStyle==2.) diffuseColor.rgb=mix(diffuseColor.rgb,topColor,smoothstep(.002,.006,cut.x));
            if(anatomy>.5 && restHeight<.85) discard;
            ${shoeLiner}
            `);
          shader.fragmentShader=shader.fragmentShader.replace("#include <roughnessmap_fragment>",
            `#include <roughnessmap_fragment>
            float tZone=faceMask*exp(-pow(facePoint.x/.019,2.)-pow(abs(facePoint.y-1.641)/.063,2.));
            roughnessFactor-=.081*tZone+.082*mouth+.096*lip.y+.029*lid+faceGloss-.157*(1.-lip.z);
            roughnessFactor=clamp(roughnessFactor-.21*skinBlend*(reliefSample.b-.44),.32,.77);`)
            .replace("#include <normal_fragment_maps>",portraitNormals)
            .replace("#include <opaque_fragment>",`
            outgoingLight-=totalSpecular*(1.-lip.z);
            #include <opaque_fragment>`);
          dermis(shader,tone,true,smoothArms.pose);
          ink.bind(shader,true);
          powder.bind(shader);
          jointShader(shader,true,portrait.limbs,folds.angle);
          slideShader(shader,field);
          elasticContact(shader,elastic);
          jointLight(shader);
          wrists.bind(shader);
          skinLight(shader);
        };
      }
    }
    // Drive the eye meshes, eyelids, brows and lashes from one sample.
    const targets=node.morphTargetDictionary,values=node.morphTargetInfluences;
    if(targets && values) {
      for(const [target,index] of Object.entries(targets)) {
        if(target.startsWith("eyeBlink")) eyes.push(blink=>{values[index]=blink;});
        if(target==="eyeLookOutLeft" || target==="eyeLookInRight")
          eyes.push((_,x)=>{values[index]=Math.max(0,x);});
        if(target==="eyeLookOutRight" || target==="eyeLookInLeft")
          eyes.push((_,x)=>{values[index]=Math.max(0,-x);});
      }
    }
    const source=node.geometry;
    const p=source.getAttribute("position");
    const rest=Float32Array.from({length:3*p.count},(_,i)=>p.getComponent(Math.floor(i/3),i%3));
    if(skin || restored) node.geometry.setAttribute("headRest",new T.BufferAttribute(rest,3));
    const brows=name.includes("eyebrows") ? browCenters(rest) : undefined;
    const channels=shapeChannels(training,node,skin ? "skin" : restored ? "body" : "follow",name);
    const follow=suit ? training.blocks.get("follow:"+name) : undefined;
    const detail=shape.attachment(name,p.count);
    if(brows && detail) eyes.push(animateBrows(skinMesh!,node,detail));
    const tail=hair ? node.geometry.getAttribute("tail") : undefined;
    edits.push(profile=>{
      for(const [name,index] of Object.entries(node.morphTargetDictionary??{})) {
        if(name.startsWith("mouthSmile")) node.morphTargetInfluences![index]=
          [0,.18,.313,.06,name.endsWith("Left") ? .31 : .17,0,0,0][profile.expression]!;
        if(name==="browInnerUp") node.morphTargetInfluences![index]=[0,.05,.12,.4,.24,.69,0,.35][profile.expression]!;
      }
      if(skin || restored) node.material.color.setHex(skins[profile.skin]!);
      if(hair || brows) node.material.color.setHex(hairs[profile.hair]!);
      if(brows) node.material.color.multiplyScalar(.42);
      if(name.includes("eyelashes")) node.material.color.setHex(0x35221c);
      const offsets=detail?.();
      const muscle=profile.definition-1, sex=profile.sex;
      const forearm=skin ? armSection(profile) : undefined;
      const wrist=skin ? wristProfile(profile) : undefined;
      const torso=suit || restored ? torsoForm(profile,suit,rest) : undefined;
      const sleeves=!profile.surface && coverage(profile).suitTop;
      // A slope bias can pull a grazing triangle of the tucked tee
      // through the side seam of the waistband. Keep the depth units.
      if(suit) node.material.polygonOffsetFactor=sleeves && patterns(profile).bottom ? 0 : -1;
      const m=sex ? 6 : 3;
      for(let i=0;i<p.count;i++){
        const c=i*9;
        const x=rest[i*3]!+sex*channels[c]!+muscle*channels[c+m]!;
        const y=rest[i*3+1]!+sex*channels[c+1]!+muscle*channels[c+m+1]!;
        const z=rest[i*3+2]!+sex*channels[c+2]!+muscle*channels[c+m+2]!;
        const ax=Math.abs(x);
        let X=x,Y=y,Z=z;
        if(skin || restored || follow) {
          const vertex=follow ? follow[i]! : skin ? i : i+training.skin;
          const index=vertex*3;
          X+=form.offset[index]!;
          Y+=form.offset[index+1]!;
          Z+=form.offset[index+2]!;
        }
        // Restore the shape gradually from each pinned skin ring.
        if(torso) [X,Y,Z]=torso(x,y,z,X,Y,Z,restored ? joins.fade[i]! : 1,i);
        // The source upper arm runs beneath the short sleeve. Taper only
        // the hidden overlap into the cuff in the bind-pose arm frame.
        const u=(ax-.18)*.67-(y-1.398)*.74;
        const r=(ax-.18)*.74+(y-1.398)*.67;
        if(((skin && sleeves) || suit) && u>0 && u<.18 && Math.hypot(r,z-.02)<.076) {
          const seam=smooth(u,0,.062)*(1-smooth(u,.113,.168));
          const delta=seam*(profile.sleeves && sleeves ? (skin ? -.052 : -.06) : (skin ? -.19 : .082));
          X+=Math.sign(x)*.74*r*delta;
          Y+=.67*r*delta;
          Z+=(z-.02)*delta;
        }
        if((skin || restored || suit) && y>1.18 && y<1.547 && ax<.398) {
          const [dx,dy,dz]=shoulderShape(profile,x,y,z,suit,X-x,Y-y,Z-z);
          X+=dx;
          Y+=dy;
          Z+=dz;
        }
        if(forearm && ax>.186 && ax<.537 && y>.98 && y<1.395) {
          const fitted=forearm(X,Y,Z);
          if(fitted) [X,Y,Z]=fitted;
        }
        if(wrist && ax>.329 && ax<.593 && y>.964 && y<1.212 && z>.029) {
          const fitted=wrist(X,Y,Z);
          if(fitted) [X,Y,Z]=fitted;
        }
        if(!hair && !suit && !restored && y>1.50 && ax<.105) {
          // Eye separation moves the entire globe rigidly on each side.
          const shift=[-.0018,.0007,.0021,.001,-.001,.001,.0018,0][profile.face]!+
            [0,-.002,.002,.0035][profile.spacing]!;
          const orbit=bell(y-1.652,.047)*smooth(z,.076,.116)*smooth(ax,.004,.016);
          X+=Math.sign(x)*shift*orbit;
          if(offsets) {
            X+=offsets[i*3]!;
            Y+=offsets[i*3+1]!;
            Z+=offsets[i*3+2]!;
          }
          if(skin) {
            const smile=[0,.37,.92,.06,x>0 ? .53 : .3,0,0,0][profile.expression]!;
            const lift=smile*bell(ax-.048,.024)*bell(y-1.616,.024)*smooth(z,.045,.095);
            Y+=.0038*lift;
            Z+=.0028*lift;
            // Broaden the corners while shortening the distance from
            // the upper lip to the cheek in a smile.
            const lateral=bell(ax-.023,.018)*bell(y-1.582,.016)*smooth(z,.104,.147);
            X+=Math.sign(x)*.0023*smile*lateral;
            Y+=.003*smile*lateral;
            const liftCenter=bell(x,.022)*bell(y-1.579,.014)*smooth(z,.105,.145);
            Y+=.00083*smile*liftCenter;
            Z-=.0009*smile*lateral;
          }
        }
        if(tail) {
          const lift=[0,-.002,.004,.008][profile.density]!*smooth(y,1.59,1.72);
          Y+=lift;
          X+=lift*x*9;
        }
        if(tail) Y+=profile.length*.31*tail.getX(i)*Math.max(0,1.68-y);
        // Spread men's brow hairs about each brow's centre line.
        if(brows && sex) Y+=(rest[i*3+1]!-brows[i]!)*.68;
        p.setXYZ(i,X,Y,Z);
      }
      if(skin) shape.fit();
      p.needsUpdate=true;
      if(suit || hair) source.computeVertexNormals();
    });
  });
  if(!suitMesh) throw Error("Missing training suit");
  const fitLeggings=leggingFit(training,suitMesh.geometry,body.geometry,skinMesh!.geometry);
  const surfaceMesh=garmentSurface(suitMesh.geometry,y=>smooth(y,.085,.158),undefined,panels?.suit);
  suitMesh.geometry=surfaceMesh.geometry;
  const cuff=ankleCuff(surfaceMesh.geometry,surfaceMesh.normals);
  const gusset=gussetNormals(suitMesh);
  const turnSleeves=sleeveFacing(suitMesh,field,uniforms.topColor.value);
  const crop=hairShell(skinMesh);
  const groom=outfits ? undefined : portraitGroom(model,skinMesh,hairMesh);
  const hairPanels=outfits ? fullGroom(model,skinMesh) : undefined;
  let diagramActive=false,curled=false,authored=false;
  const collar=shirtCollar(suitMesh,uniforms.topColor.value,field.study);
  const arms=makeSleeves(skinMesh,uniforms.topColor.value,field,suitMesh,wrists);
  const shorts=outerLayer(suitMesh,surfaceMesh,field,uniforms.topColor.value,1,uniforms.bottomColor.value);
  const jacket=outerLayer(suitMesh,surfaceMesh,field,uniforms.topColor.value,2);
  const piece=outfits ? undefined : hairPiece(model);
  const glasses=shades(model,skinMesh);
  const studs=piercings(skinMesh),crystals=faceGems(skinMesh);

  const fit=outfits ? mannequin(skinMesh,body,training) : undefined;
  const shoes=fit && outfits ? shoeRack(skinMesh,fit,outfits.footwear) : undefined;
  const balance=flightModel(skinMesh,body,()=>shoes?.clearance(),shoes?.mesh);
  const outerTint=new T.Color();
  const tailored=fit && outfits && shoes ? separates(skinMesh,body,field,fit,outfits,uniforms.anatomy,
    uniforms.topColor.value,uniforms.bottomColor.value,shoes.mesh,wrists,outerTint) : undefined;
  // The diagram has no skin texture or garment shader. Bands indicate
  // surface regions in bind coordinates, not measured muscle boundaries.
  function diagramMaterial(core:boolean) {
    const m=new T.MeshStandardMaterial({side:T.DoubleSide});
    m.customProgramCacheKey=()=>core ? "diagram-core" : "diagram-limbs";
    m.onBeforeCompile=shader=>{
      shader.uniforms.anatomy=uniforms.anatomy;
      if(core) contourShader(shader,field);
      else slideShader(shader,field);
      shader.vertexShader="varying vec3 region;\n"+shader.vertexShader.replace(
        "#include <begin_vertex>","#include <begin_vertex>\nregion=position;");
      shader.fragmentShader="varying vec3 region; uniform float anatomy;\n"+shader.fragmentShader.replace(
        "#include <opaque_fragment>",`
        if(anatomy>.5 && region.y<.737) discard;
        float h=region.y, x=abs(region.x);
        float mid=1.-smoothstep(.002,.005,x);
        float front=smoothstep(.06,.11,region.z);
        float trunk=1.-smoothstep(.14,.18,x);

        float rectus=front*smoothstep(.98,1.04,h)*(1.-smoothstep(1.22,1.235,h));
        float lobe=length(vec2((x-.036-.055*(h-1.11))/.034,(mod(h+.09*x-1.05,.06)-.03)/.032));
        rectus*=1.-smoothstep(.92,1.07,lobe);
        float rows=1.-smoothstep(.001,.004,abs(mod(h-1.105+.09*x+.031,.062)-.031));
        vec3 ink=vec3(.016,.055,.077);
        vec3 fill=mix(vec3(.067,.34,.39),vec3(.78,.205,.125),trunk*smoothstep(.9,1.04,h)*(1.-smoothstep(1.37,1.46,h)));
        fill=mix(fill,vec3(.92,.47,.135),rectus);
        float lines=max(mid*trunk*smoothstep(.95,1.05,h)*(1.-smoothstep(1.38,1.46,h)),rectus*rows);
        float grid=1.-smoothstep(.0006,.0016,abs(mod(h+.025,.05)-.025));
        float shade=floor(clamp(.55+.45*dot(normal,normalize(vec3(-.4,.6,.8))),0.,1.)*5.)*.2;
        outgoingLight=mix(fill*(.38+.62*shade),ink,max(lines,.22*grid));
        if(abs(normal.z)<.19) outgoingLight=ink;
        if(study>.5 && travelMM>=0.) outgoingLight=surfaceMap(travelMM)*(.48+.52*abs(normal.z));
        #include <opaque_fragment>`);
    };
    return m;
  }
  const surface=body.material, skinSurface=skinMesh.material;
  const diagram=diagramMaterial(true),limbs=diagramMaterial(false);
  const accessories:T.Mesh[]=[];
  model.traverse(node=>{
    if((node as T.Mesh).isMesh && node!==body && node!==skinMesh) accessories.push(node as T.Mesh);
  });
  // Draw a continuous skin over the measured collision mesh. Keep the
  // open rings and their weights identical where the limbs join it.
  const skinSurfaceMesh=garmentSurface(body.geometry,y=>y<.69 ? .82 : .54,(_,i)=>joins.fade[i]!,panels?.body);
  skinSurfaceMesh.interpolate("headRest");
  const detailed=new T.SkinnedMesh(skinSurfaceMesh.geometry,body.material);
  detailed.bind(body.skeleton,body.bindMatrix);
  detailed.frustumCulled=false;
  detailed.name="Skin surface";
  detailed.castShadow=detailed.receiveShadow=true;
  body.parent!.add(detailed);
  const smoothArms=armSurface(skinMesh,detailed,field,wrists,panels?.arms);
  const knees=kneeSurface(detailed,field);
  const trunkGradients=jointGradients(detailed.geometry,skinSurfaceMesh.weld,"trunk");
  const turnWaist=elasticWaist(suitMesh,detailed,field,surfaceMesh);
  let underband:ReturnType<typeof chestSupport>|undefined;
  let bustLift=0;
  const trainingWear=activewear(training,skinSurfaceMesh,detailed,skinMesh,field,uniforms.topColor.value,
    uniforms.bottomColor.value,uniforms.anatomy);
  body.visible=false;
  const feet=footSurface(skinMesh,body,tone);
  const faceSurface=portraitSurface(skinMesh);
  const fingers=handSurface(skinMesh,model,tone,wrists,portrait.knuckles);
  const jewels=handJewelry(skinMesh,model);
  const layers=costumes(model,skinMesh,body,field);
  const chains=necklaces(model,skinMesh,body,field,jacket.relaxed);
  for(const accessory of accessories) if(["Lower garment","Upper garment","Footwear","Laces","Collar"].includes(accessory.name)) {
    accessory.castShadow=accessory.receiveShadow=true;
  }
  let lap:ReturnType<typeof restingHands>|undefined,contactMap:LapMap|undefined;
  let seatedProfile:Profile|undefined;
  const previous=new Map<T.Mesh,boolean>();
  let ratio=1;
  let skirt=false;
  // A change of shoes also changes the stance path inside a skirt.
  // Preserve the wrapper identity only while its support is unchanged.
  let wrapped:{sole:FootPlacement|undefined;apply:FootPlacement}|undefined;
  function draped(sole?:FootPlacement) {
    if(wrapped && wrapped.sole===sole) return wrapped.apply;
    const apply:FootPlacement=(...args)=>sole?.(...args);
    apply.skirt=true;
    apply.rise=sole?.rise??0;
    wrapped={sole,apply};
    return apply;
  }
  const articles=handItems(model),oralPlan=mouthReach(model);
  let local=materialImpacts(new T.Vector3(1,1,1));
  return {
    reach,balance,oralPlan,morphs:[skinMesh,smoothArms.mesh],
    get footing() {return skirt ? draped(shoes?.footing) : shoes?.footing;},
    lift:()=>shoes?.lift()??0,
    palms:fingers.imprint,
    solePoints:contactPatches(skinMesh,shoes?.mesh),
    study:field.study,
    lapPose:layers.pose,
    get bustLift(){return bustLift;},
    displacements:field.tissue.offsets,
    get hairTipShift(){return hairPanels?.tipShift??0;},
    anatomy:uniforms.anatomy,
    body,
    measure:(p:Profile)=>inspectCut(model,body,suitMesh!,p,jacket.relaxed,shorts.relaxed),
    move(phase:number,motion:string,impact:number|readonly Impact[]=-1,track?:T.Vector3[][],duration?:number,performance?:{seconds:number;speaking:boolean;portrait?:boolean;headMotion?:number;cameraPitch?:number;perspective?:boolean;hands?:boolean;feet?:boolean;crowd?:boolean;hairQuality?:number;oral?:MouthState|undefined;preflight?:AbortSignal|undefined},transition?:TransitionTissue) {
      const poses=posesFor(track),portraitView=performance?.portrait??!motion;
      const strikes=typeof impact==="number" || !impact.length ? [] : local(impact);
      tied?.sample(poses,phase,duration??3.2,field.wind);
      groom?.show((portraitView || curled) && !diagramActive && !authored);
      const seconds=performance?.seconds??phase*(duration??3.2);
      const item=performance?.oral;
      const eyesAt=sight(seconds,gaze,seed,phase,
        performance?.headMotion??0,duration??3.2,performance?.cameraPitch??0);
      const attend=item && item.kind<6 && gaze===0 ? item.attention*(1-.85*item.contact) : 0;
      const closureAmount=eyesAt.blink;
      const horizontal=eyesAt.horizontal+(item?.side ? .092 : -.092)*attend;
      const vertical=eyesAt.vertical-.121*attend;
      const action=facePerformance(phase,seconds,performance?.speaking??speaking(motion),gaze===0,mood,seed,motion,transition?.breath);
      if(item && item.kind<6) withActivity(action,item);
      articles.move(item,poses,duration??3.2,field.wind);
      const rest=[.094,.075,.064,.056,.068,.098,.091,.016][mood]!+action.narrow;
      const blink=T.MathUtils.lerp(T.MathUtils.clamp(rest-.73*vertical,.004,.4),1,closureAmount);
      expression(action,!motion,seconds,vertical,horizontal,gaze===0);
      mouth.sample(action.press);
      closure.value=T.MathUtils.smoothstep(blink,.4,.98);
      uniforms.tension.value.set(action.smile+.27*blink,action.raise,action.furrow);
      for(const apply of eyes) apply(blink,horizontal);
      lids.sample(blink);
      const close=portraitView && !diagramActive;
      const refined=faceSurface.move(close,blink);
      crystals.move(refined?.mesh);
      studs.move(refined?.mesh,poses,phase,duration??3.2,field.wind,strikes,transition);
      hairPanels?.move(poses,phase,duration??3.2,field.wind,strikes,performance?.hairQuality??(portraitView ? 2 : 1),transition,refined);
      ocular.bind(refined?.mesh.geometry);
      const aim=gaze===4 && performance?.perspective;
      if(aim) lensPose.set(blink,horizontal,vertical);
      else ocular.move(blink,horizontal,vertical);
      lashes.move(blink,refined);
      uniforms.browDetail.value.x=Number(close);
      knees.move(!!performance?.feet && !portraitView);
      field.travel.value=hemTravel(motion,phase,field.cloth.value.y,duration);
      field.bottomTravel.value=hemTravel(motion,phase,field.bottomCloth.value.y,duration);
      field.tissue.move(track,phase,typeof impact==="number" ? impact : strikes,duration,transition);
      field.shift.value=kneeShift(ratio,motion);
      field.update(action.respiration);
      uniforms.shod.value=shoes?.show(motion,!uniforms.anatomy.value && !["hero","heels","cat","table"].includes(motion))??0;
      smoothArms.move();
      tailored?.move(poses,phase,duration??3.2,field.wind,strikes,!!performance?.crowd,performance?.preflight,!portraitView);
      gusset.move();
      if(motion) shorts.move(!!performance?.crowd);
      const hands=(!!performance?.hands && !portraitView || !!item && !performance?.crowd) && !diagramActive;
      // Both sides of a kneeling transition use the same support, so
      // solve against the interpolated thighs throughout the switch.
      const seated=hands && (motion==="hero" || motion==="heels");
      if(seated && seatedProfile)
        lap??=restingHands(skinMesh!,model,suitMesh!,field,seatedProfile,contactMap??=lapMap());
      fingers.move(hands,motion,seated ? lap : undefined);
      field.lap.set(seated ? contactMap : undefined);
      folds.measure();
      wrists.move();
      trainingWear.move();
      if(motion) {
        jacket.move(!!performance?.crowd);
        arms.move();
      }
      tailored?.over.move(poses,phase,duration??3.2,field.wind,strikes,!!performance?.crowd,!portraitView);
      layers.move(poses,phase,duration??3.2,field.wind,strikes,!!performance?.crowd);
      // A windblown tier can cross the path fitted to its resting cut.
      // Update the hand and its attachments together after the last push.
      if(!item && !portraitView && reach.drape(motion,layers.pose)) {
        field.shoulders.update();
        smoothArms.move();
        fingers.move(hands,motion);
        folds.measure();
        wrists.move();
      }
      jewels.move(!diagramActive,motion,fingers.mesh,phase);
      chains.move(poses,phase,duration??3.2,field.wind,strikes,!!performance?.crowd,transition);
      cuff.cover(uniforms.shod.value);
      feet.move(!!performance?.feet && !portraitView && !diagramActive && !uniforms.anatomy.value,uniforms.shod.value,field.shift.value);
      return aim ? faceLens : undefined;
    },
    print:ink.apply,
    apply(selection:Profile){
      ink.apply(selection);
      // The cropped cut shares tissue support, collision margins, and
      // the inner liner with the other elastic upper-body panels.
      const lining=foundationTop(selection);
      const profile=dressForm(selection);
      local=materialImpacts(new T.Vector3(...actorScale(profile)));
      for(const [mesh,visible] of previous) mesh.visible=visible;
      previous.clear();
      body.material=profile.surface ? diagram : surface;
      detailed.material=body.material;
      skinMesh!.material=profile.surface ? limbs : skinSurface;
      diagramActive=!!profile.surface;
      mood=profile.expression;
      gaze=diagramActive ? 1 : profile.gaze;
      seed=profile.face+2*profile.eye+profile.sex;
      outerTint.setHex(toneAt(profile,"outer"));
      field.wind=crosswinds[profile.wind]!;
      const cover=coverage(profile);
      const outfit=patterns(profile);
      skirt=!profile.surface && (outfit.top?.cut==="dress" || outfit.bottom?.cut==="skirt");
      uniforms.topColor.value.setHex(toneAt(profile,"top"));
      uniforms.browTint.value.setHex(hairs[profile.hair]!).multiplyScalar(
        profile.hair===2 || profile.hair===7 ? .16 : .245);
      uniforms.browWidth.value=browSpread(profile);
      uniforms.browDetail.value.y=[1,.61,1.23,.87,1.09][profile.browHair]!;
      if(profile.hair===6) uniforms.browTint.value.setHex(0x503f38);
      uniforms.lidCurve.value.set([.0041,.0029,.0037,.0048,.0022][profile.eyelids]!,
        [1,.84,1.08,1.11,.46][profile.eyelids]!);
      uniforms.bottomColor.value.setHex(toneAt(profile,"bottom"));
      uniforms.freckles.value=profile.freckles;
      uniforms.skinRatio.value.setHex(0xefbe9f).multiply(new T.Color(skins[profile.skin]!));
      const pigment=[0,.32,.91,0,.17,.21,.64,1][profile.skin]!;
      uniforms.scanIndex.value.set(...portraitMix(profile));
      uniforms.faceTile.value.set(profile.sex,profile.age,pigment,[.34,.5,.67,.86][profile.age]!);
      uniforms.shortTemple.value=Number(profile.style===shavedStyle);
      uniforms.stubble.value=[0,.38,.82,1.24][profile.beard]!;
      uniforms.creases.value=[.27,0,.82,1.23][profile.lines]!;
      tone.value.set(pigment,profile.age/3,profile.definition*.5*(1-.76*adiposity(profile)),profile.freckles);
      uniforms.iris.value.setHex(irises[profile.eye]!);
      uniforms.pupil.value=[1.97,1.41,2.65][profile.pupil]!;
      const male=profile.sex===1;
      elastic.value.set(profile.top===2 && !profile.surface ? supportFit(selection) : 0,
        Number(profile.bottom===2 && !profile.surface && !outfit.complete),profile.sex,adiposity(profile));
      uniforms.topStyle.value=profile.top;
      uniforms.bottomStyle.value=profile.bottom;
      uniforms.suitTop.value=Number(cover.suitTop);
      uniforms.suitBottom.value=Number(cover.suitBottom);
      field.definition.value=profile.definition-1;
      abdominalRelief(profile,reliefAmount.value,navel.value);
      ratio=profile.ratio;
      // The first three legacy styles use different cap geometry on the two rigs.
      style.value=male ? 1 : profile.style;
      const cut=profile.style-firstCut;
      authored=!!hairPanels;
      hairPanels?.apply(cut,profile,hairs[profile.hair]!);
      curled=profile.style>=3 && !authored;
      hairMesh!.visible=!male && !curled && !authored;
      const depth=male || curled ? (profile.style===1 ? .0015 : .0065)+[0,-.001,.003,.006][profile.density]! : 0;
      crop.apply(authored ? 0 : depth,hairs[profile.hair]!);
      groom?.apply(depth,hairs[profile.hair]!,[depth,profile.definition,profile.density,headKey(profile),profile.style,profile.length,profile.sex].join("/"),profile.style,profile.length);
      piece?.apply(male ? (profile.style===2 ? 2 : 0) : profile.style,male ? 2 : profile.length,hairs[profile.hair]!);
      shape.apply(profile);
      form.apply(profile);
      edits.forEach(edit=>edit(profile));
      lids.fit();
      ocular.fit(profile);
      lashes.fit(profile,uniforms.browTint.value);
      if(profile.top===0) surfaceMesh.relaxFront();
      throat();
      // Grade the ankle before both normal passes so the weld
      // sees the fitted circumference on the foot and shin.
      feet.align(profile);
      smoothCaps();
      bustLift=0;
      if(lining!==undefined) {
        underband??=chestSupport(body.geometry,joins.cushionFront);
        const shape=lining===selection.top ? selection : {...selection,top:lining};
        bustLift=underband(shape,supportLevel(selection))*actorScale(profile)[1];
      } else if(profile.sex) joins.cushionFront(.05);
      joins.preserveAreas(profile);
      if(cover.suitTop && !profile.surface && !profile.sex)
        gradeJersey(surfaceMesh.base,body.geometry,body.skeleton,profile);
      if(cover.suitTop!==cover.suitBottom) fitWaist(surfaceMesh.base,body.geometry,cover.suitTop);
      fitLeggings(profile);
      bindJersey(surfaceMesh.geometry);
      const teeOverBand=profile.top===0 && profile.bottom===2;
      const exposedWaist=profile.top===2 && profile.bottom<=1;
      if(cover.suitTop || profile.bottom===1 || exposedWaist) seatJersey(surfaceMesh.base,body.geometry,skinMesh!,
        profile.top===0,cover.suitBottom,profile.bottom===1,cover.suitTop,teeOverBand,exposedWaist);
      gradeEase(surfaceMesh.base,body.geometry,body.skeleton,selection);
      surfaceMesh.update();
      bindShortSleeves(surfaceMesh.geometry,skinMesh!,cover.suitTop,
        !exposedWaist && (profile.bottom===1 || teeOverBand) ? body.geometry : undefined,exposedWaist);
      const showTee=cover.suitTop && profile.top===0 && !profile.surface;
      gusset.fit(showTee);
      turnSleeves(showTee && !profile.sleeves);
      tied=undefined;
      const high=!male && profile.style<2;
      if(piece && high && hanging(profile)) {
        const contact=backProfile([skinMesh!,body,suitMesh!],cover.suitTop && profile.top!==0 ? .017 : .005);
        const braid=profile.style===1;
        const top=braid ? 1.707 : 1.68;
        const drop=braid ? .316*(1-.225*profile.length) : .305*(1-.31*profile.length);
        tied=guidedHair(braid ? piece.braid : hairMesh!.geometry,{columns:1,bound:true,braid,top,bottom:top-drop});
        tied.fit(contact);
      }
      joins.stitch();
      balance.fit(selection);
      shoes?.apply(profile);
      cuff.fit(profile,shoes?.mesh.geometry);
      const band=tailored?.apply(profile);
      oralPlan.fit(selection);
      articles.fit(selection);
      if(band && cover.suitTop) {
        tuckJersey(surfaceMesh.geometry,body.geometry,band);
        surfaceMesh.normals(surfaceMesh.geometry);
      }
      segmentField(surfaceMesh.geometry,body.skeleton,true);
      joins.cavity(3.2+1.6*(profile.definition-1)+1.2*profile.sex);
      skinSurfaceMesh.update();
      turnWaist(exposedWaist && !profile.surface,
        profile.bottom===1 ? uniforms.topColor.value : uniforms.bottomColor.value);
      for(const name of ["cavity","fade","covered"])
        if(body.geometry.hasAttribute(name)) skinSurfaceMesh.interpolate(name);
      segmentField(detailed.geometry,body.skeleton,true);
      const normals=detailed.geometry.getAttribute("normal"),source=body.geometry.getAttribute("normal");
      for(let i=0;i<source.count;i++) if(joins.fade[i]===0)
        normals.setXYZ(i,source.getX(i),source.getY(i),source.getZ(i));
      trunkGradients();
      const pocket=trainingWear.fit(selection);
      knees.fit(profile,!cover.suitBottom && outfit.bottom?.cut!=="trousers" && outfit.top?.cut!=="one-piece");
      smoothArms.fit(profile);
      trainingWear.straps(smoothArms.mesh);
      faceSurface.fit(profile,uniforms.browTint.value);
      fingers.fit(profile);
      jewels.fit(profile);
      seatedProfile=profile;
      lap=undefined;
      feet.fit(profile,shoes?.mesh.geometry);
      const fabric=fabrics[profile.fabric]!;
      shorts.print(profile);
      jacket.print(profile);
      arms.print(profile);
      jersey.update(profile);
      field.weave.value=profile.fabric;
      const loft=fabric.loft*[1,.69,1.36,1.68][profile.ease]!;
      field.cloth.value.set(loft,fabric.flex);
      field.bottomWeave.value=getFabricIndex(profile,"bottom");
      const lowerFabric=fabrics[field.bottomWeave.value]!;
      field.bottomCloth.value.set(lowerFabric.loft*[1,.69,1.36,1.68][profile.ease]!,lowerFabric.flex);
      field.tissue.apply(selection);
      field.breath.fit(profile,body.geometry);
      const panel=profile.bottom===2 ? model.getObjectByName("Compression shorts") as T.SkinnedMesh|undefined : undefined;
      field.hinge.fit(body,field.tissue.surface,field.breath,cover.suitBottom ? suitMesh : undefined,detailed,selection,
        panel?.visible ? panel : undefined);
      field.shoulders.fit(selection,body,skinMesh,smoothArms.mesh);
      studs.fit(profile);
      powder.fit(profile);
      crystals.fit(profile);
      glasses(profile.surface ? 0 : profile.glasses,[headKey(profile),adiposity(profile),profile.definition].join());
      hairPanels?.conform([skinMesh!,body,suitMesh!],cover.suitTop && profile.top!==0 ? .017 : .005,pocket);
      shorts.apply(cover.shorts,lowerFabric.roughness,profile.bottom);
      jacket.apply(cover.jacket,fabric.roughness,profile.top,cover.shorts ? shorts.relaxed : undefined,body.geometry,band);
      arms.apply(cover.suitTop && !profile.surface ? profile.sleeves : 0,profile.top,
        cover.jacket ? loft : .6,cover.jacket ? fabric.roughness : .84,cover.jacket ? jacket : undefined,smoothArms.mesh,profile);
      collar(profile.surface || patterns(profile).top ? 0 : profile.top,fabric.roughness,jacket.relaxed,profile.fabric,profile);
      if(profile.surface) for(const mesh of accessories) {
        previous.set(mesh,mesh.visible);
        mesh.visible=false;
      }
      tailored?.over.apply(selection,jacket.relaxed);
      layers.apply(selection,jacket.relaxed);
      reach.fit(selection,tailored?.top,tailored?.lower,layers.mesh);
      chains.apply(selection);
    },
  };
}
