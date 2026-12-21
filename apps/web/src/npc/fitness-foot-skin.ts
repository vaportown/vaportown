import type { Vector2, Vector4, WebGLProgramParametersWithUniforms } from "three";
import { digits, nailBeds, nailCut } from "./fitness-foot-shape";

const anchors=new Float32Array(digits.flatMap(d=>[d.x*1000-197,d.base*1000]));
const dimensions=new Float32Array(digits.flatMap(d=>[d.width,d.plate,d.nail,.64*(d.end-d.base)]).map(d=>d*1000));
const limits=new Float32Array(nailBeds.flatMap(d=>[d.edge,d.center,d.reach(0),d.reach(1)]).map(d=>d*1000));

// Distances are millimetres in the same chart used to attach the nail
// plates. Displacement follows the pose. Only the finer folds and
// colour variations are evaluated in the fragment stage.
const relief=`
  uniform vec4 solePressure[2];
  uniform vec2 soleFlexion;
  uniform vec4 digitSizes[5];
  uniform vec2 extensorAnchors[5];
  uniform vec4 nailBounds[5];
  varying vec4 soleDigit;
  // Distance to the proximal and distal margins at a given lateral
  // offset. Clamp at the corner, where the side wall takes over.
  float nailArc(float span) {
    float a=min(1.,span);
    a*=a;
    return ${nailCut.arch}*a+${nailCut.corner}*a*a*a*a;
  }
  float footHill(float u) {return exp(-u*u);}
  float footFold(float u,float w) {
    return footHill(u/w)-.31*footHill((u-.96*w)/(1.36*w));
  }
  float footDetail(vec3 bind,inout vec3 dye,inout float rough) {
    vec3 v=1000.*vec3(abs(bind.x),bind.yz);
    float u=v.x-197.,h=v.y,z=v.z;
    vec4 signal=bind.x<0. ? solePressure[1] : solePressure[0];
    float point=bind.x<0. ? soleFlexion.y : soleFlexion.x;
    float heel=signal.x,ball=signal.y,bend=signal.z,flex=signal.w;
    float tension=ball*bend;
    float resolution=length(fwidth(v))*.66;
    float broad=1.-smoothstep(1.42,4.63,resolution);
    float close=1.-smoothstep(.45,1.63,resolution);
    float near=1.-smoothstep(.108,.391,resolution);
    float gate=1.-smoothstep(85.,112.,h);
    float pigment=tissueTone.x;
    float age=tissueTone.y;
    float form=tissueTone.z;
    float m=0.;
    vec3 initial=dye;
    float baseRough=rough;

    float plantar=1.-smoothstep(6.8,24.,h);
    float toeSide=1.-smoothstep(5.,21.,h);
    float lateral=smoothstep(-21.,39.,u);
    float instep=smoothstep(6.,38.,h)*smoothstep(16.,88.,z);
    float fore=smoothstep(69.,118.,z);
    float back=1.-smoothstep(-9.,35.,z);
    float grain=sin(u*.53+.24*z)+.39*sin(u*.295-z*.72+1.);
    vec3 sampleP=bind*vec3(1.,.76,.84)+vec3(.134,.11,.156);
    vec3 variations=texture(dermalMap,sampleP*3.9).xyz-.5;
    vec3 flecks=texture(dermalMap,sampleP*11.83).xyz-.5;
    float blush=variations.x+.61*flecks.y;
    float heelPad=back*footHill(u/26.);
    float heads=footHill((z-132.+.182*u)/22.);
    float medial=footHill((u+26.)/18.)*footHill((z-138.)/21.);
    float fifth=footHill((u-36.)/15.)*footHill((z-121.)/16.);
    float cushion=.88*heelPad+.57*heads+.41*medial+.34*fifth;
    float support=heelPad*heel+ball*heads;
    float inside=plantar*(1.-lateral)*footHill((z-63.)/39.);
    vec3 bare=mix(vec3(.62,.343,.255),vec3(.334,.146,.102),pigment);
    float sole=mix(plantar,toeSide,smoothstep(141.,166.,z));
    // The lighter plantar skin rises in a soft arc at the heel.
    // Keep the pressure creases localized beneath that transition.
    float border=h+.13*abs(u)+.074*z+.52*grain+.94*blush;
    float tint=mix(sole,1.-smoothstep(2.,38.,border),back);
    dye=mix(dye,bare,tint*(.13+.41*pigment));
    float relief=cushion*(1.-.46*support);
    dye*=1.-vec3(.014,.197,.209)*sole*relief;
    dye+=sole*relief*vec3(.027,.002,.001);
    dye*=1.+sole*(vec3(.067,.131,.104)*blush+.028*grain);
    // The plantar side retracts as the ankle points, while the
    // stretched instep loses its folds. Dorsiflexion reverses it.
    float slack=clamp(.5+.71*point-.27*flex-.14*bend,.16,1.22);
    // The loaded heel is round and pale at its centre, with a warmer
    // margin. A diagonal group of folds wraps around the medial arch.
    float footprint=length(vec2(u/24.,(z+1.)/28.));
    float curve=footHill((footprint-1.08)/.257);
    float archFold=z-35.+.514*u-.021*u*u+.27*grain+.51*variations.y;
    float flexLines=footFold(archFold,1.11)+.69*footFold(archFold-5.2,.73)
      +.43*footFold(archFold+5.7+.16*u,.64);
    float gather=z-65.+.26*u-.008*u*u+.41*grain+.64*variations.y;
    float shortLines=.82*footFold(gather+.17*u,.716)+.59*footFold(gather-4.6,.58)
      +.39*footFold(gather-9.1+.07*u,.53)+.46*footFold(gather+6.42-.34*u,.61);
    float flexion=(flexLines+.75*shortLines)*plantar*(1.-smoothstep(2.,29.,u))*(.257+.54*slack+.26*age);
    m+=.284*relief*sole-.296*flexion*close;
    float heelCollar=back*footHill((h-13.+.05*u+.19*grain)/7.);
    float bunched=heelCollar*close*(.33+.44*heel+.27*age);
    float outer=h-17.+.12*z+.078*u+.42*grain+.6*variations.y;
    float foldsAtHeel=footFold(outer,.65)+.68*footFold(outer-3.38-.14*u,.69)
      +.43*footFold(outer+2.94,.58)+.37*footFold(outer+5.7-.07*u,.51);
    m-=.139*foldsAtHeel*bunched;
    dye*=1.-vec3(.076,.159,.125)*bunched*foldsAtHeel;
    dye*=1.-sole*curve*vec3(.034,.103,.086)-flexion*close*vec3(.122,.197,.166);
    dye+=sole*heelPad*footHill(footprint/.85)*vec3(.036,.019,.011);
    dye+=sole*support*vec3(.017,.029,.022)-vec3(.013,.011,.007)*inside;
    dye*=1.-sole*curve*vec3(.019,.082,.076);
    // Fine skin ridges sweep around the heel and change direction
    // under the ball. Their contrast falls away beyond macro views.
    float splay=u+2.8*sin(.159*z)+2.54*variations.y;
    float tracks=mix(25.*footprint,z+.011*splay*splay,smoothstep(16.,106.,z));
    float ridgePhase=11.91*tracks+1.37*grain+.46*flecks.x;
    float ridges=sin(ridgePhase)*(1.-smoothstep(1.15,2.81,fwidth(ridgePhase)));
    m+=.026*sole*near*ridges;
    rough+=.039*instep+.074*sole+.038*(heelPad+heads)*(1.-instep);
    float bow=z-.012*u*u+.54*grain;
    float soleLines=footFold(bow-107.+2.*tension,1.12)+.47*footFold(bow-102.,.826)
      +.73*footFold(z-87.-.39*u+.29*grain,.614);
    float sulcus=z-167.+16.8*smoothstep(-11.,48.,u)-1.68*footHill((u+6.)/11.)+.25*grain;
    float headRoll=footFold(sulcus,.94)+.53*footFold(sulcus+3.3,.66);
    float creases=(soleLines*(.36+.52*slack)+headRoll*(.78+.26*point-.19*bend))*sole*(.81+.26*age);
    float padBorder=sole*(footHill((sulcus+4.1)/6.3)+.41*footHill((sulcus-1.)/14.));
    dye*=1.-vec3(.077,.171,.153)*padBorder;
    m-=.32*creases*close;
    dye*=1.-creases*close*vec3(.135,.23,.202);

    // Two depressions flank the raised Achilles. The crease across
    // the front deepens as the shin approaches the dorsum.
    float cord=footHill((u+1.1)/6.15);
    float ankle=smoothstep(24.,62.,h);
    float rear=1.-smoothstep(-23.,-7.,z);
    float heelRim=rear*footHill((h-33.+.014*u*u)/9.);
    float reach=h-66.+.027*u*u+3.4*point+.42*grain;
    float pucker=(footFold(reach,1.15)+.67*footFold(reach+4.3,.89)
      +.39*footFold(reach-7.9+.19*u,1.33))*rear*point*(1.-.41*cord)*broad;
    m-=.37*pucker;
    dye*=1.-pucker*vec3(.103,.162,.149);
    m+=rear*ankle*((1.21+.38*tension-.48*point)*cord-.34*footHill((abs(u)-9.2)/4.1));
    dye*=1.-.051*rear*ankle*(1.-cord);
    float notch=h-78.-.021*u*u+2.95*flex+.31*grain;
    float folds=footFold(notch,1.13)+.6*footFold(notch+4.4,.91)
      +.43*footFold(notch-5.-.168*u,.676);
    float hinge=folds*(.139+.21*age+.69*flex)*smoothstep(32.,58.,z)*(1.-smoothstep(75.,98.,z));
    float rings=heelRim*(.092+.14*age)*sin(.99*h+.16*u+.37*grain);
    m-=.416*hinge*broad+.114*rings*close;
    dye*=1.-vec3(.11,.163,.158)*(hinge*broad+rings*close);

    // Extensor tendons and small superficial veins fan over the
    // metatarsals and continue towards the individual toes.
    float run=smoothstep(31.,80.,z)*(1.-smoothstep(123.,151.,z));
    float fan=0.,outline=0.;
    for(int i=0;i<5;i++) {
      float k=float(i);
      vec2 anchor=extensorAnchors[i];
      float span=smoothstep(28.,anchor.y,z);
      float line=mix(-7.+5.5*k,anchor.x,span);
      line+=1.33*sin((z-70.)*.055+1.521*k)*sin(3.14159*span);
      float diff=(u-line+.12*grain)/(3.29-.153*k);
      fan+=footHill(diff)*(.94-.116*k);
      outline+=footHill(diff-1.54)*(.66-.092*k);
    }
    // The displaced surface already carries the load from toe-off.
    // Keep this narrower shading term centred on the same tendons.
    float tendon=instep*run*(.36+.372*form+.128*flex+.26*tension);
    m+=tendon*(.438*fan-.159*outline);
    rough+=.017*tension*instep*run;
    dye*=1.-.047*outline*tendon;
    float vein=footHill((u+12.3-.083*(z-110.)-3.18*sin(z*.094)-.38*grain)/1.06);
    vein+=.67*footHill((z-93.+.281*u+2.45*sin(.17*u)+.27*grain)/.92);
    vein+=.4*footHill((u-14.7-.16*(z-98.)+3.7*cos(.118*z))/.769);
    vein*=instep*run*(.6+.48*form)*close;
    dye*=1.-vec3(.11,.042,.029)*vein;
    m+=.148*vein;

    float digit=smoothstep(.2,.96,soleDigit.w);
    float x=soleDigit.x,d=soleDigit.y*1000.,i=soleDigit.z;
    int id=int(clamp(i+.5,0.,4.));
    vec4 sizes=digitSizes[id],limits=nailBounds[id];
    float width=sizes.x,joint=sizes.w,lengthNail=sizes.y;
    float rel=d-joint+.97*x*x+.18*grain;
    float line=footFold(rel,.57)+.63*footFold(rel-1.9,.43)+.56*footFold(rel+2.,.423);
    float top=smoothstep(9.,18.,h)*digit*(1.-smoothstep(.55,.91,abs(x)));
    float ridge=footHill(rel/4.)*footHill(x/.95)*top;
    m+=.463*ridge-.37*line*top*close*(.61+.2*bend+.43*age);
    dye*=1.-vec3(.027,.105,.092)*ridge-vec3(.13,.254,.189)*line*top*close;
    float bed=d-limits.x;
    float lateralNail=abs(width*x-limits.y);
    float backNail=lengthNail*(1.-nailArc(lateralNail/limits.z))-bed;
    float tipNail=bed-lengthNail*nailArc(lateralNail/limits.w);
    float turn=nailArc(1.);
    float t=clamp((1.-turn-bed/lengthNail)/(1.-2.*turn),0.,1.);
    float arc=2.*t-1.;
    float sideNail=sizes.z*(${nailCut.extent}+${nailCut.taper}*t-${nailCut.round}*arc*arc*arc*arc-${nailCut.fall}*float(id))-lateralNail;
    float rim=min(sideNail,min(backNail,tipNail));
    float roof=digit*smoothstep(8.6,14.2,h);
    float cuticle=footHill((rim+.156)/(.306+.23*resolution))*roof;
    float edge=footHill((rim+.741)/.536)*roof*smoothstep(-.4,1.5,tipNail);
    m+=(.249*edge-.163*cuticle)*broad;
    dye*=1.-vec3(.262,.408,.388)*cuticle*broad-.081*edge;
    float wall=footHill((abs(x)-.78)/.256)*digit*(1.-smoothstep(14.,23.,h));
    dye*=1.-vec3(.113,.166,.143)*wall*smoothstep(.3,5.5,d);
    float flesh=digit*fore*(1.-smoothstep(9.,18.,h));
    float under=footFold(rel-.46,.759)+.45*footFold(rel+2.9,.49);
    float mound=footHill((d-.39*joint)/(.43*joint))*footHill(x/.94);
    float imprint=under*flesh*(.63+.24*age+.38*point);
    m+=flesh*mound*.249-.32*imprint*close;
    dye*=1.-imprint*close*vec3(.223,.357,.292)-mound*flesh*vec3(.023,.169,.142);
    float swirl=length(vec2(width*x,d-.48*joint));
    float padPhase=13.36*swirl+.51*grain;
    m+=flesh*near*.032*sin(padPhase)*(1.-smoothstep(1.11,2.82,fwidth(padPhase)));
    // Fade the specular response with the relief. A change of gloss
    // at the foot border draws a hard line across the lower shin.
    rough=mix(baseRough,rough,gate*broad);
    dye=mix(initial,dye,gate*broad);
    return .001*m*gate*broad;
  }
`;

export function footLight(shader:WebGLProgramParametersWithUniforms,signals:Vector4[],plantar:Vector2) {
  shader.uniforms.digitSizes={value:dimensions};
  shader.uniforms.extensorAnchors={value:anchors};
  shader.uniforms.nailBounds={value:limits};
  shader.uniforms.soleFlexion={value:plantar};
  shader.uniforms.solePressure={value:signals};
  shader.vertexShader="attribute vec4 toePad; varying vec4 soleDigit;\n"+shader.vertexShader
    .replace("#include <begin_vertex>","#include <begin_vertex>\nsoleDigit=toePad;");
  shader.fragmentShader=shader.fragmentShader
    .replace(/void\s+main\s*\(\s*\)\s*\{/,relief+"\n$&")
    .replace("#include <normal_fragment_maps>",`
      skinHeight+=footDetail(browPoint,diffuseColor.rgb,roughnessFactor);
      #include <normal_fragment_maps>`);
}
