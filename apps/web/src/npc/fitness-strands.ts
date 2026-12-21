import * as T from "three";
import { treatment } from "./fitness-hair-dye";
import { toteBounds } from "./fitness-crate";
import { ties } from "./fitness-braid";
import { tressRandom, scalpCenter, type Surface } from "./fitness-follicles";
import type { Groom } from "./fitness-locks";

// Each row of the field is a moving guide. Adjacent rows carry a
// rotation-minimising frame. Every child has its own offset, curl, width,
// taper and pigment, so rendering more fibres adds no simulation state.
const pack=8;
const strandVertex=`
  uniform highp sampler2D lockField;
  uniform float lockSteps;
  uniform float lockTaper;
  uniform float pressFinish;
  uniform float hairPixels;
  uniform vec4 hairFloor;
  uniform mat4 hairBox;
  #ifdef GROOM_BAND
    uniform vec4 hairSeat;
    uniform float hairBand;
    uniform vec2 hairBrim;
    varying float hatClearance;
  #endif
  attribute vec4 hairSeed;
  attribute vec4 hairTint;
  attribute vec4 hairNeighbour;
  varying vec3 hairTangent;
  varying vec4 fibre;
  varying vec4 envelope;

  vec3 hairPoint(out vec3 outward) {
    int lock=int(hairSeed.x);
    int row=(lock/${pack})*2;
    int last=int(lockSteps);
    #ifdef GROOM_CLOSE
      int cols=last+2;
    #else
      int cols=last+1;
    #endif
    int col=(lock%${pack})*cols;
    float t=position.y/lockSteps;
    float id=hairTint.y,phase=hairTint.w;
    #ifdef GROOM_CLOSE
      float loose=step(hairTint.x,0.);
    #else
      const float loose=0.;
    #endif
    // A negative offset denotes a cross-section already gathered
    // inside an elastic. Only a follicle starts at zero diameter.
    float tied=step(0.,-hairSeed.y),radius=abs(hairSeed.y);
    float stubble=step(hairNeighbour.w,-.6);
    float group=step(0.,-hairSeed.w),fly=step(1.09,radius);
    float crown=loose*(1.-smoothstep(.21,.55,t));
    radius*=1.-.27*fly*crown;
    // Offset the distance travelled along the curve, rather than
    // stretching its final segment. Both ends keep a positive tangent.
    float index=position.y*(1.-hairNeighbour.z*smoothstep(.23,1.,t));
    int j=min(last-1,int(index));
    float f=index-float(j);
    vec4 a=texelFetch(lockField,ivec2(col+j,row),0);
    vec4 b=texelFetch(lockField,ivec2(col+j+1,row),0);
    vec4 basis=mix(texelFetch(lockField,ivec2(col+j,row+1),0),
      texelFetch(lockField,ivec2(col+j+1,row+1),0),f);
    vec3 p=texelFetch(lockField,ivec2(col+max(j-1,0),row),0).xyz;
    vec3 q=texelFetch(lockField,ivec2(col+min(j+2,last),row),0).xyz;
    vec4 path=mix(a,b,f);
    vec3 start=.5*(b.xyz-p),end=.5*(q-a.xyz);
    vec3 tangent=mix(start,end,f);
    #ifdef GROOM_CLOSE
      vec3 ab=b.xyz-a.xyz;
      vec3 c=3.*ab-2.*start-end,d=start+end-2.*ab;
      path.xyz=a.xyz+f*(start+f*(c+f*d));
      tangent=start+f*(2.*c+f*3.*d);
    #endif
    if(dot(tangent,tangent)<1.e-14) tangent=vec3(0.,-1.,0.);
    tangent=normalize(tangent);
    vec3 axis=cross(basis.xyz,tangent);
    if(dot(axis,axis)<1.e-10)
      axis=cross(abs(tangent.x)>.8 ? vec3(0.,1.,0.) : vec3(1.,0.,0.),tangent);
    axis=normalize(axis);
    vec3 normal=cross(tangent,axis);
    #ifdef GROOM_CLOSE
      float combed=step(2.,hairTint.z);
    #else
      const float combed=0.;
    #endif
    float drawn=step(5.,hairTint.z);
    float coil=step(hairTint.z,-2.);
    float angle=hairSeed.z+.27*sin(phase+t*(4.3+5.*id))+(hairTint.z+3.*(coil-combed-drawn))*t;
    angle+=loose*(.368*sin(phase+t*(7.14+5.68*id))+.142*sin(phase*3.17+t*17.7));
    vec3 u=cos(angle)*axis+sin(angle)*normal;
    vec3 radial=path.xyz-vec3(0.,1.673,.054);
    radial.y=max(-.021,radial.y);
    radial-=tangent*dot(tangent,radial);
    radial*=inversesqrt(max(.00053,dot(radial,radial)));
    float wave=sin(t*(8.+4.*id)+phase),crossWave=cos(t*(7.74+id*7.1)+id*36.13);
    float emergence=mix(smoothstep(.0,.138-.056*loose,t),.66+.34*smoothstep(0.,.116,t),tied);
    float offset=radius*path.w*(.91+.085*sin(id*12.+t*7.))*emergence;
    vec3 shift=vec3(0.);
    #ifdef GROOM_CLOSE
      int link=int(hairNeighbour.x);
      ivec2 target=ivec2((link%${pack})*cols+j,2*(link/${pack}));
      vec3 nearA=texelFetch(lockField,target,0).xyz,nearB=texelFetch(lockField,target+ivec2(1,0),0).xyz;
      vec3 neighbour=mix(nearA,nearB,f);
      vec3 span=neighbour-path.xyz;
      float blend=loose*(.137*cos(phase+t*11.9)-.076*sin(phase*.46+t*19.7));
      float share=link==lock ? 0. : min(.465,hairNeighbour.y*(1.+blend))*
        smoothstep(.0,.185,t)*(1.-smoothstep(.017,.047,length(span)));
      // Followers respond differently to the slow and fast modes of
      // the guide. Keep the root fixed, project away any elongation,
      // and reduce inward movement at a curved surface.
      vec4 load=texelFetch(lockField,ivec2(col+last+1,row),0);
      vec4 vibration=texelFetch(lockField,ivec2(col+last+1,row+1),0);
      vec3 sway=load.xyz*(.21*(id-.31))+vibration.xyz*(.35*sin(phase));
      sway-=tangent*dot(tangent,sway);
      sway-=.79*radial*min(0.,dot(sway,radial));
      float limit=vibration.w;
      sway*=limit*inversesqrt(max(1.e-12,limit*limit+dot(sway,sway)));
      float free=smoothstep(load.w,1.,index/lockSteps);
      shift=span*share+(1.-group)*free*(.16+radius*.466+fly*.52)*sway;
      // The follower's interpolated tangent directs the highlight too.
      // A neighbouring guide may turn away before its parent does.
      vec3 along=nearB-nearA;
      along*=inversesqrt(max(1.e-13,dot(along,along)));
      tangent=normalize(mix(tangent,along,share*(.71+1.16*f*(1.-f))));
    #endif
    // Hide the pigmented mass below a looser mantle of single hairs.
    // Broken and looped fibres can lift at mid-length without displacing
    // a follicle or the lower end of a bound plait.
    float lift=max(-.47,hairNeighbour.w)*smoothstep(.016,.24,t);
    float loop=sin(t*3.14159)*(.61+.39*sin(t*(4.7+id*3.1)+phase))*(1.-.39*crown);
    float fray=(.25+.61*radius+.78*fly)*basis.w*emergence;
    // Change bends over the length of a layer. Fine hairs can arch
    // away near the crown, then settle into a different small bundle.
    float comb=(loose+.79*combed)*smoothstep(.009,.164,t)*(1.-.332*pressFinish);
    float breakaway=(.56+.24*sin(phase*7.3+t*13.18)+.2*cos(phase+t*21.13));
    float swing=sin(6.35*t+phase)*cos(17.05*t+3.76*id);
    shift+=comb*path.w*(axis*swing+normal*.77*cos(t*15.1+phase))*(.126+.214*radius);
    shift+=radial*comb*path.w*breakaway*(1.-group)*(.062+.461*id*id);
    // Preserve direction along a tight sweep while neighbouring
    // followers across it roll into and out of separate highlights.
    float fade=smoothstep(.0,.14,t)*(1.-smoothstep(.523,.967,t));
    shift+=combed*fade*path.w*(1.-group)*(1.-.721*pressFinish)*(
      axis*(.623*sin(phase+t*6.14)+.331*cos(phase+t*13.71))+
      radial*(.246+.38*id+.381*sin(t*9.7+phase)));
    vec3 centre=path.xyz+u*offset+shift+
      (axis*wave+normal*crossWave)*fray+
      radial*(lift*path.w+fly*loop*basis.w*(3.06+5.89*id)*(1.-.791*coil));
    #ifdef GROOM_CLOSE
      if(stubble>.5) {
        // Stubble emerges from separate follicles over a small patch
        // of skin. A common origin produces a regular comb of tufts.
        vec3 up=normalize(path.xyz-vec3(0.,1.673,.054));
        // Transport the patch axes from the pole without an axis
        // switch. A guide crossing a latitude must not kink.
        vec2 bend=up.xz*(up.x/max(.001,1.+up.y));
        vec3 right=vec3(1.-bend.x,-up.x,-bend.y);
        vec3 later=cos(hairSeed.z)*right+sin(hairSeed.z)*cross(up,right);
        centre=path.xyz+shift+later*(radius*path.w*(hairNeighbour.w< -1.5 ? 1.73+.42*t : 2.756+.55*t))+
          (axis*wave+normal*crossWave)*(.44*fray)+
          axis*(path.w*t*(hairNeighbour.w< -1.5 ? 1.26 : .67)*sin(phase*6.4));
      }
    #endif
    float base=mix(smoothstep(.0,.107+.07*group,t),1.,tied);
    float tip=smoothstep(0.,mix(.113+.12*id,.134+.17*id,group)*(1.-.254*loose)*mix(1.,lockTaper,loose),1.-t);
    float thickness=mix(.011,1.,pow(base*tip,.39+.46*group));
    thickness*=mix(1.,.173+.827*smoothstep(.0,.245,t),group*(1.-tied));
    thickness*=1.-.571*drawn*group*(1.-smoothstep(.112,.256,t));
    float width=abs(hairSeed.w)*mix(1.,path.w,group)*thickness;
    // Preserve integrated coverage when the projected diameter is
    // narrower than a pixel. Each fibre is still depth tested.
    vec3 view=(modelViewMatrix*vec4(centre,1.)).xyz;
    float distanceToPlane=isOrthographic ? 1. : abs(view.z);
    float pixel=2.*distanceToPlane/max(.01,hairPixels*projectionMatrix[1][1]*length(modelViewMatrix[1].xyz));
    float expand=max(width,.453*pixel);
    float alpha=width/expand;
    // Fine short growth catches less light than a full terminal hair.
    float baby=(1.-group)*(1.-.8*stubble)*(1.-smoothstep(.000026,.000056,hairSeed.w));
    alpha*=1.-.764*baby;
    float groove=sin(id*37.+11.*t)*(.031+.045*radius)*(1.-.436*pressFinish);
    // The fine bends in a follower shift the highlight relative to
    // its guide. The wider fibres scatter it over a longer interval.
    float twist=cos(phase+t*9.74)*(.013+.04*radius+.051*fly);
    groove+=.068*comb*cos(phase+16.71*t)*(.25+.75*radius);
    twist-=.054*comb*sin(phase*3.17+14.26*t);
    outward=normalize(normal+(.16+.38*radius)*u+.36*radial);
    vec3 toEye=isOrthographic ? vec3(0.,0.,1.) : normalize(-view);
    vec3 eye=transpose(mat3(modelViewMatrix))*toEye;
    vec3 support=cross(tangent,eye);
    vec3 side=dot(support,support)>1.e-10 ? normalize(support) : axis;
    hairTangent=normalize(mat3(modelViewMatrix)*(tangent+axis*groove+normal*twist+(.071+.054*combed)*u*(1.-group)));
    fibre=vec4(position.x,t+.082*tied*(1.-t),group-stubble,hairTint.x);
    // A negative phase distinguishes the taut lengths from the
    // loose growth at the temple without adding another varying.
    envelope=vec4(id,angle,drawn>.5 ? -phase : phase,alpha);
    // Keep the small follower offsets and the curved interpolation
    // on the same side of the floor as their moving guide.
    vec3 edge=centre+side*(position.x*expand);
    // The guide can clear the rim while a long follower crosses it.
    // Keep the variation across the lid. Limit inward offsets more
    // tightly at the bend where a straight chord could cut a corner.
    if(hairBox[3][3]>.5) {
      vec3 box=(hairBox*vec4(path.xyz,1.)).xyz;
      vec2 rim=vec2(box.y-${toteBounds.top.toFixed(6)},${toteBounds.rear.toFixed(6)}-box.z);
      vec2 low=vec2(${(toteBounds.bottom-toteBounds.top).toFixed(6)},${(toteBounds.rear-toteBounds.front).toFixed(6)})-rim;
      float outside=max(abs(box.x)-${(toteBounds.right-.018).toFixed(6)},max(max(rim.x,rim.y),max(low.x,low.y)));
      if(outside<.062) {
        float freedom=.21+.71*smoothstep(.005,.094,abs(rim.x-rim.y));
        vec2 room=max(vec2(.00033),freedom*rim-.00044);
        vec2 lean=(mat3(hairBox)*(edge-path.xyz)).yz;
        vec2 push=max(vec2(0.),vec2(-lean.x,lean.y)-room);
        edge+=(transpose(mat3(hairBox))*vec3(0.,push.x,-push.y))*(1.-smoothstep(.023,.062,outside));
      }
    }
    #ifdef GROOM_BAND
      // The comb already follows the skull under the hat. Compress
      // the fine fibres around it in both colour and shadow passes.
      float height=dot(hairSeat,vec4(edge,1.));
      float pressure=smoothstep(-.013,.001,height);
      if(hairBand>.0) pressure*=1.-smoothstep(hairBand-.007,hairBand+.012,height);
      edge=mix(edge,path.xyz,.911*pressure);
      // A guide segment may straddle the edge of the band. Keep the
      // crossing continuous instead of clipping whole end vertices.
      if(hairBand>.0) {
        // The simulation releases near the temples. Ease its outward
        // travel back to the band to keep a moving fringe from hiding
        // the fitted crown or hanging across a mounted flower.
        vec2 d=edge.xz-vec2(.0,.054);
        float r=max(.0001,length(d));
        float shell=r/max(.013,length(d/vec2(.08,.102)));
        float capped=smoothstep(-.068,-.002,height)*
          (1.-smoothstep(hairBand-.003,hairBand+.068,height));
        edge.xz-=d*(capped*max(0.,1.-shell/r));
      }
      float border=dot(hairSeat,vec4(edge,1.));
      if(hairBrim.y>.0) {
        vec2 d=edge.xz-vec2(.0,.054);
        float r=max(.0001,length(d));
        float rim=r/max(.01,length(d/vec2(.081,.106)));
        border+=hairBrim.y*smoothstep(-.001,.758*hairBrim.x,r-rim);
      }
      hatClearance=hairBand>.0 ? min(border+.0011,.0065-border) : border+.0011;
    #endif
    return edge+hairFloor.xyz*max(0.,.00026-dot(hairFloor,vec4(edge,1.)));
  }
`;

