import * as T from "three";

// A single periodic field shared by the entire cast. Sampling it in the
// bind frame avoids a visible join at the shoulder, ankle and UV seams.
// Hardware filtering attenuates the detail when the whole cast is shown.
let map:T.Data3DTexture|undefined;
export function dermalTexture() {
  if(map) return map;
  const size=48,data=new Uint8Array(size**3*4);
  let seed=713;
  for(let i=0;i<data.length;i++) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    data[i]=seed>>>24;
  }
  map=new T.Data3DTexture(data,size,size,size);
  map.generateMipmaps=true;
  map.minFilter=T.LinearMipMapLinearFilter;
  map.magFilter=T.LinearFilter;
  map.wrapS=map.wrapT=map.wrapR=T.RepeatWrapping;
  map.needsUpdate=true;
  return map;
}

// Optical color variation and surface relief are separate. Dark spots
// stay flat. The flesh around a joint has a broader color transition
// than the small creases in the surface. This is a shading model.
const structure=`
  uniform highp sampler3D dermalMap;
  uniform vec4 tissueTone,neckPose;
  uniform vec3 bladeDrive[2];
  varying float elasticIndent;
  float hill(float t) { return exp(-t*t); }
  float ridge(vec2 p) { return exp(-dot(p,p)); }
  // Compare lengths of the two posed unit tangents in the fitted
  // surface. The traceless part of this metric encodes anisotropic
  // compression. A rigid turn, zoom, or uniform scale contributes zero.
  vec3 surfaceRelief(vec3 sx,vec3 sy,vec3 rx,vec3 ry,vec3 g,vec3 n) {
    float dx=max(length(sx),1.e-9);
    vec3 u=sx/dx;
    float skew=dot(sy,u);
    vec3 across=sy-skew*u;
    float dy=max(length(across),1.e-9);
    vec3 v=across/dy;
    vec3 a=rx/dx,b=(ry-skew*a)/dy;
    float xx=dot(a,a),yy=dot(b,b);
    vec2 strain=vec2(xx-yy,2.*dot(a,b))/max(1.e-7,xx+yy);
    vec2 projection=vec2(dot(u,g),dot(v,g));
    vec2 warp=vec2(dot(strain,projection),dot(vec2(strain.y,-strain.x),projection));
    vec3 change=(u*warp.x+v*warp.y);
    // Sharpen across compressed lines, flatten along the direction of
    // stretch. Keep the response bounded even on a tight elbow fold.
    return g+.84*(change-n*dot(n,change));
  }
  vec3 bodyPigment(vec3 p,vec3 registered,out float height,out float rough,out float grain) {
    float pigmentation=tissueTone.x;
    float age=tissueTone.y;
    float muscle=tissueTone.z;
    float freckle=tissueTone.w;
    float x=abs(p.x),y=p.y,z=p.z;
    float f=smoothstep(.018,.098,z);
    float back=1.-smoothstep(-.071,-.022,z);
    float depth=length(fwidth(p));
    vec3 seed=vec3(.39,.21,.18)*pigmentation;
    vec4 broad=texture(dermalMap,p*.63+seed)-.5;
    vec4 fine=texture(dermalMap,p*2.28+seed)-.5;
    vec4 spot=texture(dermalMap,p*8.75+seed)-.5;
    vec4 micro=texture(dermalMap,p*19.6+seed)-.5;
    float freckles=smoothstep(.422-.062*freckle,.476-.036*freckle,spot.a)*min(1.,freckle*2.);
    float pigment=(broad.x+.84*fine.x+.74*spot.y+.65*micro.b);
    float blood=broad.y+.71*fine.y+.62*spot.z;
    float hand=smoothstep(.419,.51,x);
    float elbow=ridge(vec2((x-.351)/.054,(y-1.21)/.062));
    float kneecap=hill((y-.517)/.056)*f;
    float collar=hill((y-1.412-.15*x)/.034)*f;
    float trap=hill((y-1.389)/.067)*hill((x-.183)/.065);
    float joint=.55*hand+elbow+.69*kneecap+.42*trap;
    float inner=hill((x-.172)/.043)*hill((y-1.31)/.059);
    float mottling=.23*pigment+.39*freckles+.073*joint;
    vec3 color=vec3(1.)-mottling*vec3(.29,.47,.54);
    color+=vec3(.028,-.107,-.072)*(blood+.66*joint+.32*collar);
    color*=1.-.052*inner;
    float tiny=1.-smoothstep(.001,.004,depth);
    height=.000093*fine.w;
    grain=.000127*spot.x+.000132*micro.x*tiny;
    rough=.055*broad.z+.065*fine.z+.09*micro.z+.024*age+.026*joint;
    // The tendon at the elbow, the wrist and the front of the bent knee.
    float forearm=(x-.352)*.51-(y-1.208)*.52+(z-.019)*.687;
    float outwards=(x-.352)*.74+(y-1.208)*.67;
    float crease=hill((forearm-.032+.23*outwards)/.0041)+
      .68*hill((forearm-.04+.29*outwards)/.0027);
    // Dermal relief and vascular colour continue from the soft side
    // of the forearm through the carpus. Restrict the flexion creases
    // to the palm. A circular mask reads as a tight band on the wrist.
    if(x>.331 && y<1.22) {
      vec3 q=vec3(abs(registered.x),registered.yz)*1.e3-vec3(480.22,1078.43,190.63);
      float u=dot(q,vec3(.42652,-.50324,.75155));
      float w=dot(q,vec3(.50429,-.55748,-.65948));
      float d=dot(q,vec3(.75085,.66028,.016));
      float gate=smoothstep(-124.,-82.,u)*(1.-smoothstep(15.,53.,u));
      float dorsal=smoothstep(-2.,11.,d+.043*u);
      float knot=2.1*sin(.051*u+sign(p.x))+.61*fine.g+.54*spot.z;
      float trunk=w-14.+.075*u+knot;
      float spur=w-6.-.31*u+.64*knot;
      float flow=hill(trunk/1.87)+.64*hill(spur/1.52)*hill((u+9.)/32.);
      float cords=hill((w-5.4+.047*u)/4.1)+.78*hill((w+4.3+.023*u)/3.8);
      float flexors=hill((w+14.-.09*u)/4.7)+.81*hill((w-16.+.064*u)/4.6);
      float strength=(.23+.38*muscle+.37*age)*gate;
      color*=1.-strength*dorsal*flow*vec3(.1,.032,.047);
      height+=strength*(.00039*dorsal*flow+.00058*mix(flexors,cords,dorsal));
      float fineScale=smoothstep(-159.,-82.,u);
      grain*=1.-.31*fineScale;
      rough+=.042*(1.-fineScale)*smoothstep(-200.,-137.,u)+.016*fineScale;
    }
    float kneeline=hill((y-.477+.21*(x-.138))/.004)+.58*hill((y-.47+.27*(x-.138))/.003);
    float lines=elbow*crease*f+.76*kneecap*kneeline;
    color*=1.-lines*(.038+.047*age);
    height-=lines*(.00039+.00031*age);
    float fore=smoothstep(.02,.093,forearm)*(1.-smoothstep(.182,.242,forearm))*smoothstep(.312,.38,x);
    float tendon=hill((outwards-.015+.042*forearm)/.008)+.72*hill((outwards+.014-.054*forearm)/.009);
    height+=muscle*.0011*fore*tendon;
    // The tendon behind the ankle and the tibial crest are soft ridges.
    height+=muscle*(.0019*back*ridge(vec2((x-.184)/.011,(y-.172)/.093))
      +.0015*f*ridge(vec2((x-.137+.06*(y-.435))/.012,(y-.34)/.164)));
    // Landmarks cross the two skin meshes. Taper them continuously in
    // bind space. The clavicle sweeps from sternum to shoulder and the
    // deltopectoral groove descends toward the upper arm.
    float collarY=1.393+.109*x+.0034*sin(49.*x+.5);
    float wing=smoothstep(.002,.039,x)*(1.-smoothstep(.115,.168,x));
    float loss=.36+.64*muscle;
    float clavicle=(.0028*hill((y-collarY)/.011)-.001*hill((y-collarY-.018)/.014))*wing;
    float notch=ridge(vec2(x/.011,(y-1.401)/.013));
    float groove=ridge(vec2((x-.144+.48*(y-1.339))/.012,(y-1.339)/.061));
    float deltoid=ridge(vec2((x-.201+.51*(y-1.343))/.031,(y-1.343)/.056));
    height+=loss*f*(clavicle-.0019*notch-.0022*groove+.0032*deltoid);
    float side=smoothstep(.075,.121,x)*(1.-smoothstep(.137,.189,x));
    float arc=y-.43*(x-.103)+.004*sign(p.x);
    float slip=hill((arc-1.231)/.013)+.81*hill((arc-1.196)/.013)+.68*hill((arc-1.161)/.014);
    height+=side*muscle*f*.0021*slip;
    float backLine=ridge(vec2((x-.058+.24*(y-1.32))/.013,(y-1.32)/.066));
    float scapula=ridge(vec2((x-.093-.28*(y-1.303))/.047,(y-1.303)/.062));
    height+=loss*back*(.0036*scapula-.0013*backLine);
    float armAxis=(x-.181)*.67-(y-1.398)*.743;
    float along=(x-.181)*.743+(y-1.398)*.67;
    float division=hill((z-.022+.06*along)/.009)*hill((armAxis-.157)/.061)*smoothstep(.161,.241,x);
    height-=.00155*division*muscle;
    color*=1.-loss*(.079*notch*f+.045*groove*f+.046*backLine*back+.042*division);
    // The skin between the front and back folds belongs to both draw
    // patches. Work in their common neutral frame, then open the short
    // lines across the hollow with elevation of this arm.
    vec3 local=vec3(abs(registered.x),registered.yz)-vec3(.176,1.327,.019);
    if(abs(local.x)<.107 && abs(local.y)<.143 && abs(local.z)<.136) {
      vec3 drive=bladeDrive[p.x>0.?0:1];
      float lift=drive.x,reach=drive.y;
      float across=local.z-.24*local.y;
      float along=local.x-.31*local.y+.13*local.z;
      float axis=(local.y-.21*local.x);
      float bowl=ridge(vec2(along/.043,axis/.052))*hill(across/.054);
      float rim=ridge(vec2((along+.014)/.052,(axis-.011)/.053))*hill((across-.051)/.032);
      float shear=along+.17*across+5.6*across*across-.005*lift+.003*broad.g;
      float bend=shear+.00082*fine.x+.00031*spot.a;
      float seam=hill(bend/.00154)+.67*hill((bend-.0068-.11*across)/.00112)
        +.39*hill((bend+.006-.16*across)/.00105);
      float compression=.31+.69*(1.-lift)+.33*reach;
      float pleat=bowl*tiny*compression*(.78+.49*age);
      float cushion=hill((bend-.0027)/.0031)+.58*hill((bend+.0031)/.0029);
      height+=pleat*(.00024*cushion-.00039*seam);
      color*=1.-bowl*vec3(.12,.19,.17)*(.82+.5*fine.w+.34*spot.z);
      color*=1.-vec3(.088,.13,.111)*pleat*seam;
      rough+=.042*bowl+.057*rim;
      grain*=1.+.38*bowl;
    }
    // Wrinkles follow the skin above the clavicles. The underside of a
    // nod compresses across the throat. Tilting shortens only one side.
    if(y>1.365 && y<1.558 && x<.17) {
      float zone=smoothstep(1.382,1.428,y)*(1.-smoothstep(1.496,1.548,y))*(1.-smoothstep(.093,.145,x));
      float ahead=smoothstep(-.018,.068,z);
      float sideSign=sign(p.x);
      float contraction=mix(neckPose.y,neckPose.x,step(0.,p.x));
      float t=clamp((y-1.407)/.128,0.,1.);
      float a=atan(x,max(-.12,z-.008-.017*t)+1.e-7);
      float u=.066*(a-(.118+.866*t+.32*t*t));
      float cord=hill(u/(.006+.005*t))+.43*hill((u-.023*(1.-t))/.007);
      float tendon=hill((u+.009+.005*t)/.0046)+.48*hill((u-.027)/.0064);
      float stress=(.32+.68*muscle)*(.58+.92*contraction);
      float skinTension=.23+.63*age+.46*contraction;
      float jaw=smoothstep(1.497,1.531,y)*ahead;
      float larynx=hill(x/.012)*hill((y-1.464-.38*x)/.008);
      float notch=hill(x/.013)*hill((y-1.418)/.009);
      float shortening=max(0.,neckPose.z*(2.*ahead-1.)-neckPose.w*sideSign*.89);
      float foldY=y-.009*sin(18.*x)-.006*sin(p.x*31.+z*30.)+.00096*fine.r+.00023*spot.g;
      float width=max(.0007,depth*.82);
      float lineA=foldY-1.439+.0054*shortening;
      float lineB=foldY-1.472+.003*sin(p.x*52.+2.)+.002*broad.b;
      float crease=hill(lineA/width)+.72*hill(lineB/width)+.58*hill((lineB-.011)/width);
      float ledge=hill((lineA-.0022)/.002)+.67*hill((lineB-.0028)/.002);
      float fold=(.069+.21*age+1.11*shortening)*zone*(1.-.42*cord)*tiny;
      float rear=1.-smoothstep(-.03,.018,z);
      float vertebra=hill((y-1.437)/.013)*hill(x/.016);
      float split=hill(x/.006)*hill((y-1.493)/.044);
      height+=zone*(stress*(.00143*cord-.00054*tendon)+ahead*(.00084*larynx-.00073*notch)
        +(.48+.37*muscle)*rear*(.00144*vertebra-.00088*split));
      height+=fold*(.00034*ledge-.00036*crease);
      color*=1.-zone*(vec3(.042,.061,.063)*tendon*stress+vec3(.044,.066,.062)*ahead*notch+
        .061*jaw+.033*rear*split);
      color*=1.-fold*vec3(.108,.162,.152)*crease;
      rough+=zone*(.052*skinTension-.038*ahead*larynx);
    }
    return color;
  }
`;

