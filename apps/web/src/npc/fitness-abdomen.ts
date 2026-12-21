import type { Vector4, WebGLProgramParametersWithUniforms } from "three";
import { adiposity } from "./fitness-physique";
import type { Profile } from "./roster";

// Shared material coordinates on the neutral mesh. The first intersection
// lies at the umbilicus, the next between it and the costal margin. Each
// side has its own length and sweep. The surface relief is an illustration,
// not a measurement of muscle thickness. See PMCID PMC4525496, Table 5,
// and PMID 28671887 for the anatomy and variation in these intersections.
export function abdominalShape(p:Profile) {
  const fat=adiposity(p);
  const build=[.7,.94,1.06][p.build]!;
  const development=p.core ? [0,.29,.79,1.16][p.core]! : build;
  const tone=development*[.12,.69,1.12][p.definition]!*(1-.96*fat)**1.74;
  const pattern=p.intersections??0;
  const width=[1,.959,1.095,1.021][pattern]!;
  const offset=[.0013,.0083,-.0036,-.0061][pattern]!;
  const arch=[.0024,.001,.006,-.003][pattern]!;
  return {tone,width,offset,arch};
}

const mound=(v:number,r:number)=>Math.exp(-v*v/(r*r));

// Broad volume belongs to the actual surface, including the contact
// mesh and the support under the garments. Keep the shallow transverse
// grooves out of the collision shape. Cloth spans these depressions.
export function abdominalDepth(shape:ReturnType<typeof abdominalShape>,x:number,y:number) {
  if(y<.885 || y>1.342 || Math.abs(x)>.224) return 0;
  const u=x/shape.width;
  const a=Math.hypot(u,.004);
  const side=u/Math.hypot(u,.012);
  const v=y+.109*(a-.038)-shape.offset*side;
  const arch=shape.arch*Math.cos(67*a);
  const center=a-.038-.112*(v-1.12);
  const row=(.0055+.00034*side)*mound(v-1.177+arch,.033)*mound(center-.002,.035)
    +(.00671-.00019*side)*mound(v-1.114-.74*arch,.034)*mound(center,.032)
    +.0043*mound(v-1.026,.061)*mound(center,.031);
  const mid=mound(u,.012)*mound(y-1.138,.115);
  const trunk=mound(center,.041)*mound(y-1.112,.132);
  const flank=mound(a-.103-.313*(y-1.114),.026)*mound(y-1.124,.097);
  const crest=mound(a-.107-.68*(y-1.06),.022)*mound(y-1.065,.055);
  return shape.tone*(.0021*trunk+row+.0056*flank+.0018*crest-.00172*mid);
}

export function abdominalRelief(p:Profile,amount:Vector4,navel:Vector4) {
  const {tone,width,offset,arch}=abdominalShape(p);
  const fat=adiposity(p);
  amount.set(tone,width,offset,arch);
  const bowl=p.navel??0;
  navel.set(fat,[1,1.31,1.21,.82][bowl]!,[1,.79,.66,1.24][bowl]!,[.23,.11,.84,.36][bowl]!);
}