const strandFragment=`
  varying vec3 hairTangent;
  varying vec4 fibre;
  varying vec4 envelope;
  uniform float lockTaper;
  uniform float pressFinish;
  float strandHash(float p) {
    return fract(sin(p*27.17+7.23)*5426.91);
  }
  float filament(float p) {
    float f=fract(p);
    return mix(strandHash(floor(p)),strandHash(floor(p)+1.),smoothstep(0.,1.,f));
  }
`;

// Fibre widths are subpixel in the body view. Evaluate the key light
// at both edges of each segment and interpolate along the fibre.
// Keep the blocker search attached to the strand as the head turns.
const shadowCondition="#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS == 1 && NUM_SPOT_LIGHT_SHADOWS == 0";
const fibreShadow=`
${shadowCondition}
  varying float vFibreShade;
  uniform sampler2D directionalShadowMap[NUM_DIR_LIGHT_SHADOWS];
  float strandVisibility(vec4 coord) {
    vec3 p=coord.xyz/coord.w;
    if(any(lessThan(p,vec3(0.))) || any(greaterThan(p,vec3(1.)))) return 1.;
    DirectionalLightShadow key=directionalLightShadows[0];
    p.z+=key.shadowBias;
    float texel=1./key.shadowMapSize.x;
    mat2 spin=mat2(-.737369,.675490,-.675490,-.737369);
    float phase=hairTint.w+hairTint.y*32.631+position.y*1.394;
    vec2 direction=vec2(cos(phase),sin(phase));
    // The area radius grows with the gap to the nearest blockers.
    float weight=0.,gap=0.;
    for(int i=0;i<4;i++) {
      float spacing=float(i*i)*.0024;
      float separation=(p.z-texture2D(directionalShadowMap[0],p.xy+direction*spacing).r)*key.shadowRadius;
      float w=smoothstep(.24*spacing,1.28*spacing+texel,separation);
      gap+=w*max(0.,separation);
      weight+=w;
      direction=spin*direction;
    }
    if(weight<.001) return 1.;
    float radius=clamp(gap/weight,1.39*texel,.034);
    float shade=0.;
    for(int j=0;j<7;j++) {
      vec2 offset=direction*(radius*sqrt((float(j)+.5)/7.));
      float separation=(p.z-texture2D(directionalShadowMap[0],p.xy+offset).r)*key.shadowRadius;
      shade+=smoothstep(-.217*texel,1.17*texel+.174*radius,separation);
      direction=spin*direction;
    }
    return 1.-shade*(key.shadowIntensity/7.)*smoothstep(.0,.79,weight);
  }
#endif
`;

