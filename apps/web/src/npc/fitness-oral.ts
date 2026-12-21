import * as T from "three";

// Opposed points on the inner edges of the upper and lower lip, in
// bind millimetres from the centre line to one corner of the mouth.
const rim=[
  [0,1579.9,158,0,1579.9,160],
  [4.9,1580.6,157.4,5.5,1580.2,159.8],
  [10.3,1581.1,156.9,11,1580.9,156.8],
  [14.9,1580.8,154.4,16.2,1580.5,151],
  [18.1,1580.5,153.7,19.9,1579.6,149.7],
  [21.9,1580.1,150.5,21.9,1579.2,148.2],
  [23.4,1579.7,149.8,23.3,1578.5,149.6],
];
export function oralContact(skin:T.SkinnedMesh) {
  const g=skin.geometry,p=g.getAttribute("position"),indices=g.getAttribute("skinIndex"),weights=g.getAttribute("skinWeight");
  const {bones,boneInverses}=skin.skeleton;
  const jaw=bones.findIndex(b=>b.name==="Jaw"),head=bones.findIndex(b=>b.name==="Head");
  const joint=bones[jaw];
  if(!joint || joint.parent!==bones[head]) throw Error("Missing jaw pivot");
  const toHead=boneInverses[head]!.clone().invert(),rotation=new T.Matrix4();
  function nearest(row:number[],k:number,side:number) {
    let best=.39,index=-1;
    for(let i=0;i<p.count;i++) {
      if(p.getZ(i)<.14 || Math.abs(p.getY(i)-1.58)>.005) continue;
      const d=(p.getX(i)*side*1000-row[k]!)**2+(p.getY(i)*1000-row[k+1]!)**2+(p.getZ(i)*1000-row[k+2]!)**2;
      if(d<best) {best=d;index=i;}
    }
    if(index<0) throw Error("Missing lip landmark");
    let weight=0;
    for(let c=0;c<4;c++) if(indices.getComponent(index,c)===jaw) weight+=weights.getComponent(index,c);
    return {index,weight};
  }
  const samples=Array.from({length:rim.length*2-1},(_,i)=>{
    const j=i+1-rim.length,band=rim[Math.abs(j)]!,side=j<0?-1:1;
    return [nearest(band,0,side),nearest(band,3,side)] as const;
  });
  const lip=samples.map(()=>new T.Vector4());
  const a=new T.Vector3(),b=new T.Vector3(),work=new T.Vector3();
  const influences=skin.morphTargetInfluences!,open=skin.morphTargetDictionary!["sound:open"]!;
  const shape=g.morphAttributes.position![open]!;
  function read(out:T.Vector3,{index,weight}:typeof samples[number][number]) {
    T.Mesh.prototype.getVertexPosition.call(skin,index,out);
    if(weight) out.lerp(work.copy(out).applyMatrix4(rotation),weight);
  }
  return {
    uniforms:{mandible:{value:rotation},aperture:{value:lip}},
    sample(press:number) {
      joint.updateMatrix();
      rotation.multiplyMatrices(toHead,joint.matrix).multiply(boneInverses[jaw]!);
      // The central separation is affine in the opening target at a
      // fixed jaw angle. Solve it directly, including the animated jaw
      // and the person's smile, so a closure can override either.
      const [upper,lower]=samples[rim.length-1]!;
      read(a,upper);
      read(b,lower);
      const gap=a.y-b.y;
      const contact=T.MathUtils.smoothstep(press,.045,.412);
      if(contact>0 || gap<-.00015) {
        const lowerDelta=work.fromBufferAttribute(shape,lower.index);
        const e=rotation.elements;
        const y=e[1]!*lowerDelta.x+e[5]!*lowerDelta.y+e[9]!*lowerDelta.z;
        const rate=shape.getY(upper.index)-T.MathUtils.lerp(lowerDelta.y,y,lower.weight);
        const target=T.MathUtils.lerp(Math.max(-.00015,gap),-.000075,contact);
        if(rate>.003) influences[open]=T.MathUtils.clamp(influences[open]!+(target-gap)/rate,-.46,.9);
      }
      for(let i=0;i<samples.length;i++) {
        const [u,l]=samples[i]!;
        read(a,u);
        read(b,l);
        lip[i]!.set(.5*(a.x+b.x),a.y,b.y,.5*(a.z+b.z));
      }
    },
  };
}

// Shade from the actual opening in skull coordinates. The angular
// extent of the gap drops at the commissures and with depth. A bright
// window cannot illuminate the rear molars like the central incisors.
const fields=`
  varying vec3 oralPoint;
  varying vec2 tooth;
`;
export const lipMarginGLSL=`
  uniform vec4 aperture[13];
  vec3 oralRim(float x) {
    vec4 lo=aperture[0];
    vec3 margin=lo.yzw;
    for(int k=1;k<13;k++) {
      vec4 hi=aperture[k];
      margin=mix(margin,hi.yzw,clamp((x-lo.x)/max(.0002,hi.x-lo.x),0.,1.));
      lo=hi;
    }
    return margin;
  }
`;
const cavityGLSL=lipMarginGLSL+`
  float incident(vec3 p) {
    vec3 margin=oralRim(p.x);
    float depth=max(.002,margin.z-p.z);
    float range=atan((margin.x-p.y)/depth)-atan((margin.y-p.y)/depth);
    float side=min(p.x-aperture[0].x,aperture[12].x-p.x);
    return smoothstep(-.008,.013,side)*smoothstep(-.04,1.61,range);
  }
`;
export function mouthLight(shader:T.WebGLProgramParametersWithUniforms,
    mouth:ReturnType<typeof oralContact>,tongue:boolean) {
  Object.assign(shader.uniforms,mouth.uniforms);
  shader.vertexShader=fields+"uniform mat4 mandible;\n"+shader.vertexShader.replace("#include <begin_vertex>",`
    #include <begin_vertex>
    oralPoint=mix(position,(mandible*vec4(position,1.)).xyz,skinWeight.y);
    tooth=vec2(position.y,skinWeight.y);`);
  shader.fragmentShader=fields+cavityGLSL+shader.fragmentShader.replace("#include <opaque_fragment>",tongue ? `
    outgoingLight*=vec3(.107,.065,.056)+vec3(.373,.222,.185)*incident(oralPoint);
    #include <opaque_fragment>` : `
    float gate=incident(oralPoint);
    float upper=1.-tooth.y;
    float front=1.-smoothstep(.009,.024,abs(oralPoint.x));
    float crown=mix(1.579-tooth.x,tooth.x-1.581,upper);
    float edge=1.-smoothstep(-.0008,.0028,crown);
    float gum=smoothstep(.0065,.012,crown);
    vec3 enamel=diffuseColor.rgb*mix(vec3(.118,.094,.08),vec3(.391,.366,.326),gate);
    vec3 light=outgoingLight*(.329+.67*gate)+enamel;
    light*=.43+.57*front;
    light*=.64+.36*upper;
    light*=mix(vec3(1.),vec3(.74,.31,.28),gum);
    outgoingLight=light*(1.-edge*vec3(.169,.118,.071));
    #include <opaque_fragment>`);
}
