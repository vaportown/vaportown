import { underwearKnit, underwearFinish } from "./fitness-fabric-underwear";
import type { Underwear } from "./fitness-underwear";
import { clothPrint } from "./fitness-cloth-print";
import { getFabricIndex } from "./fitness-fabric-presets";
import { clothLoad } from "./fitness-fabric-load";
import { clothGrain } from "./fitness-fabric-grain";
import { MeshDepthMaterial, MeshPhysicalMaterial, Color, RGBADepthPacking, type WebGLProgramParametersWithUniforms } from "three";
import { pressureGLSL } from "./fitness-elastic";
import { trunkLight } from "./fitness-trunk-light";
import { contourShader, type bindContours } from "./fitness-layers";
import { fiberFrame } from "./fitness-light";
import type { Profile } from "./roster";
import { trackerHem, supportHem } from "./fitness-patterns";
import { fabrics } from "./fitness-motion";

// Material coordinates are in metres along the cut. Suppress frequencies
// above the pixel footprint before differentiating the bump field.
const knitGLSL=`
  varying vec4 panel,layoutKnit;
  varying vec3 bound;
  uniform vec3 dyed;
  uniform float showLegs, textile;
  float spun(vec2 coord) {
    vec3 q=fract(vec3(coord.xyx)*vec3(.1031,.1173,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z)-.5;
  }
  float yarn(vec2 coord) {
    vec2 i=floor(coord),f=fract(coord);
    f=f*f*(3.-2.*f);
    return mix(mix(spun(i),spun(i+vec2(1.,0.)),f.x),
      mix(spun(i+vec2(0.,1.)),spun(i+1.),f.x),f.y);
  }
  float lineWeight(float d,float radius,float aa) {
    return min(1.,radius/aa)*(1.-smoothstep(max(0.,radius-aa),radius+aa,abs(d)));
  }
  float roll(float d,float width) { return exp(-d*d/(width*width)); }
  vec2 knitGrad(float value) { return vec2(dFdx(value),dFdy(value)); }
  // Convolve the profile with the screen footprint. Taking differences
  // of the filtered height itself embosses changes of scale at a fold.
  float knitCrease(float d,float radius,inout vec2 gradient) {
    vec2 axis=knitGrad(d);
    float width2=radius*radius+.44*dot(axis,axis);
    float value=radius*inversesqrt(width2)*exp(-d*d/width2);
    gradient+=value*(-2.*d/width2)*axis;
    return value;
  }
  float meshKnit(vec2 uv,float radius,float visibility) {
    float aa=clamp(.45*length(fwidth(uv)),.002,.41);
    vec2 cell=fract(uv+vec2(mod(floor(uv.y),2.)*.5,0.))-.5;
    float d=length(cell*vec2(1.,1.26));
    float hole=1.-smoothstep(radius-aa,radius+aa,d);
    return mix(2.49*radius*radius,hole,visibility);
  }
`;