const pigment=`
  float side=fibre.x, t=fibre.y, id=envelope.x;
  float under=max(0.,fibre.z),clipped=step(fibre.z,-.5);
  #ifdef GROOM_CLOSE
    float loose=step(fibre.w,0.);
  #else
    const float loose=0.;
  #endif
  float phase=side+.054*sin(9.31*t+envelope.y*6.)+.037*sin(17.*t+abs(envelope.z)*4.);
  phase+=loose*(.066*sin(phase*3.59+t*9.1+abs(envelope.z))+.123*sin(t*13.45+abs(envelope.z)));
  float line=phase*(7.+7.*id)+483.*id;
  float grain=(filament(line)-.5)*(1.-smoothstep(.48,2.31,fwidth(line)));
  grain+=.79*(filament(line*.32)-.5)*(1.-smoothstep(.64,4.17,fwidth(line)));
  float clump=.723+.445*filament(id*297.+phase*2.36);
  clump*=1.+loose*.62*(filament(id*117.+phase*1.23+.59*sin(12.1*t+abs(envelope.z)))-.5);
  float border=1.-smoothstep(.34,1.,abs(side)-grain*.34);
  float tip=smoothstep(0.,mix(.074+.077*id,.112+.081*id,under)*mix(1.,lockTaper,loose),1.-t);
  float grow=smoothstep(.0,.062+.034*id,t);
  float veil=mix(.91+.09*border,.14+.86*border,under);
  float coverage=veil*mix(1.,.71+.29*tip,under)*(.46+.54*tip)*(.43+.57*grow);
  diffuseColor.a*=pow(coverage,.43)*pow(envelope.w,.318);
  float bright=smoothstep(.128,.83,diffuseColor.r);
  float root=mix(.621-.298*bright*loose,1.,smoothstep(.016,.376+.161*loose*id,t));
  root*=1.-.326*pressFinish*(1.-smoothstep(.037,.381,t));
  float lip=(1.-smoothstep(.14,.65,lockTaper))*smoothstep(.683,.986,t)*loose;
  float shade=abs(fibre.w)*root*(1.-.279*lip)*mix(.91+.185*id,clump*(1.+grain*.83),under);
  diffuseColor.rgb*=shade*(1.+.135*t*t)*mix(.94,1.,border);
  diffuseColor.rb*=vec2(1.,1.)+vec2(.166,-.163)*(id-.5)+vec2(.038,-.023)*t*t;
`;
const sheen=`
  vec3 V=isOrthographic ? vec3(0.,0.,1.) : normalize(vViewPosition);
  vec3 T=normalize(hairTangent);
  vec3 glint=vec3(0.);
  // Evaluate the longitudinal and azimuthal terms separately on the
  // guide cylinder (Chiang et al., 2016). This real-time approximation
  // keeps the reflected, transmitted, and internally reflected lobes.
  // The broad diffuse and environment terms supply the remaining light.
  #if NUM_DIR_LIGHTS > 0
    vec3 incidentRgb=vec3(0.);
    float viewSin=clamp(dot(T,V),-1.,1.);
    float viewCos=sqrt(max(.0001,1.-viewSin*viewSin));
    vec3 tint=sqrt(max(vec3(0.),diffuseColor.rgb));
    float tuft=((id-.5)*.073+grain*.049)*(1.-.344*pressFinish);
    float cuticle=.041+.010*cos(abs(envelope.z)+id*5.16);
    for(int i=0;i<NUM_DIR_LIGHTS;i++) {
      vec3 L=directionalLights[i].direction;
      float lightSin=clamp(dot(T,L),-1.,1.);
      float lightCos=sqrt(max(.0001,1.-lightSin*lightSin));
      // Sine of the mean inclinations, stable even opposite the light.
      float rise=lightSin+viewSin,flatCos=lightCos+viewCos;
      float angle=rise*inversesqrt(rise*rise+flatCos*flatCos)+tuft;
      float phi=clamp((dot(L,V)-lightSin*viewSin)/(lightCos*viewCos),-1.,1.);
      float front=.5+.5*phi;
      float reflection=sqrt(front);
      float rear=(1.-front)*(1.-front);
      float incidence=1.-.5*flatCos*reflection;
      float square=incidence*incidence;
      float fresnel=.0465+.9535*square*square*incidence;
      float r=angle+cuticle,tt=angle-.5*cuticle,trt=angle-2.*cuticle;
      float outer=exp(-(154.+91.*id)*r*r);
      float through=exp(-96.*tt*tt);
      float inner=exp(-56.*trt*trt);
      float incident=smoothstep(-.66,.81,dot(normal,L));
      float visibility=mix(.284,1.,incident);
      incidentRgb+=directionalLights[i].color*max(0.,dot(normal,L));
      vec3 light=vec3(outer*reflection*(.0036+.159*fresnel));
      light+=tint*inner*(.008+.022*front)*(1.-.47*fresnel);
      light+=tint*rear*(through*.063+.008)*(1.-.34*fresnel);
      glint+=directionalLights[i].color*light*visibility*sqrt(lightCos);
    }
    // Reuse the shadowed directional diffuse result. Compare against
    // the same Lambertian response without occlusion and leave the
    // backlit transmission alone when the projected area is tiny.
    float incoming=dot(incidentRgb,diffuseColor.rgb)*RECIPROCAL_PI;
    float lit=dot(reflectedLight.directDiffuse,vec3(1.));
    glint*=mix(.34,1.,min(1.,(lit+.0013)/(incoming+.0013)));
  #endif
  // Fine hairs carry the brightest glints. The bundles below them
  // scatter a broader, dimmer reflection of the environment.
  float taut=step(envelope.z,0.)*pressFinish*smoothstep(.086,.261,t);
  float gloss=max(loose,.95*taut)*(.716+.441*id+.31*grain)*root;
  glint*=1.+.471*pressFinish;
  gloss*=1.+.49*pressFinish;
  outgoingLight=totalDiffuse*.706+(1.-.49*clipped)*(reflectedLight.directSpecular*.048+
    reflectedLight.indirectSpecular*mix(.284,.087,under)*(1.+1.36*gloss)+
    glint*(.47+1.14*id+grain*.63)*root*mix(1.,.371,under)*(1.+.791*gloss));
  outgoingLight*=mix(.81,1.,diffuseColor.a);
`;