export function dermis(shader:T.WebGLProgramParametersWithUniforms,tone:{value:T.Vector4},limb:boolean,neck:{value:T.Vector4}) {
  shader.uniforms.neckPose=neck;
  shader.uniforms.tissueTone=tone;
  shader.uniforms.dermalMap={value:dermalTexture()};
  const position=limb ? "collarP" : "fitP";
  const skin=limb ? "(1.-smoothstep(1.501,1.548,collarP.y))*(1.-smoothstep(.0,.004,cut.x)*float(topStyle==2.))" : "1.-worn";
  shader.fragmentShader=structure+shader.fragmentShader
    .replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
      float skinHeight,finishChange,fineHeight;
      float amountOnBody=${skin};
      vec3 coloration=bodyPigment(${position},${limb ? "browPoint" : "limbRest"},skinHeight,finishChange,fineHeight);
      skinHeight-=elasticIndent;
      diffuseColor.rgb*=mix(vec3(1.),coloration,amountOnBody);
      roughnessFactor=clamp(roughnessFactor+finishChange*amountOnBody,.3,.83);`)
    .replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
      vec3 skinX=dFdx(-vViewPosition),skinY=dFdy(-vViewPosition);
      vec3 su=cross(skinY,normal),sv=cross(normal,skinX);
      float measure=dot(su,skinX);
      float kSkin=sign(measure)/max(1.e-10,abs(measure));
      vec3 microSlope=kSkin*(su*dFdx(fineHeight)+sv*dFdy(fineHeight));
      vec3 gradient=kSkin*(su*dFdx(skinHeight)+sv*dFdy(skinHeight));
      gradient+=surfaceRelief(skinX,skinY,dFdx(${position}),dFdy(${position}),microSlope,normal);
      normal=normalize(normal-gradient*amountOnBody/max(1.,length(gradient)*3.8));`);
}