const fineKnit=`
  vec3 p=panel.xyz;
  if(showLegs>.5 && p.y<.737) discard;
  float ax=abs(p.x), y=p.y;
  float aa=.00011+.38*length(fwidth(p));
  float d=max(0.,panel.w);
  float shoulder=jersey ? smoothstep(1.338,1.397,y) : 0.;
  float cutShape=jersey ? smoothstep(1.288,1.328,y) : 0.;
  if(cutShape>0. && !tracker) {
    // The binding crosses triangles as wide as the strap. Evaluating
    // the two cut edges in pattern space keeps its width independent
    // of the diagonal chosen by the source triangulation.
    float frontCut=smoothstep(-.035,.065,p.z);
    float rise=smoothstep(1.29,1.456,y);
    float width=singlet ? mix(.062+.007*frontCut,.064,smoothstep(1.35,1.485,y))
      : mix(.033+.039*frontCut,.068,smoothstep(1.396,1.463,y));
    float neckDepth=singlet ? .058+.042*frontCut : .081-.009*frontCut;
    float neck=length(vec2(ax,min(0.,y-(singlet?1.432:1.411))*width/neckDepth))-width;
    float arm=singlet ? .226-.103*smoothstep(1.185,1.429,y)-.012*(1.-frontCut)*sin(3.14159*rise)
      : .179-.068*smoothstep(1.248,1.414,y)-.021*(1.-frontCut)*sin(3.14159*rise);
    d=mix(d,max(0.,min(neck,arm-ax)),cutShape);
  }
  vec2 grainKnit=layoutKnit.xy;
  float zone=layoutKnit.z;
  float stretch=layoutKnit.w;
  float front=1.-smoothstep(.021,.071,.061-p.z);
  float back=1.-smoothstep(-.021,.045,p.z);
  float edge=1.-smoothstep(.007-aa,.007+aa,d);
  float foot=singlet ? .975+.014*smoothstep(.032,.151,ax)-.009*(1.-smoothstep(-.035,.065,p.z))
    : ${supportHem.front}+${supportHem.side}*smoothstep(.06,.16,ax);
  if(tracker) foot=${trackerHem.front}+${trackerHem.side}*smoothstep(.038,.138,ax)-${trackerHem.drop}*(1.-smoothstep(-.035,.065,p.z));
  float crest=1.042-.014*smoothstep(.018,.162,ax)-.005*smoothstep(.05,.115,p.z);
  float belt=jersey ? y-foot-(singlet ? .021 : tracker ? ${trackerHem.width} : ${supportHem.width})-.007*smoothstep(.05,.14,ax)
    : crest-y-.070-.019*back*(1.-smoothstep(.03,.14,ax));
  float band=1.-smoothstep(-aa,aa,belt);
  // A contoured pair of flank pieces runs from the armhole to the rib
  // band. On the shorts these seams continue down the two outer thighs.
  float sideA=jersey ? .292+.083*smoothstep(1.177,1.354,y) :
    .326-.037*smoothstep(.7,.929,y)+.027*smoothstep(.876,.963,y);
  float sideB=jersey ? .703-.132*smoothstep(1.183,1.376,y) :
    .661+.034*smoothstep(.736,.955,y);
  float sideScale=jersey ? .414 : .49;
  float panelSide=max(sideA-zone,zone-sideB)*sideScale;
  if(!jersey) {
    // The two leg charts meet along the inseam. The lateral insert
    // stops at the waistband and stays on the outside of each leg.
    float rise=smoothstep(.719,.937,y);
    float upperHip=smoothstep(.858,.981,y);
    float legTurn=smoothstep(.692,.817,y);
    float lead=.166-.012*legTurn-.008*upperHip;
    float trail=.168-.016*legTurn-.016*upperHip;
    float forward=.133-.030*rise;
    float aft=-.006-.053*rise;
    panelSide=max(.73*(lead-ax)+.39*(p.z-forward),.71*(trail-ax)+.45*(aft-p.z));
  }
  // Measure across the insert, independent of the slope along its
  // length. A foreshortened leg must retain the entire row of piping.
  float lineAA=clamp(.54*fwidth(panelSide)+.00011,.00017,.0032);
  float side=(1.-smoothstep(-lineAA,lineAA,panelSide))*(1.-shoulder);
  float backYoke=jersey ? 1.335-.085*smoothstep(.56,.987,zone)-y
    : y-.881+.041*smoothstep(.665,.971,zone);
  float yoke=jersey ? back*(1.-shoulder)*(1.-smoothstep(-aa,aa,backYoke)) : 0.;
  float underarm=jersey ? y-1.364 : .63-y;
  float flank=max(abs(panelSide),max(0.,underarm));
  float rear=back*max(0.,zone-.53);
  float rearSeam=jersey ? abs(backYoke)+max(0.,.064-rear) :
    abs(y-.899+.03*smoothstep(.615,.99,zone))+max(0.,.072-rear);
  float yokeSeam=jersey ? abs(y-1.378+.021*smoothstep(.074,.144,ax))+max(0.,.074-p.z) : 1.;
  // The horizontal yoke is stitched to the back of the insert.
  // Keep both the seam and the second row of stitching out of its face.
  rearSeam+=max(0.,-panelSide);
  float seam=max(-belt,min(flank,min(rearSeam,yokeSeam)));
  float underEdge=abs(y-foot-.055-.045*smoothstep(.073,.158,ax));
  float cupDart=underEdge+max(0.,.069-p.z)+max(0.,ax-.14);
  float dart=jersey && !singlet && !tracker ? roll(cupDart,.0027)*smoothstep(.036,.089,ax) : 0.;
  float gusset=abs(ax-.032-.051*(1.-smoothstep(.677,.812,y)));
  if(!jersey) seam=min(seam,gusset+max(0.,y-.768)+max(0.,abs(p.z-.022)-.036));
  float fillet=1.-smoothstep(.012,.021,d);
  float trim=lineWeight(d-.0074,.00065,aa);
  float pipe=lineWeight(belt+.004,.00145,aa);
  float runner=lineWeight(abs(seam)-.0026,.00059,aa);
  float bartack=sin(grainKnit.x*1630.+grainKnit.y*1480.);
  float seamThread=lineWeight(belt-.0029,.00050,aa)+runner
    +lineWeight(d-.0042,.0005,aa);
  vec2 creaseGrad=vec2(0.);
  float creaseWell=knitCrease(belt,.00144,creaseGrad);
  creaseWell+=knitCrease(d-.0074,.0012,creaseGrad);
  creaseWell+=knitCrease(seam,.0013,creaseGrad);
  float tape=max(band,edge);
  // Apply the wearer's tensile load to the relaxed knit. A jersey and
  // an elastic band have a different gauge after fitting.
  if(shoulder>.5) {
    // Unroll the strap from front to back as the grain turns over
    // the clavicle. Circumference is ill-conditioned near the neck.
    float turn=atan(max(.001,y-1.35)*.66,p.z-.021);
    grainKnit=vec2(ax,.096*turn);
  }
  vec2 woven=vec2(grainKnit.x+.077*grainKnit.y,grainKnit.y-.033*grainKnit.x);
  float pixel=max(length(fwidth(woven)),aa);
  float visible=1.-smoothstep(.00043,.00159,pixel);
  float medium=1.-smoothstep(.0012,.0049,pixel);
  float rows=woven.y*4010.;
  float wale=woven.x*(4560.+stretch*1780.);
  float loops=sin(wale+1.08*sin(rows))*cos(rows);
  float rib=sin(grainKnit.x*2820.+.27*sin(rows));
  float fiber=spun(floor(woven*vec2(424.,816.)))*medium;
  float heather=yarn(woven*vec2(119.,314.))*medium;
  float broad=yarn(woven*vec2(76.,89.))*(1.-smoothstep(.003,.012,pixel));
  float knit=loops*visible;
  float fleck=.76*heather+.36*broad+.82*fiber;
  float finest=1.-smoothstep(.0009,.0031,pixel);
  float mesh=meshKnit(grainKnit*vec2(227.,271.),.236,finest);
  float vents=(1.-tape)*max(yoke*.77,side)*(1.-fillet);
  float meshFilm=vents*.84;
  float silk=0.;
  if(textile==1.) {
    silk=1.;
    knit=.58*sin(rows)*visible;
    fleck*=.41;
  } else if(textile==2.) {
    meshFilm=max(meshFilm,(1.-tape)*.96);
    mesh=meshKnit(grainKnit*vec2(179.,179.),.29,medium);
  } else if(textile==3.) {
    // The fine overlayer is backed by the opaque lining. Approximate
    // transmission into the lining with incidence-dependent attenuation.
    silk=.68;
    fleck*=.59;
    meshFilm=max(meshFilm,.28*(1.-tape));
  } else if(textile==4.) {
    knit=.83*sin(wale+rows)*visible;
    fleck*=1.28;
  } else if(textile==5.) {
    fleck+=.94*medium*yarn(woven*vec2(423.,26.));
  } else if(textile==6.) {
    // The grid follows grainKnit in the shared filtered fabric sample.
    knit*=.23;
    fleck*=.53;
  } else if(textile==7.) {
    fleck*=1.69;
    knit=.42*sin(wale-.89*rows)*visible;
  }
  vec4 strain=clothStrain(bound,stretch);
  float compression=smoothstep(.017,.316,strain.x)*(1.-smoothstep(.004,.012,aa));
  float slackY=smoothstep(.008,.238,strain.y);
  float slackX=smoothstep(.008,.238,strain.z);
  float taut=smoothstep(.04,.272,max(-strain.y,-strain.z));
  float torso=singlet ? .86*roll(y-1.077,.132)+.42*roll(y-1.274,.083)
    : roll(y-1.207,.041)+.68*roll(y-1.326,.049);
  float pressure=jersey ? torso : .77*roll(y-.855,.066)+.36*roll(y-.764,.049);
  float angle=67.*y+26.*ax+16.*p.z;
  float line=y+.012*sin(16.*ax-14.*p.z)+.009*sin(24.*p.z+4.*ax)
    +.008*sin(29.*ax+.73*sin(y*44.));
  if(!jersey) {
    float fan=.036*smoothstep(.006,.157,ax)*front+.021*back*sin(17.*ax);
    line-=fan+.009*front*sin(21.*ax+36.*y);
  }
  float wave=sin((jersey ? 247. : 197.)*line+.73*sin(117.*line)+.73*sin(angle));
  float diagonal=sin(189.*ax+47.*y-29.*p.z+.62*sin(29.*y+11.*ax));
  float weaveBias=sin(113.*y-93.*ax+51.*p.z+.78*sin(angle));
  float fold=(.134+.89*compression)*(.27+.73*pow(abs(sin(23.*ax+12.*y)),2.))*pressure;
  if(!jersey) fold*=mix(.59,1.,smoothstep(.027,.126,ax))*(1.-.27*side);
  // A supported, stretched front stays smooth. Gather the slack into
  // the side inserts and the strip just above the elastic instead.
  if(jersey && !singlet) {
    float held=smoothstep(.069,.124,p.z)*smoothstep(1.193,1.219,y)
      *(1.-smoothstep(1.312,1.356,y));
    fold*=1.-.97*held;
  }
  fold*=1.-smoothstep(.003,.011,aa);
  float relief=wave*(.58+.51*slackY)+.59*slackX*diagonal+.67*strain.w*weaveBias;
  float gainKnit=fold*(1.-.77*tape)*(1.-.39*taut);
  float ripple=relief*gainKnit;
  float crease=roll(relief+.83,.38)*fold;
  float rolled=roll(belt+.009,.0023)+roll(belt-.005,.0025);
  // The waist compresses to a few pixels at the front of a deep
  // squat. Filter along the rib phase itself. An average footprint
  // over the whole pattern misses foreshortening across a single rib.
  float ribPhase=1248.*belt;
  vec2 ribAxis=knitGrad(ribPhase);
  float span=length(ribAxis);
  float resolved=band*exp(-.109*span*span)*(1.-smoothstep(1.14,2.76,span));
  float channel=sin(ribPhase)*resolved;
  vec2 ribSlope=.000093*cos(ribPhase)*resolved*ribAxis;
  float tack=roll(belt+.0021,.0021)*roll(panelSide,.0035);
  float cup=jersey && !singlet && !tracker ? front*roll(y-1.275,.074)*roll(ax-.087,.082) : 0.;
  float tension=stretch*roll(y-1.293,.119)*smoothstep(.051,.154,ax)*front;
  float stress=.41*tension+.039*cup+.034*taut;
  float slash=roll(seam-.002,.002)*sin(359.*y+.7*sin(p.z*72.))*medium;
  // A narrow double seam holds the contrasting inset. The coarse stripe
  // and edge binding survive when individual fibres become subpixel.
  float stripe=lineWeight(panelSide+.004,.00115,lineAA)*(1.-band)*
    (1.-smoothstep(.0,.003,underarm));
  float flecked=seamThread*(.83+.17*bartack*visible);
  float highlight=clamp(.78*pipe+.48*stripe+.36*flecked,0.,1.);
  vec3 bindingKnit=dyed*.53;
  vec3 sideKnit=dyed*.584+vec3(.004,.006,.008);
  vec3 bodyKnit=dyed*(1.+.07*front-.08*back);
  vec3 swatch=mix(bodyKnit,sideKnit,max(.93*side, .54*yoke));
  swatch=mix(swatch,bindingKnit,max(band*.78,edge));
  swatch*=1.-.24*creaseWell-.076*trim+.107*knit+.096*tape*rib*visible+.209*fleck+.05*ripple-.08*crease;
  swatch*=1.-.52*mesh*meshFilm-.039*slash;
  swatch*=1.-.12*dart-.083*rolled+.046*channel+.173*tack+stress;
  if(textile==3.) {
    float faceOn=abs(dot(normalize(vViewPosition),normalize(vNormal)));
    swatch*=.66+.34*(1.-smoothstep(0.,.85,faceOn));
    swatch+=dyed*.13*(1.-tape);
  }
  vec3 piping=mix(dyed,vec3(.68,.74,.71),.55);
  swatch=mix(swatch,piping,highlight*.67);
  vec3 finishYarn=clothSurface(grainKnit,textile,abs(dot(normalize(vViewPosition),normalize(vNormal))));
  diffuseColor.rgb=swatch*mix(1.,finishYarn.x,.77)*(panel.w<0. ? .91 : 1.);
  float heightKnit=.00031*tape+.00016*flecked+.000038*knit+.000046*tape*visible*rib;
  heightKnit+=.00043*roll(d-.003,.0023)+.000091*heather-.00044*mesh*meshFilm+.00018*stripe;
  heightKnit+=-.00009*slash+.75*finishYarn.y;
  // Strain already contains derivatives. Differentiate the three
  // continuous fold phases and apply the measured loads afterwards.
  // Differentiating the load itself draws a line at a triangle edge.
  vec2 waveGrad=(.58+.51*slackY)*knitGrad(wave)+.59*slackX*knitGrad(diagonal)
    +.67*strain.w*knitGrad(weaveBias);
  waveGrad*=.00164*gainKnit+.00054*crease*(relief+.83)/(.38*.38);
  heightKnit+=.00041*dart-.00025*rolled+.00044*tack;
`;