// Compare the first arc and the end as well as the midpoint. A strand
// crossing a braid or just passing a fringe is a poor interpolation
// partner. The local hash bounds the search for short, dense cuts.
function neighbours(shape:Groom) {
  const {locks,steps}=shape;
  const lookup=new Map<number,number[]>();
  const middle=Math.round(.48*steps);
  const early=Math.round(.18*steps);
  const half=locks.map(lock=>lock.rest[middle]!);
  const code=(p:T.Vector3)=>Math.floor(36*p.x)+128*(Math.floor(36*p.y)+128*Math.floor(36*p.z));
  for(let i=0;i<locks.length;i++) {
    const kind=locks[i]!.kind;
    if(kind==="wisp" || kind==="stubble") continue;
    const k=code(half[i]!);
    const indices=lookup.get(k);
    if(indices) indices.push(i);
    else lookup.set(k,[i]);
  }
  return locks.map((lock,i)=>{
    if(lock.kind==="wisp" || lock.kind==="stubble") return i;
    let best=.00154,next=i;
    const key=code(half[i]!);
    for(let x=-1;x<=1;x++) for(let y=-1;y<=1;y++) for(let z=-1;z<=1;z++) {
      const group=lookup.get(key+x+128*(y+128*z));
      if(!group) continue;
      for(const j of group) {
        const other=locks[j]!;
        if(i===j || lock.kind!==other.kind) continue;
        const f=half[i]!.distanceToSquared(half[j]!);
        if(f>=best) continue;
        const score=f+.56*other.rest[early]!.distanceToSquared(lock.rest[early]!)+
          .29*other.rest[steps]!.distanceToSquared(lock.rest[steps]!);
        if(score<best) {best=score;next=j;}
      }
    }
    return next;
  });
}