// Take the chart from the common rest surface. The inspection camera,
// physique morphs, twists and breathing can change the projection but
// the navel and tendon attachments stay on the same skin triangles.
const detail=`
  varying vec3 limbRest;
  uniform vec4 coreShape,navelShape,hipRoll;
  uniform vec3 ribTravel;
  float mound(vec2 uv) {return exp(-dot(uv,uv));}
  vec3 wallRelief(vec3 p,float footprint) {
    float front=smoothstep(.056,.112,p.z)*(1.-smoothstep(.111,.171,abs(p.x)))
      *smoothstep(.93,.982,p.y)*(1.-smoothstep(1.212,1.263,p.y));
    if(front<=0.) return vec3(0.);
    float fine=1.-smoothstep(.0016,.0068,footprint);
    float u=p.x/coreShape.y,y=p.y;
    float a=length(vec2(u,.004));
    float side=u/length(vec2(u,.012));
    float v=y+.109*(a-.038)-side*coreShape.z;
    float arch=coreShape.w*cos(67.*a);
    float center=a-.038-.112*(v-1.12);
    float flank=a-.102-.313*(y-1.114);
    float press=1.-mix(hipRoll.w,hipRoll.z,smoothstep(-.075,.075,p.x));
    float breath=clamp(73.*ribTravel.z,-.3,.3);
    float engaged=coreShape.x*(1.+.176*press-.5*breath);
    float fat=navelShape.x;

    // The tendinous intersections are shallow and incomplete laterally.
    // The lower segment runs farther than either of the upper segments.
    float upper=v-1.178+arch;
    float middle=v-1.113-.74*arch;
    float lower=y-1.025+.119*a-.37*side*coreShape.z;
    // Each column turns laterally over the ribs and narrows toward
    // the pelvis. Keep the base of the long lower belly broad.
    float mass=(.85+.053*side)*mound(vec2((center-.002-.15*upper)/.033,upper/.026))
      +(1.-.045*side)*mound(vec2((center+.002-.104*middle)/.031,middle/.027))
      +.63*mound(vec2(center/.029,lower/.056));
    float outer=mound(vec2(flank/.022,(y-1.124)/.092));
    float boundary=a-.076-.186*(y-1.131)+1.24*(y-1.123)*(y-1.123);
    float sheath=mound(vec2(boundary/.009,(y-1.139)/.115));
    float mid=mound(vec2(u/.0097,(y-1.152)/.107));
    float sweep=arch+.168*(a-.032)+.0019*sin(119.*a-1.03*side);
    float joint=mound(vec2((center+.002)/.026,(v-1.146+.88*sweep)/.0074))
      +.78*mound(vec2(center/.022,(y-1.08-.68*side*coreShape.z-.66*sweep)/.0084))
      +.57*mound(vec2(center/.033,(v-1.205+.88*sweep)/.008));
    float oblique=mound(vec2((a-.097-.64*(y-1.053))/.012,(y-1.047)/.091));
    float channel=mound(vec2((a-.084-.68*(y-1.053))/.008,(y-1.034)/.072));
    float folds=.048*mid+.043*sheath+fine*(.031*joint+.037*channel);
    float muscle=.0045*mass+.0031*outer+.00217*oblique-.0014*mid
      -fine*(.00154*joint+.00148*sheath+.00102*channel);

    // The lower crease deepens towards the leading leg during flexion.
    // The overhanging lip and contact shadow share the same curved path.
    float rise=.018*press-.01*fat;
    float fold=y-1.055+.53*a*a+.0032*sin(31.*u)-rise;
    float width=.0065+.0051*fat;
    float flesh=press*(.32+fat)*smoothstep(.012,.078,a);
    float crease=mound(vec2(fold/width,(a-.081)/.063));
    float roll=mound(vec2((fold-.016)/(.018+width),(a-.082)/.068));
    float load=flesh*(.0024*roll-.0021*crease);
    float occlusion=engaged*folds+flesh*.069*crease;

    // A shallow rolled edge shades a recessed inner bowl. The upper
    // rim becomes wider when flesh presses down over the opening.
    float hood=navelShape.w+.3*fat+.27*press;
    vec2 centerUV=vec2(p.x+.00093+.094*(y-1.081),y-1.081)/navelShape.yz;
    centerUV.y*=1.+.21*press;
    centerUV.y+=.0015*hood*exp(-centerUV.x*centerUV.x/.000033);
    float bowl=mound(centerUV/vec2(.0051,.007));
    float inside=mound((centerUV-vec2(.00025,.00145))/vec2(.0041,.0043));
    float rim=mound((centerUV+vec2(.0004,.0012))/vec2(.0095,.012));
    float lip=mound((centerUV-vec2(.0004,.005))/vec2(.0083,.0035));
    float pit=.00122*rim-.00487*bowl+.00154*hood*lip;
    occlusion+=fine*(.397*inside+.14*bowl);
    return front*vec3(engaged*muscle+load+fine*pit,occlusion,fine*rim);
  }
`;

export function sculpt(shader:WebGLProgramParametersWithUniforms,amount:{value:Vector4},navel:{value:Vector4}) {
  shader.uniforms.coreShape=amount;
  shader.uniforms.navelShape=navel;
  shader.vertexShader="attribute vec3 headRest; varying vec3 limbRest;\n"+shader.vertexShader
    .replace("#include <begin_vertex>","#include <begin_vertex>\nlimbRest=headRest;");
  shader.fragmentShader=detail+shader.fragmentShader
    .replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
      vec3 coreDetail=wallRelief(limbRest,length(fwidth(limbRest)));
      diffuseColor.rgb*=1.-(1.-worn)*(coreDetail.y+vec3(.003,.035,.047)*coreDetail.z);`)
    .replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
      vec3 coreX=dFdx(-vViewPosition),coreY=dFdy(-vViewPosition);
      vec3 ux=cross(coreY,normal),uy=cross(normal,coreX);
      float coreArea=dot(coreX,ux);
      vec3 slope=sign(coreArea)*(dFdx(coreDetail.x)*ux+dFdy(coreDetail.x)*uy);
      normal=normalize(normal-(1.-worn)*slope/max(abs(coreArea),1.e-10+1.41*length(slope)));`);
}
