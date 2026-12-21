import type { WebGLProgramParametersWithUniforms } from "three";

// Position and lighting use the same thigh load. Under full flexion the
// waistband slides farther up than a straight bone interpolation allows.
export const thighLoad=`
  vec4 distributeLoad(vec4 ids,vec4 weights,vec3 p) {
    if(p.y<=.666 || p.y>=1.114) return weights;
    vec4 l=1.-step(vec4(.5),abs(ids-hipRoll.x));
    vec4 r=1.-step(vec4(.5),abs(ids-hipRoll.y));
    float band=smoothstep(.666,.748,p.y)*(1.-smoothstep(1.016,1.114,p.y));
    float frontHip=smoothstep(-.06,.102,p.z);
    // Preserve the split between the legs and the relative contribution
    // of each vertebra when remapping the combined thigh weight.
    float influence=dot(l+r,weights);
    float bend=dot(hipRoll.z*l+hipRoll.w*r,weights)/max(.0001,influence);
    float k=band*bend*mix(.33,.76,frontHip);
    float target=smoothstep(.035,.914,influence);
    float share=mix(influence,target,k);
    if(bend>0. && p.y<.772 && p.z>.05 && influence>.61 && share<1.) {
      float u=max(0.,p.y-.67245);
      float load=1.-share,cap=(43.+13.*smoothstep(.14,.22,p.z))*u*u;
      float edge=min(.046,min(.4*load,.7*cap));
      float d=max(0.,edge-abs(load-cap));
      float change=max(0.,load-cap)+.25*d*d/max(1.e-7,edge);
      float strength=smoothstep(.05,.13,p.z)*smoothstep(.666,.673,p.y)*(1.-smoothstep(.70,.772,p.y));
      share+=.84*strength*smoothstep(.61,.825,influence)*smoothstep(.034,.455,bend)*change;
    }
    weights*=mix(vec4((1.-share)/max(.0001,1.-influence)),
      vec4(share/max(.0001,influence)),l+r);
    return weights/dot(weights,vec4(1.));
  }
`;

// Follow the changing rib, shoulder, and hip surface in each tangent
// direction. Differentiate offsets in their native spaces. Rib expansion
// precedes skinning, while shoulder and hip motion follow the blend.
const projection=`
  // Shortening in the anterior thigh acts before skinning. Include it
  // both in the changing bone lever and in the material derivative.
  vec3 trunkRest(vec3 p) {
    vec3 rest=ribShift(p)+segmentOffset*kneeShift;
    if(p.y<.891) {
      vec2 effort=p.x>0. ? legLoad.xz : legLoad.yw;
      rest+=limbShift(p,proximity,effort,definition);
    }
    return rest;
  }
  vec3 trunkShift(vec3 p,mat3 rotation,vec3 rest) {
    return rotation*rest+shoulderShift(p)+hipCorrection(p)+tissueShift(p);
  }
  vec3 trunkAxis(vec3 axis,vec3 change,vec3 shift,mat3 rotation,mat3 relative,
    vec4 weights,vec4 bent,vec4 ids,vec3 p) {
    const float stepSize=.00064;
    vec3 target=p+axis*stepSize;
    vec4 trial=weights+stepSize*vec4(-dot(change,vec3(1.)),change);
    vec4 delta=distributeLoad(ids,trial,target)-bent;
    vec3 offset=relative*delta.yzw+trunkShift(target,rotation,trunkRest(target))-shift;
    return rotation*axis+offset/stepSize;
  }
`;

export function trunkLight(shader:WebGLProgramParametersWithUniforms,knit=false,depth=false) {
  const hook=depth ? "#include <begin_vertex>" : "#include <defaultnormal_vertex>";
  const inputs=knit ? "attribute vec4 jointX; attribute vec3 jointY;\n" : "";
  shader.vertexShader=inputs+shader.vertexShader.replace("void main() {",projection+"void main() {")
    .replace(hook,`
    #ifdef KNIT_SEAM
      vec3 restAxis=lining;
      #ifdef KNIT_COURSE
        // A horizontal course crosses the rib cage and turns with the
        // shoulder strap. Use the skinning frame outside the load field.
        vec3 fibre=cross(vec3(0.,1.,0.),lining);
        if(pattern.y>1.338) {
          float yoke=smoothstep(1.338,1.425,pattern.y);
          fibre*=lining.z<0. ? -1. : 1.;
          fibre=mix(fibre,vec3(1.,0.,0.)-lining.x*lining,yoke);
        }
        clothCourse=mat3(modelViewMatrix)*mat3(skinMatrix)*fibre;
      #endif
      vec3 knitAxis=mat3(skinMatrix)*lining;
      knitAxis*=inversesqrt(max(1.e-6,dot(knitAxis,knitAxis)));
    #else
      vec3 restAxis=normal;
    #endif
    if(jointX.w==-3. && position.y>.633 && position.y<1.537) {
      vec3 ref=abs(restAxis.y)>.85 ? vec3(1.,0.,0.) : vec3(0.,1.,0.);
      vec3 u=normalize(cross(ref,restAxis));
      vec3 v=cross(restAxis,u);
      mat3 rotation=mat3(skinMatrix);
      vec3 materialShift=trunkRest(position);
      vec4 p=bindMatrix*vec4(position+materialShift,1.);
      vec3 base=(boneMatX*p).xyz;
      mat3 relative=mat3(bindMatrixInverse)*mat3((boneMatY*p).xyz-base,
        (boneMatZ*p).xyz-base,(boneMatW*p).xyz-base);
      vec3 shift=trunkShift(position,rotation,materialShift);
      vec3 a=trunkAxis(u,jointX.xyz,shift,rotation,relative,restWeights,fittedWeights,skinIndex,position);
      vec3 b=trunkAxis(v,jointY,shift,rotation,relative,restWeights,fittedWeights,skinIndex,position);
      // The contact map acts in posed coordinates after trunk motion.
      // Follow the already differentiated skin and tissue tangents.
      if(kneeLoaded(position)) {
        vec3 point=rotation*position+skinMatrix[3].xyz+kneeOffset+shift;
        contactDirections(position,point,u,v,a,b);
      }
      #ifdef KNIT_COURSE
        clothCourse=mat3(modelViewMatrix)*(a*dot(fibre,u)+b*dot(fibre,v));
      #endif
      vec3 tilted=cross(a,b);
      float gain=smoothstep(.633,.671,position.y)*(1.-smoothstep(1.472,1.537,position.y));
      if(dot(tilted,tilted)>.00001) {
        #ifdef KNIT_SEAM
          // A line of folded tape uses the load gradients and local frame
          // of the facing beneath it. Carry its own rolled cross-section
          // through the rotation between the two garment tangent planes.
          vec3 t=mix(knitAxis,normalize(tilted),gain);
          if(dot(t,t)>.0001) {
            t=normalize(t);
            if(pattern.w<0.) {
              vec3 r=cross(knitAxis,t);
              vec3 delta=cross(r,objectNormal);
              objectNormal+=delta+cross(r,delta)/max(.015,1.+dot(knitAxis,t));
            } else objectNormal=t;
            knitAxis=t;
          }
        #else
          objectNormal=mix(objectNormal,normalize(tilted),gain);
        #endif
      }
    }
    ${hook}`);
}