function ribbons(shape:Groom,quality:number) {
  const {steps,locks}=shape;
  const g=new T.InstancedBufferGeometry();
  const pos:number[]=[],normal:number[]=[],indices:number[]=[],seeds:number[]=[],tints:number[]=[];
  const fine:number[]=[],pigment:number[]=[],main:number[]=[],along:number[]=[];
  // Each short fibre already has its own scalp site and departure
  // angle. It never samples a second guide. Keep the simulation
  // resolution and halve the projected sections on a close crop.
  const clipped=locks.every(l=>l.kind==="stubble" || l.kind==="wisp");
  const paired=quality===0 || clipped ? null : neighbours(shape);
  const random=tressRandom(231);
  // Spend extra samples where long layers curve over the scalp.
  // Tip coverage stays near the original spacing in close views.
  const looseCut=quality>0 && locks.some(l=>l.kind==="fall" && l.rest.at(-1)!.y<1.32);
  const divisions=clipped ? Math.ceil(steps*.697) : looseCut ? Math.ceil(steps*(quality===2 ? 1.56 : 1.33)) :
    quality===2 ? Math.ceil(steps*1.32) : steps;
  for(let i=0;i<=divisions;i++) {
    const j=i*2,t=i/divisions,y=(looseCut ? t-.061*Math.sin(Math.PI*t) : t)*steps;
    pos.push(-1,y,0,1,y,0);
    normal.push(0,0,1,0,0,1);
    if(i) indices.push(j-2,j-1,j,j,j-1,j+1);
  }
  for(let i=0;i<locks.length;i++) {
    const lock=locks[i]!;
    const wisp=lock.kind==="wisp" || lock.kind==="stubble" || !!lock.fine;
    const tied=lock.kind==="tail" || lock.kind==="plait";
    const fall=lock.kind==="fall";
    const finish=lock.polish??0;
    const layered=fall && lock.rest[lock.pin]!.distanceToSquared(lock.rest[steps]!)>.093;
    const edgeCut=fall && lock.exposure===undefined ? T.MathUtils.smoothstep(finish,.769,.987) : 0;
    const clustered=tied || fall;
    const coil=lock.kind==="curl";
    const loose=quality>0 && fall;
    const parted=quality===2 && fall;
    const slick=quality>0 && lock.pin===steps && lock.kind==="sweep";
    const combed=quality>0 && lock.kind==="sweep";
    const base=wisp ? 0 : quality===0 ? 1 : parted ? 4 : clustered ? 3 : 2;
    const count=(lock.kind==="stubble" ? lock.pin===steps ? [2,4,6] : [2,clipped ? 6 : 4,12] :
      lock.fibreRadius ? [1,2,3] : wisp ? [1,3,5] : clustered ? [4,15,33] : slick ? [2,7,15] : [2,8,17])[quality]!;
    const lift=quality===0 ? 1.41 : quality===1 ? 1.08 : 1.;
    const ring=random()*Math.PI*2;
    for(let j=0;j<count;j++) {
      const core=j<base;
      const fly=!core && !wisp && ((j===count-1 && random()<(coil ? .39 : .77-.624*finish)) ||
        (quality===2 && clustered && j===count-2 && lock.grain>.62+.316*finish));
      const locklet=!core && !wisp && !fly && j%(loose ? 4 : 5)===2;
      const offset=core ? j===0 ? .105 : (parted ? .141*j : .28)+.268*random() :
        fly ? 1.12+.78*random() : lock.kind==="stubble" ? .882*Math.sqrt((j+random())/count) :
        wisp ? .15+.68*random() : .455+.63*random();
      const theta=ring+j*2.39996+.48*random();
      const gloss=random(),stray=random();
      const mass=quality===0 ? .558 : parted ? .219-.039*j : loose ? .312-.064*j :
        combed ? (slick ? .286-.087*j : .309-.109*j)*(quality===1 ? 1.37 : 1) :
        coil ? (j===0 ? .361 : .217) : j===0 ? .496 : j===1 ? .347 : .259;
      const single=lock.fibreRadius ? lock.fibreRadius+.000014*gloss : .000027+.000026*gloss;
      const width=core ? -mass*lift : lift*(lock.kind==="wisp" ? (clipped ? .727 : 1)*single :
        wisp ? .000042+.000028*gloss : fly ? .000046+.000038*gloss :
        locklet ? (combed || coil ? .000113+.000067*gloss : .000167+.000125*gloss) : .00005+.000078*gloss**2);
      const shade=lock.dye*(lock.kind==="wisp" ? .886 : 1)*(core ? .897+.196*stray : .681+.898*stray**1.19);
      (core ? seeds : fine).push(i,tied ? -offset : offset*(1-.217*finish),theta,width*(core && !slick ? 1+.131*finish : 1));
      const buzz=lock.kind==="stubble";
      const borrow=core ? j===1 ? .206 : 0 : fly || buzz ? 0 : .494*stray;
      // Blonde and dark tips alike need a range of actual end positions.
      // Let a few long followers reach past the coloured centre of each
      // layer. Vary the cluster's end so the short cut has no hard rim.
      const trim=fall ? (layered ? .046 : .031)*(1-.719*finish-.198*edgeCut)*lock.grain**3 : 0;
      const retreat=core ? .014+(layered ? .031 : fall ? .021 : .051)*random()+trim : wisp ? (buzz ? .428 : .25)*random() :
        (fly ? .025 : layered ? .131 : fall ? .092 : tied ? .094 : .162)*random()**2;
      // Negative lift tags clipped (-1) and sparse (-2) growth. The
      // latter emerges as a small fan of distinct fine follicles.
      const rise=core ? -.187-.238*random() : buzz ? -1 : lock.fibreRadius ? -2 : wisp ? .048 : fly ? .227+1.098*stray**2 : .073+.318*random();
      (core ? main : along).push(paired?.[i]??i,borrow,wisp ? retreat : retreat*(1-.582*finish-.331*edgeCut),buzz || lock.fibreRadius ? rise : rise*(1-.386*finish));
      // Negative tint marks the loose layers. A three-radian bias
      // identifies sweeps and a negative bias marks tight curls.
      const hilite=random(),twist=(random()-.5)*(core ? .57 : 1.33);
      (core ? tints : pigment).push(loose ? -shade : shade,hilite,twist+(slick ? 6 : combed ? 3 : coil ? -3 : 0),random()*Math.PI*2);
    }
  }
  g.setIndex(indices);
  g.setAttribute("position",new T.Float32BufferAttribute(pos,3));
  g.setAttribute("normal",new T.Float32BufferAttribute(normal,3));
  g.setAttribute("hairSeed",new T.InstancedBufferAttribute(new Float32Array(seeds.concat(fine)),4));
  g.setAttribute("hairTint",new T.InstancedBufferAttribute(new Float32Array(tints.concat(pigment)),4));
  g.setAttribute("hairNeighbour",new T.InstancedBufferAttribute(new Float32Array(main.concat(along)),4));
  const total=(seeds.length+fine.length)/4;
  g.instanceCount=total;
  return {g,total,cores:seeds.length/4};
}

