import { Matrix4, Quaternion, Vector3, Vector4, type SkinnedMesh, type WebGLProgramParametersWithUniforms } from "three";

// The rig records the orientation of the hand relative to the forearm.
// Separate rotation about the long axis from flexion at the carpus. The
// proximal and distal ends use identical transforms in every mesh.
export function wristRotation(relative:Quaternion,axis:Vector3,swing:Vector4) {
  const {x,y,z,w}=relative;
  const spin=x*axis.x+y*axis.y+z*axis.z;
  const sign=w<0 ? -1 : 1;
  const length=Math.hypot(w,spin);
  const s=length>1.e-7 ? sign*spin/length : 0;
  const c=length>1.e-7 ? sign*w/length : 1;
  // Remove axial roll on the right, before bending the wrist.
  const a=s*axis.x,b=s*axis.y,d=s*axis.z;
  const u=sign*(x*c-w*a-y*d+z*b);
  const v=sign*(y*c-w*b-z*a+x*d);
  const t=sign*(z*c-w*d-x*b+y*a);
  const size=Math.hypot(u,v,t);
  if(size>1.e-7) swing.set(u/size,v/size,t/size,2*Math.atan2(size,length));
  else swing.set(1,0,0,0);
  return 2*Math.atan2(s,c);
}

// Use the same two virtual joints in the color and shadow programs.
// Instead of blending two distant rotation matrices at the crease, vary
// the angles continuously along the forearm. Linearize each rotation at
// the current vertex. Its position stays on the arc, and the derivative
// carries the change in twist into the normal and the palm tangent frame.
const arc=`
  uniform vec4 wristTurn[2],wristSwing[2],wristPivot[2];
  uniform vec4 wristJoints;
  uniform mat4 wristUnbind;
  #ifdef WRIST_CUFF
    uniform vec4 wristGrip;
  #endif
  mat3 spinAround(vec3 a,float angle) {
    float c=cos(angle),s=sin(angle);
    return c*mat3(1.)+(1.-c)*outerProduct(a,a)+s*mat3(
      vec3(0.,a.z,-a.y),vec3(-a.z,0.,a.x),vec3(a.y,-a.x,0.));
  }
  vec2 wristRamp(float u,float lo,float hi) {
    float r=clamp((u-lo)/(hi-lo),0.,1.);
    return vec2(r*r*(3.-2.*r),6.*r*(1.-r)/(hi-lo));
  }
  mat4 wristLink(mat4 oldPose,mat4 arc,vec2 amount,vec3 direction,vec4 anchor) {
    mat4 delta=arc-oldPose;
    mat4 result=oldPose+amount.x*delta;
    // Derivative of the blend at its two ends. The fourth column cancels
    // this extra term at the vertex, leaving only the tangent correction.
    vec3 slope=direction*amount.y;
    return result+outerProduct(delta*anchor,vec4(slope,-dot(slope,anchor.xyz)));
  }
`;
const deform=`
  float wristArea=0.;
  if(abs(position.x)>.301 && position.y<1.272 && position.z>-.013) {
    int arm=position.x>0. ? 0 : 1;
    vec2 joints=arm==0 ? wristJoints.xy : wristJoints.zw;
    vec3 pivot=wristPivot[arm].xyz;
    vec4 roll=wristTurn[arm],swing=wristSwing[arm];
    vec3 offset=position-pivot;
    float u=dot(offset,roll.xyz);
    if(u>-.183 && u<.046 && (abs(roll.w)+swing.w)>.00001) {
      vec2 turn=wristRamp(u,-.148,.014)*roll.w;
      mat3 stretch=mat3(1.);
      #ifdef WRIST_CUFF
        turn*=wristGrip.x;
        // At a loaded bend a wide sleeve rides up the arm. Let the
        // last few centimetres turn less and over a longer span so
        // the inside of the fold keeps a positive area. A ribbed cuff
        // stretches and stays closer to the carpus.
        float loose=smoothstep(.0015,.0036,wristGrip.w);
        float load=smoothstep(.68,1.49,swing.w);
        float start=-.05-.013*loose-load*mix(.0034,.008,loose);
        float end=.034+.026*loose+load*mix(.0096,.016,loose);
        vec2 bend=wristRamp(u,start,end)*swing.w*wristGrip.y*(1.-.32*load*loose);
        // Pull the sleeve back as the wrist folds, and allow the
        // oblique cross section to widen inside the opening.
        vec2 draw=wristRamp(u,-.132,-.003)*wristGrip.w*swing.w;
        float angle=2.*acos(clamp(abs(cos(.5*roll.w)*cos(.5*swing.w)),0.,1.));
        float clearance=wristGrip.z*smoothstep(.1,2.34,angle)+load*mix(.0004,.00082,loose);
        vec2 widen=wristRamp(u,-.123,-.022)*clearance;
        vec3 normalToArm=offset-roll.xyz*u;
        float radius=max(.001,length(normalToArm));
        vec3 outward=normalToArm/radius;
        offset+=outward*widen.x-roll.xyz*draw.x;
        stretch+=outerProduct(outward*widen.y-roll.xyz*draw.y,roll.xyz)
          +(widen.x/radius)*(mat3(1.)-outerProduct(roll.xyz,roll.xyz)-outerProduct(outward,outward));
      #else
        vec2 bend=wristRamp(u,-.05,.034)*swing.w;
      #endif
      mat3 t=spinAround(roll.xyz,turn.x);
      mat3 b=spinAround(swing.xyz,bend.x);
      mat3 rotation=b*t;
      vec3 radial=rotation*offset;
      vec3 velocity=cross(swing.xyz,radial)*bend.y+
        b*cross(roll.xyz,t*offset)*turn.y;
      mat3 gradient=rotation*stretch+outerProduct(velocity,roll.xyz);
      mat4 curve=mat4(gradient);
      curve[3]=vec4(pivot+radial-gradient*position,1.);
      curve=getBoneMatrix(joints.x)*bindMatrix*curve*wristUnbind;
      vec2 amount=wristRamp(u,-.183,-.151);
      #ifndef WRIST_CUFF
        if(u>0.) amount=vec2(1.,0.)-wristRamp(u,.020,.046);
      #endif
      vec3 axis=roll.xyz*mat3(wristUnbind);
      vec4 anchor=bindMatrix*vec4(position,1.);
      vec4 mask=1.-step(vec4(.5),min(abs(skinIndex-vec4(joints.x)),abs(skinIndex-vec4(joints.y))));
      if(mask.x>.5) boneMatX=wristLink(boneMatX,curve,amount,axis,anchor);
      if(mask.y>.5) boneMatY=wristLink(boneMatY,curve,amount,axis,anchor);
      if(mask.z>.5) boneMatZ=wristLink(boneMatZ,curve,amount,axis,anchor);
      if(mask.w>.5) boneMatW=wristLink(boneMatW,curve,amount,axis,anchor);
      wristArea=dot(mask,skinWeight)*amount.x;
    }
  }
`;

