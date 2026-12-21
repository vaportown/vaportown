import * as T from "three";

const widthBack=.13,widthFront=.123,from=.018,to=.083;
export const kneeWidth=(z:number)=>T.MathUtils.lerp(widthBack,widthFront,T.MathUtils.smoothstep(z,from,to));
// Roll the patellar surface into both sides of the knee with a C1
// ramp. Outside the transition the posterior wall and the front arc
// remain unchanged. The pressure and garment solvers use the same span.
const depth=.043,ramp=.021;
export function patellaSpan(z:number) {
  const q=z-depth;
  const u=T.MathUtils.clamp(.5+.5*q/ramp,0,1);
  return u*(q+ramp*(1-u))*T.MathUtils.smoothstep(z,.014,.078);
}

export function legSegments(skeleton:T.Skeleton) {
  return ["Left","Right"].map(side=>{
    const ids=["UpLeg","Leg","Foot"].map(name=>skeleton.bones.findIndex(b=>b.name===side+name));
    const [hip,knee,ankle]=ids.map(i=>new T.Vector3().setFromMatrixPosition(skeleton.boneInverses[i]!.clone().invert())) as
      [T.Vector3,T.Vector3,T.Vector3];
    const axis=ankle.clone().sub(hip).normalize();
    return {axis,hip,knee,ankle,thigh:ids[0]!,shin:ids[1]!};
  });
}

export function bendFrames(skeleton:T.Skeleton) {
  const frames=legSegments(skeleton);
  return {
    bendAxis:{value:frames.map(f=>f.axis)},
    bendHeight:{value:frames.map(({hip,knee,ankle})=>
      new T.Vector3(knee.y,-1/(hip.y-knee.y),1/(knee.y-ankle.y)))},
  };
}

// The derivative of a blend includes the change in weights along
// the limb. Ignoring that term gives a round highlight even where the
// underside of a bent knee is nearly flat. Transport the normal by
// the cofactor of the local derivative, which remains defined when a
// bend compresses the inner surface into a narrow fold.
export const kneeFrames=`
  uniform vec3 bendAxis[2],bendHeight[2];
  float smoothRate(float a,float b,float x) {
    float t=clamp((x-a)/(b-a),0.,1.);
    return 6.*t*(1.-t)/(b-a);
  }
  vec3 shinGradient(float center) {
    float z=position.z;
    float width=mix(${widthBack},${widthFront},smoothstep(${from},${to},z));
    float dw=(${widthFront}-${widthBack})*smoothRate(${from},${to},z);
    float y=position.y-center;
    return -smoothRate(-width,width,y)*vec3(0.,1.,-dw*y/width);
  }
`;
export const kneeLighting=`
  int limbSide=position.x>0. ? 0 : 1;
  vec3 levels=bendHeight[limbSide];
  vec3 du=shinGradient(levels.x);
  vec3 dh=vec3(0.,position.y>levels.x ? levels.y : levels.z,0.);
  mat3 J=mat3(skinMatrix);
  vec4 local=bindMatrix*vec4(position+segmentOffset*kneeShift,1.);
  vec3 difference=(bindMatrixInverse*(boneMatY-boneMatX)*local).xyz;
  J+=outerProduct(difference,du)+outerProduct(J*bendAxis[limbSide]*kneeShift,dh-du);
  float ridge=position.z-${depth};
  float rolling=clamp(.5+.5*ridge/${ramp},0.,1.);
  float reach=rolling*(ridge+${ramp}*(1.-rolling));
  float distanceY=position.y-.514;
  vec3 envelope=vec3(0.,-sign(distanceY)*smoothRate(.127,.154,abs(distanceY))*cap*reach,
    rim*(cap*rolling+reach*smoothRate(.014,.078,position.z)));
  vec3 dTrack=-2.*track*vec3((abs(position.x)-.136)*sign(position.x)/(.042*.042),
    (position.y-.515)/(.055*.055),0.);
  vec3 dTurn=turn<=0. || turn>=1. ? vec3(0.) : du+.62*(ratio-.5)*dTrack;
  vec3 rate=angle/sin(angle)*(b*cos(turn*angle)-a*cos((1.-turn)*angle));
  J+=outerProduct(forward,envelope)+rim*reach*cap*(outerProduct(rate,dTurn)+outerProduct(a-b,du));
  vec3 curved=mat3(cross(J[1],J[2]),cross(J[2],J[0]),cross(J[0],J[1]))*restNormal;
  if(kneeLoaded(position)) {
    vec3 ref=abs(restNormal.y)>.85 ? vec3(1.,0.,0.) : vec3(0.,1.,0.);
    vec3 u=normalize(cross(ref,restNormal)),v=cross(restNormal,u);
    vec2 demand=position.x>0. ? legLoad.xz : legLoad.yw;
    vec3 muscle=limbShift(position,proximity,demand,definition);
    vec3 point=(skinMatrix*vec4(position+segmentOffset*kneeShift+muscle,1.)).xyz;
    point+=rim*reach*cap*forward+hipCorrection(position)+tissueShift(position);
    vec3 dx=J*u,dy=J*v;
    contactDirections(position,point,u,v,dx,dy);
    curved=cross(dx,dy);
  }
  if(dot(curved,curved)>.00001) objectNormal=normalize(curved);
`;

// The upper shin uses the analytic knee derivative above. Farther
// down, transport the rigid tangent frame through the same pressure map.
export const calfLighting=`
  if(kneeLoaded(position) && position.y<.671 &&
     (position.y<=.355 || wrapKnee<.5 || skinWeight.x*skinWeight.y<=0.)) {
    vec3 ref=abs(restNormal.y)>.85 ? vec3(1.,0.,0.) : vec3(0.,1.,0.);
    vec3 u=normalize(cross(ref,restNormal)),v=cross(restNormal,u);
    vec2 demand=position.x>0. ? legLoad.xz : legLoad.yw;
    vec3 muscle=limbShift(position,proximity,demand,definition);
    vec3 point=(skinMatrix*vec4(position+segmentOffset*kneeShift+muscle,1.)).xyz+tissueShift(position);
    vec3 dx=mat3(skinMatrix)*u,dy=mat3(skinMatrix)*v;
    contactDirections(position,point,u,v,dx,dy);
    vec3 curved=cross(dx,dy);
    if(dot(curved,curved)>.00001) objectNormal=normalize(curved);
  }
`;