export function strands(shape:Groom,quality:number,motion?:Surface["motion"],pressure?:{seat:T.Vector4;band:number;brim:T.Vector2}) {
  const {steps,locks}=shape;
  const cols=steps+(quality ? 2 : 1);
  // Group eight guides across each row. A single pair of rows per
  // guide can exceed the WebGL 2 minimum texture size on dense cuts.
  const width=cols*pack,height=Math.ceil(locks.length/pack)*2;
  const data=new Float32Array(width*height*4);
  const field=new T.DataTexture(data,width,height,T.RGBAFormat,T.FloatType);
  const nape=motion?.attach(data);
  field.needsUpdate=true;
  const floor=new T.Vector4(0,0,0,1),box=new T.Matrix4();
  box.elements[15]=0;
  // The cut edge of a bob retains its mass closer to the ends than
  // long layers. Both colour and depth use the same vertex taper.
  const bob=locks.some(l=>l.kind==="fall") && !locks.some(l=>l.exposure!==undefined);
  const press=locks.find(l=>l.polish!==undefined && !l.fine && l.kind!=="wisp")?.polish??0;
  const taper=bob ? .446-.273*T.MathUtils.smoothstep(press,.769,.987) : 1;
  const uniforms={pressFinish:{value:press},lockField:{value:field},lockSteps:{value:steps},lockTaper:{value:taper},
    ...(pressure ? {hairSeat:{value:pressure.seat},hairBand:{value:pressure.band},hairBrim:{value:pressure.brim}} : {}),
    hairPixels:{value:1},hairFloor:{value:floor},hairBox:{value:box}};
  // Shadow texels and output pixels have different footprints. A
  // rebuilt groom can cast a shadow before it has drawn a colour pass.
  // Keep its coverage independent of the preceding view or frame.
  const depthUniforms={...uniforms,hairPixels:{value:1}};
  const defines=quality ? "#define GROOM_CLOSE\n" : "";
  const pass=defines+(pressure ? "#define GROOM_BAND\n" : "")+strandVertex;
  const crop=pressure ? "varying float hatClearance;\n" : "";
  const guard="#include <clipping_planes_fragment>"+(pressure ? "\nif(hatClearance>0.) discard;" : "");
  const variant=Number(quality>0)+(pressure ? 2 : 0);
  const material=new T.MeshStandardMaterial({
    side:T.DoubleSide,roughness:.63,alphaToCoverage:true,
    // The HDR target resolves the alpha channel into canvas coverage.
    // A fine hair over an opaque face must keep that destination opaque.
    blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,
    blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor,
  });
  material.shadowSide=T.DoubleSide;
  material.customProgramCacheKey=()=>"groom-lit"+variant;
  material.onBeforeCompile=s=>{
    paint.shader(s);
    s.vertexShader=s.vertexShader
      .replace("#include <shadowmap_pars_vertex>","#include <shadowmap_pars_vertex>"+fibreShadow)
      .replace("#include <shadowmap_vertex>",`#include <shadowmap_vertex>
        ${shadowCondition}
          vFibreShade=strandVisibility(vDirectionalShadowCoord[0]);
        #endif`);
    s.fragmentShader=s.fragmentShader.replace("#include <shadowmap_pars_fragment>",`#include <shadowmap_pars_fragment>
      ${shadowCondition}
        varying float vFibreShade;
        #define getShadow(depths,size,intensity,bias,width,coord) vFibreShade
      #endif`);
    Object.assign(s.uniforms,uniforms);
    s.vertexShader=pass+s.vertexShader
      .replace("#include <beginnormal_vertex>","vec3 objectNormal; vec3 pHair=hairPoint(objectNormal);")
      .replace("#include <begin_vertex>","vec3 transformed=pHair;");
    s.fragmentShader=defines+crop+strandFragment+s.fragmentShader
      .replace("#include <clipping_planes_fragment>",guard)
      .replace("#include <color_fragment>",pigment)
      .replace("#include <alphatest_fragment>","if(diffuseColor.a<.08) discard;")
      .replace("#include <lights_fragment_maps>",`
        #ifdef USE_ENVMAP
          // Use a cylindrical reflection direction for the captured
          // environment. A ribbon's geometric normal is camera-dependent.
          vec3 strandDirection=normalize(hairTangent);
          vec3 mirror=geometryViewDir-strandDirection*
            (dot(geometryViewDir,strandDirection)+.052+.038*grain);
          vec3 bentNormal=normalize(mirror+.213*geometryNormal);
          iblIrradiance+=getIBLIrradiance(geometryNormal);
          radiance+=getIBLRadiance(geometryViewDir,bentNormal,.346+.142*id-loose*(.089-.064*under));
        #endif`)
      .replace("#include <normal_fragment_begin>","#include <normal_fragment_begin>\nnormal*=faceDirection;")
      .replace("#include <opaque_fragment>",sheen+"\n#include <opaque_fragment>");
  };
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide});
  depth.customProgramCacheKey=()=>"groom-depth"+variant;
  depth.onBeforeCompile=s=>{
    Object.assign(s.uniforms,depthUniforms);
    s.vertexShader=pass+s.vertexShader
      .replace("#include <begin_vertex>","vec3 depthAxis; vec3 transformed=hairPoint(depthAxis);");
    s.fragmentShader=defines+crop+strandFragment+s.fragmentShader
      .replace("#include <clipping_planes_fragment>",guard)
      .replace("#include <alphatest_fragment>",`
        // A lock contains air between the fibres. Give each layer an
        // independent coverage threshold in the light's texel grid.
        // The skin's area-light filter integrates the small gaps.
        float optical=clamp(1.-fibre.x*fibre.x,0.,1.);
        float density=(.42+.31*envelope.x)*sqrt(optical*envelope.w);
        density*=smoothstep(.016,.121,fibre.y)*(1.-smoothstep(.63,1.,fibre.y));
        vec2 texel=floor(gl_FragCoord.xy);
        float threshold=fract(52.982*fract(dot(texel,vec2(.06711056,.00583715))+.193*envelope.x));
        if(threshold>density || fibre.z<.5) discard;`);
  };
  const {g,total,cores}=ribbons(shape,quality);
  const paint=treatment(g,shape);
  const mesh=new T.Mesh(g,material);
  // Individual flyaways are narrower than a texel on the shadow map.
  // Submit just the cores in the depth pass to avoid both noise and
  // vertex work for the much larger number of secondary fibres.
  const viewport=new T.Vector4();
  mesh.onBeforeRender=renderer=>{uniforms.hairPixels.value=renderer.getCurrentViewport(viewport).w;};
  mesh.onBeforeShadow=renderer=>{
    depthUniforms.hairPixels.value=renderer.getCurrentViewport(viewport).w;
    g.instanceCount=cores;
  };
  mesh.onAfterShadow=()=>{g.instanceCount=total;};
  mesh.name="Hair fibres";
  // Resolve narrow tips over the finished jacket as well as the skin.
  // Its upper panel draws at order 3. An earlier alpha blend would
  // reveal the hidden torso through the ends wherever they overlap it.
  mesh.renderOrder=4;
  const elastic=ties(shape);
  if(elastic) mesh.add(elastic.root);
  mesh.customDepthMaterial=depth;
  mesh.frustumCulled=false;
  mesh.receiveShadow=true;
  mesh.castShadow=quality>0;
  const stride=4*width;
  // Width and frizz are intrinsic to a fibre. At distance the rest
  // frame suffices. The GPU projects it onto the live tangent. For a
  // closer view, transport the frame only from the last pinned point.
  function write(positions:T.Vector3[][],initial:boolean,response?:Float32Array) {
    for(let i=0;i<locks.length;i++) {
      const p=positions[i]!,lock=locks[i]!;
      if(!initial && lock.pin===steps) continue;
      const base=(Math.floor(i/pack)*2*width+i%pack*cols)*4;
      if(quality) {
        const end=base+4*(steps+1);
        if(initial) {
          const free=lock.rest[lock.pin]!.distanceTo(lock.rest[steps]!);
          data[end+3]=Math.min(lock.pin,steps-1)/steps;
          data[end+stride+3]=Math.min(.009,.068*free);
        }
        for(let k=0;k<3;k++) {
          data[end+k]=response?.[6*i+k]??0;
          data[end+stride+k]=response?.[6*i+k+3]??0;
        }
      }
      const first=initial ? 0 : lock.pin;
      const start=base+stride+4*(first-1);
      let ax=first ? data[start]! : p[0]!.x-scalpCenter.x;
      let ay=first ? data[start+1]! : p[0]!.y-scalpCenter.y;
      let az=first ? data[start+2]! : p[0]!.z-scalpCenter.z;
      for(let j=first;j<=steps;j++) {
        const v=p[j]!,site=base+4*j;
        data[site]=v.x;
        data[site+1]=v.y;
        data[site+2]=v.z;
        if(!initial && quality===0) continue;
        const a=p[Math.max(0,j-1)]!,b=p[Math.min(steps,j+1)]!;
        const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z;
        const norm=x*x+y*y+z*z;
        const dot=(ax*x+ay*y+az*z)/Math.max(1.e-15,norm);
        ax-=x*dot;
        ay-=y*dot;
        az-=z*dot;
        let d=ax*ax+ay*ay+az*az;
        if(d<1.e-13) {
          if(x*x>y*y) {ax=-z;ay=0;az=x;}
          else {ax=0;ay=z;az=-y;}
          d=ax*ax+ay*ay+az*az;
          if(d<1.e-16) {ax=1;ay=az=0;d=1;}
        }
        const inv=1/Math.sqrt(d);
        ax*=inv;ay*=inv;az*=inv;
        data[site+stride]=ax;
        data[site+stride+1]=ay;
        data[site+stride+2]=az;
        if(!initial) continue;
        const t=j/steps;
        if(nape && (lock.kind==="sweep" || lock.kind==="wisp" || lock.kind==="curl" || lock.kind==="stubble")) {
          // Drawn hair leaves the skin on its way to the elastic.
          // Fade the skin contribution before the bundle closes.
          const weight=lock.pin===steps && lock.kind!=="stubble" ? 1-T.MathUtils.smoothstep(t,.294,.717) : 1;
          nape.add(v,site,i,j,weight);
        }
        const long=lock.exposure!==undefined;
        const end=lock.kind==="plait" ? .44 : lock.kind==="fall" ? (long ? .689 : .729)+.183*lock.grain : .72;
        const taper=T.MathUtils.smoothstep(t,end,1);
        const fade=1.-(lock.kind==="fall" ? (long ? .515+.27*lock.grain :
          (.253+.193*lock.grain)*(1.-.551*(lock.polish??0))) : .30)*taper;
        const basal=lock.kind==="wisp" || lock.kind==="stubble" || lock.kind==="tail" || lock.kind==="plait" ? 1 :
          lock.kind==="curl" ? .099+.901*T.MathUtils.smoothstep(t,0,.356) :
          .28+.72*T.MathUtils.smoothstep(t,0,lock.kind==="fall" ? .146 : .23);
        data[site+3]=lock.radius*fade*basal;
        // The end of a lock separates into its constituent strands.
        // Frizz lives in the transported frame and follows a moving tip.
        const spread=lock.kind==="fall" ? taper*((long ? .25 : .327)+(long ? 1.41 : 1.98)*lock.grain**2) : 0;
        data[site+stride+3]=lock.frizz*(.22+.78*t+spread);
      }
    }
  }
  write(locks.map(l=>l.rest),true);
  return {
    mesh,field,dye:paint.apply,
    dispose() {
      mesh.removeFromParent();
      elastic?.dispose();
      mesh.geometry.dispose();
      material.dispose();
      depth.dispose();
      field.dispose();
    },
    update(positions:T.Vector3[][],response?:Float32Array,plane?:T.Vector4,tote?:T.Matrix4) {
      if(tote) box.copy(tote);
      else box.elements[15]=0;
      if(plane) floor.copy(plane);
      else floor.set(0,0,0,1);
      elastic?.update(positions);
      write(positions,false,response);
      nape?.apply(positions);
      field.needsUpdate=true;
    },
  };
}
