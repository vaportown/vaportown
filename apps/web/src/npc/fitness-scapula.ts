import { MathUtils, Quaternion, Vector3, type Vector4 } from "three";

// The imported shoulder ray points nearly 30 degrees down at rest.
// Our shorter, higher root-to-socket link starts horizontal. Preserve
// the azimuth and roll, then adjust elevation in the thorax frame.
// Captured elbow, forearm and hand targets remain separate.
export function fitGirdle(link:Vector3,rotation:Quaternion,chest:Quaternion,freedom:number,upper?:Vector3) {
  const ray=link.clone().applyQuaternion(rotation);
  const up=new Vector3(0,1,0).applyQuaternion(chest);
  const drop=Math.asin(MathUtils.clamp(-ray.dot(up),-1,1));
  const excess=drop-.064;
  let angle=excess>0 ? freedom*(excess-.133*Math.tanh(excess/.133)) : 0;
  if(upper) {
    // At the top of the imported hoist the socket on this rig reaches
    // 40 degrees, driving the deltoid into the turned cheek. Share the
    // isolated arm raise's elevation response while retaining part of
    // the recorded shoulder motion. Both grips are solved afterwards.
    const reach=Math.acos(MathUtils.clamp(-upper.dot(up),-1,1));
    const guide=raiseGirdle(reach).elevation;
    const target=MathUtils.lerp(.59*(angle-drop),guide,.71);
    angle=MathUtils.lerp(angle,target+drop,MathUtils.smootherstep(reach,.65,1.79));
  }
  if(!angle) return rotation;
  return rotation.premultiply(new Quaternion().setFromAxisAngle(ray.cross(up).normalize(),angle));
}

// The rig has one shoulder link spanning the sternum to the humeral head.
// Its elevation represents the combined socket path. It is not a literal
// sternoclavicular angle. The relative timing, retraction and posterior
// roll follow the motion planes in Ludewig et al. (JBJS 2009, Fig. 5,
// https://pmc.ncbi.nlm.nih.gov/articles/PMC2657311/). Amplitudes are
// fitted to this bind pose and its shoulder area under abduction.
export function raiseGirdle(angle:number) {
  const high=MathUtils.smoothstep(angle,.29,2.40);
  const motion=.59*high+.41*MathUtils.smoothstep(angle,.57,2.48);
  const turn=MathUtils.smoothstep(angle,.36,2.17);
  return {
    elevation:.451*motion,
    retraction:.119*(.57*turn+.43*motion),
    posterior:.29*motion,
    external:.44*(.72*turn+.28*motion),
  };
}

// The angle visible under the trapezius changes even with the upper
// arm still. Use the socket's bearing in the thorax frame for that
// part. The second term distinguishes flexion from abduction. The
// angular excursions follow the group averages in Ludewig et al., Fig. 5C.
export function bladeMotion(out:Vector4,yaw:number,reach:number,lift:number,relief:number) {
  const bearing=Math.tanh((yaw+.054)*1.9);
  const protraction=.65*bearing+.46*reach;
  const turn=.68*lift*(1-.12*reach);
  return out.set(Math.cos(turn),Math.sin(turn),protraction,relief);
}

export const bladeGLSL=`
  uniform vec4 bladeAxis[2];
  // Evaluate the moving prominence in plate coordinates. Glide at
  // the skin is smaller than excursion of the bone under the muscle.
  float bladeContour(vec2 u) {
    vec2 spine=vec2((u.x-.014)/.064,(u.y-.026-.34*u.x)/.029);
    vec2 lower=vec2((u.x+.019+.18*u.y)/.036,(u.y+.027)/.064);
    return .0032*exp(-dot(spine,spine))+.0041*exp(-dot(lower,lower));
  }
  vec3 bladeShift(vec3 p,vec4 axis,float lift) {
    float reach=axis.z;
    vec2 arm=p.xy-vec2(.095,1.332);
    vec2 center=vec2(.022*reach+.011*lift,.016*lift-.005*reach);
    vec2 u=mat2(axis.x,-axis.y,axis.y,axis.x)*(arm-center);
    vec2 span=arm/vec2(.072,.106);
    float plate=exp(-dot(span,span));
    float contour=bladeContour(arm)-bladeContour(u)*(1.-.18*reach);
    // Posterior tilt brings the upper edge back as the inferior
    // angle wraps forward. Protraction carries the lateral edge
    // around the rib cage.
    float tilt=.36*lift;
    vec3 glide=vec3(.45*center.x-.18*axis.y*arm.y,.43*center.y+.14*axis.y*arm.x,
      .0037*reach-.25*tilt*arm.y);
    float edge=(1.-smoothstep(-.046,.008,p.z))*(1.-smoothstep(.185,.255,p.x));
    return edge*(plate*glide+vec3(0.,0.,axis.w*contour));
  }
`;