export function knit(top:boolean,field:ReturnType<typeof bindContours>,color:Color,atlas:{value:number},singlet:boolean,tracker=false,cut?:Underwear,overlay=false) {
  const material=new MeshPhysicalMaterial({
    roughness:.7,sheen:.35,sheenColor:new Color(.26,.26,.26),sheenRoughness:.65,
    anisotropy:.14,
  });
  const layer=top ? "top" : "bottom";
  const textile={value:0},grain=clothGrain(),printing=clothPrint(layer);
  material.customProgramCacheKey=()=>cut ? (top ? "bra" : "brief") : tracker ? "tracker-vest" : singlet ? "training-singlet" : top ? "training-top" : "training-shorts";
  // When the shoulder lifts or the leg closes about the hip, the cloth
  // follows a longer path than the skin. Carry the facing and all folded
  // rows together along the backing normal, including in the shadow pass.
  function dress(shader:WebGLProgramParametersWithUniforms) {
    contourShader(shader,field);
    if(top) shader.uniforms.elasticFit=field.elastic;
    const flags=top ? "#define KNIT_TOP\nattribute vec3 strapSeat;\n" : "#define ELASTIC_EDGE\n";
    shader.vertexShader=flags+"#define KNIT_SEAM\nattribute vec3 lining; attribute vec4 pattern;\n"+
      shader.vertexShader.replace("void main() {",(top ? pressureGLSL : "")+"void main() {").replace("#include <project_vertex>",`
        float ax=abs(pattern.x),y=pattern.y,z=pattern.z;
        #ifdef KNIT_TOP
          vec3 drive=bladeDrive[pattern.x>0. ? 0 : 1];
          float cap=smoothstep(.078,.117,ax)*smoothstep(1.389,1.457,y);
          float rear=1.-smoothstep(-.014,.061,z);
          float strap=.00046+drive.z*(.0006+.00092*rear);
          float rib=1.-smoothstep(1.191,1.227,y);
          // The turned hem shortens on the inside of the armhole
          // as the shoulder rotates. Leave room for the return.
          float inside=shoulderPatch(vec3((ax-.165)/.045,(y-1.309)/.042,(z-.012)/.056));
          float underarm=(.00026+.00044*max(drive.z,drive.y))*inside;
          float give=cap*strap+underarm+.00051*rib*drive.y*(1.-smoothstep(.016,.052,pattern.w));
          // Follow the same local compression as the rendered skin.
          // The backing, face and turned rows share the contact offset.
          if(strapSeat.z>0.) {
            float pinch=indentation(position,vec2(strapSeat.y,0.));
            give=mix(give,strapSeat.x-pinch,strapSeat.z);
          }
        #else
          float press=1.-(pattern.x>0. ? hipRoll.z : hipRoll.w);
          float front=smoothstep(.044,.121,z);
          float fold=foldedLeg[pattern.x>0. ? 1 : 0][0].w;
          float leg=smoothstep(.66,.723,y)*(1.-smoothstep(.816,.889,y));
          float rear=1.-smoothstep(.003,.075,z);
          float hip=(1.-smoothstep(.009,.066,ax))*smoothstep(.972,1.024,y);
          float easeBack=rear*max(press*.67,fold)*(1.-smoothstep(.661,.733,y));
          float rim=smoothstep(.973,1.019,y)+(1.-smoothstep(.651,.704,y));
          float give=press*(.00128*front*leg+.00103*hip*rear+.00048*front*rim)+.00088*easeBack;
        #endif
        transformed+=knitAxis*give;
        #include <project_vertex>`);
  }
  const depth=new MeshDepthMaterial({depthPacking:RGBADepthPacking});
  depth.customProgramCacheKey=()=>top ? "knit-depth-upper" : "knit-depth-lower";
  depth.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace("#ifdef USE_DISPLACEMENTMAP",
      "#if defined(USE_DISPLACEMENTMAP) || defined(USE_SKINNING)");
    dress(shader);
    trunkLight(shader,true,true);
  };
  material.onBeforeCompile=shader=>{
    dress(shader);
    trunkLight(shader,true);
    shader.fragmentShader="varying vec3 clothCourse;\n"+shader.fragmentShader;
    clothLoad(shader);
    grain.shader(shader);
    shader.uniforms.dyed={value:color};
    shader.uniforms.showLegs=atlas;
    shader.uniforms.textile=textile;
    if(cut) {
      shader.uniforms.finishing=underwearFinish(cut,overlay);
      shader.uniforms.decoration=field.trim;
      shader.vertexShader="attribute vec2 tapeWidth; varying vec2 measuredEdge;\n"+
        shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nmeasuredEdge=tapeWidth;");
    }
    shader.vertexShader="#define KNIT_COURSE\nvarying vec3 clothCourse;\nattribute vec4 knitCut; varying vec4 panel,layoutKnit; varying vec3 bound;\n"+shader.vertexShader.replace(
      "#include <begin_vertex>","#include <begin_vertex>\npanel=pattern;bound=position;layoutKnit=knitCut;");
    shader.fragmentShader=knitGLSL+(cut ? "uniform vec3 finishing; uniform float decoration; varying vec2 measuredEdge;\n" : "")+`
      const bool jersey=${top ? "true" : "false"};
      const bool singlet=${singlet ? "true" : "false"};
      const bool tracker=${tracker ? "true" : "false"};
      `+shader.fragmentShader.replace("#include <color_fragment>","#include <color_fragment>"+(cut ? underwearKnit : fineKnit))
      .replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughness+finishYarn.z+.085*tape-.038*knit+.087*vents+.082*fleck-.127*highlight,.24,.96);
      `).replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
        vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
        vec3 u=cross(dy,normal),v=cross(normal,dx);
        float det=dot(dx,u);
        // Differentiate the resolved wave analytically so the filter
        // footprint never appears as a ridge along a triangle boundary.
        float inverseArea=sign(det)/max(abs(det),1.e-11);
        vec3 ribs=(ribSlope.x*u+ribSlope.y*v)*inverseArea;
        vec2 heightGrad=knitGrad(heightKnit)+waveGrad;
        vec3 slope=(heightGrad.x*u+heightGrad.y*v)*inverseArea;
        vec3 seamSlope=-.00051*(creaseGrad.x*u+creaseGrad.y*v)*inverseArea;
        slope+=seamSlope*inversesqrt(1.+dot(seamSlope,seamSlope)/.035);
        slope+=ribs*inversesqrt(1.+dot(ribs,ribs)/.0144);
        float micro=1.-smoothstep(.0018,.0046,aa);
        normal=normalize(normal-slope*micro/max(1.,length(slope)*1.79));`)
      .replace("#include <lights_physical_fragment>",`#include <lights_physical_fragment>
        // A scalar texture coordinate can wrap at the inseam or change
        // charts at the hip. Its screen derivative is discontinuous. Use
        // the transported course and the selected material’s bias instead.
        #ifdef USE_ANISOTROPY
        vec3 weft=clothCourse-normal*dot(normal,clothCourse);
        if(dot(weft,weft)>.0001) {
          weft=normalize(weft);
          material.anisotropyT=weft*anisotropyV.x+cross(normal,weft)*anisotropyV.y;
        }
        #endif
        ${fiberFrame}`);
    printing.shader(shader,"grainKnit",cut ? "(liningBrief ? 0. : 1.-.94*tape)" : "1.-.87*tape");
  };
  return {
    material,depth,
    finish(profile:Profile) {
      const f=getFabricIndex(profile,layer);
      printing.set(profile);
      textile.value=f;
      grain.set(f);
      const settings=fabrics[f]!;
      material.metalness=f===35 ? .87 : f===26 ? .62 : 0;
      material.roughness=.78*settings.roughness+.22*.45;
      material.sheen=settings.sheen+.18*(.58-settings.sheen);
      material.sheenRoughness=settings.sheenRoughness;
      material.sheenColor.setHex(0xf5eddf).lerp(color,.63);
      material.anisotropy=settings.anisotropy;
      material.anisotropyRotation=settings.rotation;
    },
  };
}
