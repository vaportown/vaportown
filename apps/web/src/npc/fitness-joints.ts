import * as T from "three";

// The measured bend is independent of the actor's proportions, yaw,
// camera, and the material-dependent load on the flexed muscles.
export function jointAngles(mesh:T.SkinnedMesh) {
  const angle={value:new T.Vector4()};
  const rest=new T.Matrix4(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
  const bone=(name:string)=>mesh.skeleton.bones.find(j=>j.name===name)!;
  const chains=["Arm","UpLeg"].flatMap((start,i)=>["Left","Right"].map(side=>({
    parent:bone(side+start),pivot:bone(side+(i ? "Leg" : "ForeArm")),child:bone(side+(i ? "Foot" : "Hand")),
  })));
  return {angle,measure(){
    rest.copy(mesh.matrixWorld).invert();
    for(let i=0;i<chains.length;i++) {
      const {parent,pivot,child}=chains[i]!;
      b.setFromMatrixPosition(pivot.matrixWorld).applyMatrix4(rest);
      a.setFromMatrixPosition(parent.matrixWorld).applyMatrix4(rest).sub(b);
      c.setFromMatrixPosition(child.matrixWorld).applyMatrix4(rest).sub(b);
      const bend=Math.PI-a.angleTo(c);
      angle.value.setComponent(i,T.MathUtils.smoothstep(bend,.07,i<2 ? 2.07 : 1.76));
    }
  }};
}

// R is redness relative to the local skin tone, G is de-lit luminance,
// B is signed radial detail. The larger form comes from the rig. The
// charts have 16 texels of circular padding either side. Unwind the
// longitude derivative at the back seam before selecting the mip level.
const charts=`
  uniform sampler2D limbDetail;
  uniform vec4 jointBend;
  vec3 skinChart(vec2 d,float v,float offset,float span,float variant) {
    vec2 band=vec2(.5+atan(d.x,d.y)*.159154943,clamp(v,0.,1.));
    vec2 dx=dFdx(band),dy=dFdy(band);
    dx.x-=floor(dx.x+.5);
    dy.x-=floor(dy.x+.5);
    vec2 scale=vec2(offset>1700. ? 2016. : 992.,span)/2048.;
    vec2 uv=scale*band+vec2(16.,offset)/2048.;
    dx*=scale;
    dy*=scale;
    vec3 entry=textureGrad(limbDetail,uv,dx,dy).rgb;
    if(offset<1700.) {
      vec3 alt=textureGrad(limbDetail,uv+vec2(.5,0.),dx,dy).rgb;
      entry=mix(entry,alt,variant);
    }
    return (entry*255.-128.)/vec3(1820.,642.,69.);
  }
  void applyField(vec3 val,float mask,float pressure,float depth,inout vec3 color,inout float height,inout float rough) {
    float fine=1.-smoothstep(.0016,.008,depth);
    float r=val.r*(.86+.57*pressure);
    float value=val.g*(.66+.61*fine);
    float fold=val.b*pressure;
    color*=1.+mask*(vec3(.89,-.72,-1.04)*r+value+.047*min(0.,fold));
    rough+=mask*(.34*value+.052*fold);
    height+=.00086*mask*fold*(.45+.55*fine);
  }
  // The two axes are fit to the straight MPFB bind arm and forearm.
  // Interpolating the tangent at the joint gives a continuous chart
  // even when the wearer straightens an elbow in the source pose.
  void armField(vec3 p,float variant,inout vec3 color,inout float height,inout float rough) {
    float x=abs(p.x);
    if(x<.145 || p.y<.967 || p.y>1.485) return;
    vec3 d=vec3(x,p.yz)-vec3(.352475,1.20765,.01888);
    const vec3 upper=vec3(.669657,-.742654,-.004925);
    const vec3 lower=vec3(.510921,-.516812,.686925);
    const vec3 lateral=vec3(-.741639,-.669062,.048244);
    float h=dot(d,vec3(.63605,-.678551,.367435));
    float t=smoothstep(-.079,.079,h);
    vec3 axis=mix(upper,lower,t);
    float along=dot(d,axis);
    vec3 offset=d-mix(upper,lower,smoothstep(-.018,.018,h))*along;
    vec2 radial=vec2(dot(offset,lateral),dot(offset,cross(lateral,normalize(axis))));
    float v=.5+along*mix(.994683,.999904,t)/.51;
    float mask=smoothstep(.018,.13,v)*(1.-smoothstep(.887,.973,v));
    mask*=smoothstep(.156,.212,x)*(1.-smoothstep(.072,.099,length(radial)));
    float bent=p.x>0.?jointBend.x:jointBend.y;
    float front=smoothstep(-.012,.032,radial.y);
    float crease=exp(-pow(abs(along/.054),2.));
    float stretch=mix(.88-.67*bent,.22+1.03*bent,front);
    float pressure=mix(.87,stretch,crease);
    vec3 val=skinChart(radial,v,1024.,720.,variant);
    applyField(val,mask,pressure,length(fwidth(p)),color,height,rough);
  }
  void limbField(vec3 p,float variant,inout vec3 color,inout float height,inout float rough) {
    float h=p.y,x=abs(p.x);
    if(h>1.016 && h<1.254) {
      vec2 radial=vec2(p.x,p.z-.047);
      float v=(1.254-h)/.238;
      float mask=smoothstep(.02,.21,v)*(1.-smoothstep(.89,.986,v));
      vec3 val=skinChart(radial,v,1744.,304.,0.);
      applyField(val,mask,.58,length(fwidth(p)),color,height,rough);
    }
    if(h<=.183 || h>=.718) return;
    vec2 center=vec2(.19-.029*smoothstep(.142,.4,h)-.043*smoothstep(.38,.646,h),
                      .024+.036*smoothstep(.37,.52,h));
    vec2 radial=vec2(x,p.z)-center;
    float front=smoothstep(-.018,.038,radial.y);
    float bent=p.x>0.?jointBend.z:jointBend.w;
    float cap=exp(-pow(abs((h-.514)/.075),2.));
    // The front straightens under flexion while the back compresses.
    float pressure=mix(.91,mix(.49+.71*bent,1.19-.94*bent,front),cap);
    float v=(.718-h)/.535;
    float mask=smoothstep(.015,.115,v)*(1.-smoothstep(.88,.99,v));
    vec3 val=skinChart(radial,v,0.,1024.,variant);
    applyField(val,mask,pressure,length(fwidth(p)),color,height,rough);
  }
`;

export function jointShader(shader:T.WebGLProgramParametersWithUniforms,arms:boolean,texture:T.Texture|undefined,
    angle:{value:T.Vector4}) {
  if(!texture) return;
  shader.uniforms.limbDetail={value:texture};
  shader.uniforms.jointBend=angle;
  if(!arms) shader.fragmentShader="uniform vec4 faceTile;\n"+shader.fragmentShader;
  const rest=arms ? "browPoint" : "limbRest";
  shader.fragmentShader=charts+shader.fragmentShader.replace("diffuseColor.rgb*=mix(vec3(1.),coloration",`
    float variation=clamp(.12+.57*faceTile.x+.17*tissueTone.y+.12*sign(${rest}.x),0.,1.);
    ${arms ? "armField" : "limbField"}(${rest},variation,coloration,skinHeight,finishChange);
    diffuseColor.rgb*=mix(vec3(1.),coloration`);
}