export function wristMotion(skin:SkinnedMesh) {
  const {bones,boneInverses}=skin.skeleton;
  const inverse=skin.bindMatrix.clone().invert();
  const position=(index:number)=>new Vector3().setFromMatrixPosition(
    new Matrix4().multiplyMatrices(inverse,boneInverses[index]!.clone().invert()));
  const hands=["Left","Right"].map(side=>{
    const arm=bones.findIndex(b=>b.name===side+"ForeArm");
    const hand=bones.findIndex(b=>b.name===side+"Hand");
    const pivot=position(hand);
    const axis=pivot.clone().sub(position(arm)).normalize();
    return {arm,hand,pivot:new Vector4(pivot.x,pivot.y,pivot.z,1),axis,turn:new Vector4(axis.x,axis.y,axis.z,0),
      swing:new Vector4(1,0,0,0)};
  });
  const uniforms={
    wristTurn:{value:hands.map(h=>h.turn)},wristSwing:{value:hands.map(h=>h.swing)},
    wristPivot:{value:hands.map(h=>h.pivot)},wristUnbind:{value:inverse},
    wristJoints:{value:new Vector4(hands[0]!.arm,hands[0]!.hand,hands[1]!.arm,hands[1]!.hand)},
  };
  const root=new Matrix4(),m=new Matrix4(),parent=new Quaternion(),relative=new Quaternion();
  const rotation=(id:number,q:Quaternion)=>q.setFromRotationMatrix(
    m.multiplyMatrices(root,bones[id]!.matrixWorld).multiply(boneInverses[id]!).multiply(skin.bindMatrix)).normalize();
  return {
    move(){
      root.copy(skin.matrixWorld).invert();
      for(const {arm,hand,axis,turn,swing} of hands) {
        rotation(arm,parent).invert();
        rotation(hand,relative).premultiply(parent);
        turn.w=wristRotation(relative,axis,swing);
      }
    },
    bind(shader:WebGLProgramParametersWithUniforms,depth=false,cuff?:{value:Vector4}) {
      Object.assign(shader.uniforms,uniforms);
      if(cuff) shader.uniforms.wristGrip=cuff;
      shader.vertexShader=(cuff ? "#define WRIST_CUFF\n" : "")+arc+shader.vertexShader.replace("#include <skinbase_vertex>",
        "#include <skinbase_vertex>\n"+deform);
      if(depth) return;
      shader.vertexShader=shader.vertexShader.replace("#include <defaultnormal_vertex>",`
        // Hands use the two explicit tangent derivatives. The arm and
        // the lower resolution skin need the cofactor of the same map.
        if(wristArea>0.${cuff ? "" : " && jointX.w!=-2."}) {
          mat3 g=mat3(skinMatrix);
          vec3 n=mat3(cross(g[1],g[2]),cross(g[2],g[0]),cross(g[0],g[1]))*normal;
          if(dot(n,n)>.00001) objectNormal=mix(objectNormal,normalize(n),wristArea);
        }
        #include <defaultnormal_vertex>`);
    },
  };
}
