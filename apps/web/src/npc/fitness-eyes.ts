import type { WebGLProgramParametersWithUniforms } from "three";
import { eyeModel, irisIrradiance, irisTransport } from "./fitness-caustics";
import { stroma } from "./fitness-stroma";
import { rimGLSL } from "./fitness-lids";

// Vectors are in the rotating frame of each eye. The geometry spans
// the changing aperture. Keep the pigment plane fixed behind the apex
// and refract the view ray through the transparent cornea.
export function eyeLight(shader:WebGLProgramParametersWithUniforms) {
  const fields=`
    varying vec3 lidSpace,eyePoint,tear;
    varying mat3 eyeToView;
  `;
  shader.vertexShader=fields+`
    attribute vec3 orbital,margin;
    uniform vec3 ocularAxis[2];
  `+shader.vertexShader.replace("#include <begin_vertex>",`
    #include <begin_vertex>
    lidSpace=position;
    tear=margin;
    vec3 aim=ocularAxis[position.x>0.?0:1];
    vec3 rightEye=normalize(cross(vec3(0.,1.,0.),aim));
    vec3 upEye=cross(aim,rightEye);
    eyeToView=mat3(normalize(normalMatrix*rightEye),
      normalize(normalMatrix*upEye),normalize(normalMatrix*aim));
    eyePoint=(orbital*mat3(rightEye,upEye,aim))*1000.;
  `);
  shader.uniforms.irisFlux={value:irisIrradiance()};
  shader.fragmentShader=rimGLSL+irisTransport+fields+`
    uniform vec3 iris,eyeSkin;
    uniform float pupil,eyeBlink;
    float pigmentNoise(vec2 q) {
      vec3 p=fract(vec3(q.xyx)*vec3(.1343,.1171,.0937));
      p+=dot(p,p.yzx+19.17);
      return fract((p.x+p.y)*p.z);
    }
    float irisNoise(vec2 p) {
      vec2 a=fract(p),b=floor(p);
      a=a*a*(3.-2.*a);
      return mix(mix(pigmentNoise(b),pigmentNoise(b+vec2(1.,0.)),a.x),
        mix(pigmentNoise(b+vec2(0.,1.)),pigmentNoise(b+1.),a.x),a.y);
    }
    float streak(float d,float width) {
      return exp(-pow(abs(d)/width,2.));
    }
    ${stroma}
    float keyVisibility=1.;
  `+shader.fragmentShader.replace("#define getShadow areaShadow",`
    float eyeShadow(sampler2D imageMap,vec2 size,float intensity,float bias,float width,vec4 coord) {
      keyVisibility=areaShadow(imageMap,size,intensity,bias,width,coord);
      return keyVisibility;
    }
    #define getShadow eyeShadow
  `).replace("#include <color_fragment>",`
    #include <color_fragment>
    vec3 viewDir=isOrthographic ? vec3(0.,0.,1.) : normalize(vViewPosition);
    vec3 localView=viewDir*eyeToView;
    vec4 edge=rimDistance(lidSpace)*1000.;
    float pixel=min(2.,max(.04,length(fwidth(lidSpace))*620.));
    float coverage=smoothstep(-.22,.65+pixel,min(edge.z,edge.w));
    vec3 capNormal=normalize(eyePoint-vec3(0.,0.,${eyeModel.centre.toFixed(6)}));
    float outerRadius=length(eyePoint.xy);
    float capCoverage=1.-smoothstep(5.52,6.05,outerRadius);
    vec3 lens=normalize(mix(normalize(eyePoint),capNormal,capCoverage));
    vec3 refraction=refract(-localView,lens,${eyeModel.eta.toFixed(8)});
    // A single effective aqueous interface before the pigment layer.
    float depth=clamp((eyePoint.z-${eyeModel.iris.toFixed(6)})/max(.2,-refraction.z),0.,5.1);
    vec2 hit=eyePoint.xy+refraction.xy*depth;
    float radius=length(hit);
    float smear=clamp(length(fwidth(hit))*.46,.054,.88);
    vec2 polar=hit/max(.01,radius);
    float side=step(0.,lidSpace.x);
    float seed=ocularTraits.x+21.046*side;
    float dark=1.-smoothstep(5.55-smear,6.13+smear,outerRadius);
    float lensArea=min(dark,1.-smoothstep(5.46-smear,5.78+smear,radius));
    vec3 pigment=irisColor(iris,polar,radius,pupil,seed,smear);
    // Keep the caruncle and crescent fold fixed in the lid opening
    // while the sclera and iris rotate below them.
    float level=(edge.y-edge.x)*.5+.27;
    float cup=edge.z+.36*level+.176*level*level;
    float granule=irisNoise(lidSpace.xy*3170.+side*13.);
    float ripple=.14*granule+.052*sin(level*5.6);
    float medial=(1.-smoothstep(4.19,5.47,cup+ripple))*coverage;
    float fold=streak(cup+ripple-4.44,.31);
    float pit=streak(cup-3.96,.19);
    float mound=streak(length(vec2(edge.z-3.11,level*.87)),1.15);
    float corner=exp(-max(0.,min(edge.z,edge.w))*.27);
    vec2 white=eyePoint.xy;
    float veins=vessels(white,seed,pixel);
    float marbling=irisNoise(white*.57+seed);
    float surfaceAge=ocularTraits.y;
    vec3 sclera=mix(vec3(.452,.438,.414),vec3(.369,.149,.127),.85*corner);
    sclera*=vec3(1.,.986,.985)-vec3(.023,.061,.116)*surfaceAge;
    sclera*=.926+.134*marbling;
    sclera*=1.-vec3(.113,.5,.49)*veins;
    vec3 cornerSkin=mix(vec3(.342,.079,.064),eyeSkin*vec3(.88,.5,.57),.31);
    cornerSkin*=.73+.16*granule+.47*mound+.55*fold-.34*pit;
    sclera=mix(sclera,cornerSkin,medial);
    lensArea*=1.-medial;
    float limb=streak(outerRadius-5.83,.507+.27*smear);
    sclera*=1.-limb*vec3(.59,.55,.48);
    diffuseColor.rgb=mix(sclera,pigment,lensArea);
    float roof=exp(-max(0.,edge.x-.22)/3.2);
    float base=exp(-max(0.,edge.y)/1.18);
    diffuseColor.rgb*=1.-vec3(.67,.75,.77)*roof;
    diffuseColor.rgb*=1.-vec3(.23,.32,.31)*base;
    diffuseColor.rgb*=1.-.38*corner;
    diffuseColor.rgb*=1.-.63*smoothstep(.72,.997,eyeBlink);
  `).replace("#include <opaque_fragment>",`
    // Fresnel reflection from the tear film, with the key reflected
    // across the iris and a wet glancing line along the lower lid.
    outgoingLight=max(vec3(0.),outgoingLight-.97*totalSpecular);
    outgoingLight*=.93-.23*lensArea-.3*roof;
    vec3 normalFilm=normalize(eyeToView*lens);
    vec3 ref=reflect(-viewDir,normalFilm);
    float fresnel=.023+.977*pow(1.-clamp(dot(normalFilm,viewDir),0.,1.),5.);
    vec3 source=normalize(vec3(-.38,.62,.68));
    vec3 energy=vec3(1.);
    #if NUM_DIR_LIGHTS > 0
      source=normalize(directionalLights[0].direction);
      vec3 keyColor=directionalLights[0].color;
      energy=keyColor/max(.15,max(keyColor.r,max(keyColor.g,keyColor.b)));
    #endif
    #if NUM_DIR_LIGHTS > 0
      // Replace direct diffuse shading from the bulging scleral
      // normal by irradiance arriving on the recessed iris plane.
      // Preserve the cast shadow and the indirect light from the room.
      vec3 frame=lightFrame(source*eyeToView);
      vec3 through=keyColor*keyVisibility*beam(frame,hit);
      #if NUM_DIR_LIGHTS > 1
        vec3 bounce=lightFrame(directionalLights[1].direction*eyeToView);
        through+=directionalLights[1].color*beam(bounce,hit);
      #endif
      vec3 direct=through*diffuseColor.rgb*RECIPROCAL_PI;
      float mixLight=lensArea*.91*smoothstep(.62,1.,1.-.35*eyeBlink);
      outgoingLight+=mixLight*(.81-.27*roof)*direct
        -mixLight*(.93-.23*lensArea-.3*roof)*reflectedLight.directDiffuse;
      // The limbal arc occurs across from the lit side. Redirect
      // part of the light at the rim into a broad, pale crescent.
      float angle=dot(frame.xy,polar);
      float path=streak(outerRadius-${eyeModel.limbus.toFixed(3)},.385+.23*smear);
      float arcLight=path*streak(frame.z-1.22,.67)*keyVisibility*(1.-roof)*(1.-base);
      float spread=streak(angle+1.,.195)-streak(angle-1.,.195);
      outgoingLight=max(vec3(0.),outgoingLight+energy*(.052*arcLight*spread));
    #endif
    float blur=clamp(pixel*.14,.01,.42);
    vec2 pane=(ref.xy-.86*source.xy)/vec2(.129,.097);
    float shape=max(abs(pane.x),abs(pane.y))+.077*length(pane);
    float spec=1.-smoothstep(.63-blur*3.,.99+blur*2.,shape);
    spec*=.46+.54*smoothstep(.015,.142+blur,abs(pane.x-.15));
    float fill=streak(length((ref.xy-vec2(.48,.3))/vec2(.11,.065)),.7+blur);
    float surface=smoothstep(-.23,1.,edge.x)*smoothstep(-.3,.43,ref.z)*(1.-.74*eyeBlink);
    float cavity=1.-.79*smoothstep(.37,2.61,-edge.x+.83);
    vec3 lighting=energy*(.072*fill+.816*spec);
    #ifdef USE_ENVMAP
      vec3 surroundings=getIBLRadiance(viewDir,normalFilm,.038);
      lighting+=min(surroundings,vec3(42.))*clamp(fresnel*1.53,.02,.24);
    #endif
    outgoingLight+=lighting*surface*cavity*(1.-.68*medial);
    float lake=streak(cup+ripple-4.47,.103+.14*pixel)*streak(level+.39,.78);
    float jewel=streak(level-.19,.236+.14*pixel)*streak(edge.z-3.44,.29);
    outgoingLight+=energy*medial*(.034+.39*lake+.149*jewel+.029*mound)*(1.-eyeBlink);
    if(tear.z>.5) {
      // Concave meniscus glints slide across the rim with the light.
      // Broaden and conserve the line at full-body distances.
      float upper=step(1.5,tear.z);
      float arc=tear.y;
      float water=(1.-smoothstep(.12,.49,arc));
      float small=irisNoise(vec2(tear.x*166.,arc*5.8+side*71.));
      vec3 h=normalize((viewDir+source)*eyeToView);
      float dry=1.-.64*water;
      float width=.058+.28*pixel;
      float centre=mix(.255-.055*h.y,.24+.052*h.y,upper)+.025*(small-.5);
      float oil=streak(arc-centre,width)*(.058/width);
      float glint=streak(lens.x-h.x,.23+.13*pixel);
      float channel=streak(lens.x+.32,.22);
      vec3 local=totalDiffuse/max(diffuseColor.rgb,vec3(.001));
      vec3 tint=mix(vec3(.255,.05,.038),eyeSkin*vec3(.97,.61,.63),.69);
      float cut=streak(arc-.56,.27);
      vec3 lower=tint*(.73+.42*arc+.09*small+.27*cut)*(.8+.2*dry);
      vec3 liner=mix(lower,lower*vec3(.26,.19,.21),upper);
      vec3 highlight=energy*oil*(.095+1.08*glint+.12*channel)*(.67+.55*small);
      highlight+=vec3(.035,.027,.022)*cut*(.22+.74*glint);
      outgoingLight=clamp(local,.126,1.25)*liner+highlight*mix(1.,.24,upper)*(1.-.75*eyeBlink);
    }
    outgoingLight*=1.-.59*smoothstep(.90,1.,eyeBlink);
    #include <opaque_fragment>
  `);
}
