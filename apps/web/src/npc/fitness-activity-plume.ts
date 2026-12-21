import * as T from "three";
import { dimensions, type MouthState } from "./fitness-kinetic-mouth";
import type { RigPath } from "./fitness-inertia";

const tau=2*Math.PI,n=60;
const ease=T.MathUtils.smootherstep;
const vertexShader=`
  attribute vec4 wisp;
  varying vec3 cloud;
  varying float amount;
  void main() {
    vec4 p=modelViewMatrix*vec4(position,1.);
    vec2 local=uv*2.-1.;
    vec2 direction=vec2(cos(wisp.w),sin(wisp.w));
    vec2 side=vec2(-direction.y,direction.x);
    p.xy+=(direction*wisp.x*local.x+side*wisp.y*local.y)*length(modelViewMatrix[0].xyz);
    gl_Position=projectionMatrix*p;
    cloud=vec3(local,wisp.w);
    amount=wisp.z;
  }
`;
const fragmentShader=`
  varying vec3 cloud;
  varying float amount;
  void main() {
    vec2 d=cloud.xy;
    float phase=cloud.z;
    d.x+=.094*sin(4.*d.y+phase)+.053*cos(9.*d.y+phase);
    d.y+=.076*cos(6.*d.x-1.3*phase);
    float a=max(0.,1.-dot(d,d));
    float ring=.782+.218*cos(16.*d.x+phase+2.1*sin(7.2*d.y));
    ring*=.838+.162*cos(12.*d.y+sin(6.1*d.x)+2.*phase);
    float light=.485+.232*d.y-.031*d.x+.146*cos(3.62*d.x-5.16*d.y+phase);
    gl_FragColor=vec4(vec3(.896,.973,1.071)*light,amount*a*a*ring);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Interpolate the recorded motion in the actor's unscaled studio frame.
// These matrices map a point in the neutral mesh to a pose. Sampling the
// emitter at its birth time prevents a wisp from turning with the wrist.
function history(rig:RigPath|undefined,id:number|undefined) {
  const a=new T.Matrix4(),b=new T.Matrix4();
  return (t:number)=>{
    if(!rig || id===undefined || !rig.frames.length) return a.identity();
    const q=(t-Math.floor(t))*rig.frames.length,i=Math.floor(q);
    a.copy(rig.frames[i]![id]!);
    b.copy(rig.frames[(i+1)%rig.frames.length]![id]!);
    for(let k=0;k<16;k++) a.elements[k]=T.MathUtils.lerp(a.elements[k]!,b.elements[k]!,q-i);
    return a;
  };
}

export function plume(model:T.Object3D) {
  const geometry=new T.BufferGeometry();
  const vertex=new T.BufferAttribute(new Float32Array(8*n*3),3).setUsage(T.DynamicDrawUsage);
  const wisp=new T.BufferAttribute(new Float32Array(8*n*4),4).setUsage(T.DynamicDrawUsage);
  const uv=[],faces=[];
  for(let i=0;i<2*n;i++) {
    const a=4*i;
    uv.push(0,0,1,0,1,1,0,1);
    faces.push(a,a+1,a+2,a+2,a+3,a);
  }
  geometry.setAttribute("position",vertex);
  geometry.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  geometry.setAttribute("wisp",wisp);
  geometry.setIndex(faces);
  const material=new T.ShaderMaterial({vertexShader,fragmentShader,transparent:true,depthWrite:false});
  const mesh=new T.Mesh(geometry,material);
  mesh.name="Air trail";
  mesh.frustumCulled=false;
  mesh.renderOrder=20;
  model.add(mesh);
  const inv=new T.Matrix4(),point=new T.Vector3(),mouth=new T.Vector3(),axis=new T.Vector3();
  const back=new T.Matrix4(),travel=new T.Matrix4();
  const move=(s:MouthState,rig:RigPath|undefined,seconds:number,wind:number,amount:number)=>{
    inv.copy(model.matrix).invert();
    const vape=s.kind===3;
    const density=amount===2 ? .53 : amount===3 ? 1.7 : 1;
    let count=0;
    for(const breath of [false,true]) {
      if(!breath && vape) continue;
      const joint=breath ? "Head" : s.side ? "RightHand" : "LeftHand";
      const sample=history(rig,rig?.indices.get(joint));
      back.copy(sample(s.phase)).invert().multiply(model.matrix);
      if(breath) mouth.copy(s.lip);
      else mouth.set(0,0,dimensions(s.kind).length).applyMatrix4(s.prop);
      mouth.applyMatrix4(back);
      const life=breath ? 1.29 : 1.61;
      for(let j=0;j<n;j++) {
        const u=(j+.13)/n,age=life*u;
        const emission=s.phase-age/seconds,t=emission-Math.floor(emission);
        const gate=breath ? ease(t,.632,.738)-ease(t,.849,.993) : .68+.25*Math.cos(3*t*tau);
        if(gate<=.001) continue;
        travel.copy(sample(t));
        point.copy(mouth).applyMatrix4(travel);
        // Air travels past the moving figure. A short relaxation time
        // lets the initial jet slow as it entrains the surrounding air.
        const lag=age-.12*(1-Math.exp(-age/.12));
        point.x+=wind*lag;
        point.z-=(rig?.distance??0)*age/seconds;
        const curl=tau*(5*emission+3.616*age);
        const spread=breath ? (vape ? .012+.19*age : .011+.148*age) : .004+.043*age;
        const drift=spread*Math.sqrt(u);
        point.x+=drift*(.623*Math.sin(curl)+.194*Math.sin(curl*2+7.1*age));
        point.z+=spread*u*(.39*Math.cos(curl)+.181*Math.cos(3*curl+4.8*age));
        point.y+=lag*(breath ? .131 : .173)+.451*drift*Math.sin(curl);
        if(breath) {
          axis.set(0,-.093,1).transformDirection(travel);
          point.addScaledVector(axis,.002+.355*(1-Math.exp(-age*2.96))*(.67+.33*gate));
        }
        point.applyMatrix4(inv);
        const r=spread*(.942+.233*Math.cos(2*curl+age));
        const alpha=density*gate*(1-u)**1.66*(breath ? vape ? .224 : .133 : .18)/(1+2.3*u);
        for(let k=0;k<4;k++) {
          vertex.setXYZ(4*count+k,point.x,point.y,point.z);
          wisp.setXYZW(4*count+k,r*1.254,r,alpha,curl);
        }
        count++;
      }
    }
    geometry.setDrawRange(0,count*6);
    vertex.needsUpdate=wisp.needsUpdate=true;
    mesh.visible=count!==0;
  };
  return {mesh,move};
}
