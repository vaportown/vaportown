import { Matrix4, Vector4, type Object3D, type WebGLProgramParametersWithUniforms } from "three";
import type { LapMap } from "./fitness-hand-support";
import { handle } from "./fitness-hands";

// In the grip frame the two handles are cylinders along Y. The model's
// own scale cancels, so the contact band uses the handle's bind metres
// even if a shorter actor has a wider build. Project the last fraction
// of the pad after skinning. Taper the correction before the end stops.
export const gripContact=`
  uniform mat4 handToGrip;
  uniform bool holdingTote;
  uniform vec4 supportPlane;
  uniform float thighWeight;
  uniform mat4 thighFrame[2];
  uniform sampler2D thighHeight;
  void restPad(inout vec3 p,vec3 bind,out vec2 contact) {
    contact=vec2(0.);
    int side=bind.x>0. ? 0 : 1;
    mat4 frame=thighFrame[side];
    vec3 uv=(frame*vec4(p,1.)).xyz;
    float row=uv.z*2.-float(side);
    if(row<.006 || row>.994 || uv.x<.008 || uv.x>.992) return;
    vec2 code=textureLod(thighHeight,uv.xz,0.).rg;
    float surface=dot(code,vec2(256.,1.))*(.512/257.)-.128;
    float gap=uv.y-surface;
    if(gap>.012) return;
    vec3 d=vec3(abs(bind.x),bind.yz)-vec3(.48022,1.07843,.19063);
    float u=dot(d,vec3(.42652,-.50324,.75155));
    float weight=thighWeight*smoothstep(-.022,.009,u);
    // The skeleton carries the hand. Let the compressed pad conform
    // to the last few millimetres of relief on a hem or kneecap.
    float h=gap-.00027;
    float lift=.5*(sqrt(h*h+.00000031)-h);
    vec3 normal=vec3(frame[0].y,frame[1].y,frame[2].y);
    p+=normal*(weight*min(lift,.009));
    contact=weight*(1.-smoothstep(vec2(-.0008,.0002),vec2(.002,.008),vec2(gap)));
  }
  void seatPad(inout vec3 p,vec3 bind,out vec2 contact) {
    contact=vec2(0.);
    if(thighWeight>0.) {
      restPad(p,bind,contact);
      return;
    }
    if(!holdingTote) {
      // Contact under the heel of the hand and finger pads. Keep
      // a shallow positive slope inside the patch so the normal is
      // defined through compression. The arch clears the pressure zone.
      float h=dot(supportPlane,vec4(p,1.));
      if(h>=.043) return;
      // Load spreads into the heel before the thinner central arch.
      // Carry some of the motion through the depth of the carpus, then
      // let the dorsal tendons keep their shape. Distances in metres.
      vec3 d=vec3(abs(bind.x),bind.yz)-vec3(.48022,1.07843,.19063);
      float station=dot(d,vec3(.42652,-.50324,.75155));
      float across=dot(d,vec3(.50429,-.55748,-.65948));
      float heel=smoothstep(-.024,.005,station)*(1.-smoothstep(.007,.043,station));
      float load=heel*(.0035+.0014*smoothstep(-.009,.019,across))*
        (1.-smoothstep(.012,.043,h));
      float compressed=h-load;
      float ease=.018+.982*smoothstep(-.0009,.0076,compressed);
      float height=.000067*exp(min(0.,compressed)*220.)+max(0.,compressed)*ease;
      p+=supportPlane.xyz*(mix(height,compressed,smoothstep(.006,.008,compressed))-h);
      contact=1.-smoothstep(vec2(-.001,.0004),vec2(.003,.0074),vec2(compressed));
      return;
    }
    vec3 bar=(handToGrip*vec4(p,1.)).xyz;
    vec2 radial=vec2(bar.x-sign(bar.x)*${(handle.knuckle-handle.inset).toFixed(6)},bar.z+${handle.back});
    float radius=length(radial);
    float clearance=radius-${handle.radius};
    if(clearance>.011 || radius<.0001) return;
    float shaft=1.-smoothstep(.054,.062,abs(bar.y));
    float fit=shaft*(1.-smoothstep(.00096,.00475,clearance));
    vec2 inward=-radial/radius;
    vec3 surfaceNormal=transpose(mat3(handToGrip))*vec3(inward.x,0.,inward.y);
    // The small margin accommodates a straight triangle chord between
    // two samples on the curved bar. Both the depth and color passes use it.
    p+=surfaceNormal*((clearance-.000079)*fit);
    contact=shaft*(1.-smoothstep(vec2(.00057,.00085),vec2(.0021,.0105),vec2(clearance)));
  }
  // A small patch of pad becomes tangent to the actual handle when
  // pressed against it. Preserve the slope where it leaves the bar.
  void padGradient(vec3 p,inout vec3 u,inout vec3 v,vec3 tangent,vec3 bitangent) {
    vec3 a=p+.00015*u,b=p+.00015*v;
    vec2 blend;
    seatPad(p,position,blend);
    seatPad(a,position+.00015*tangent,blend);
    seatPad(b,position+.00015*bitangent,blend);
    u=a-p;
    v=b-p;
  }
`;

export function gripField(skin:Object3D) {
  const frame={value:new Matrix4()},held={value:false};
  const plane={value:new Vector4(0,0,0,1)};
  const studio=new Matrix4();
  const weight={value:0},height={value:null as LapMap["map"]|null};
  const frames={value:[new Matrix4(),new Matrix4()]};
  return {
    lap(map?:LapMap,amount=1) {
      weight.value=map ? amount : 0;
      if(!map) return;
      height.value=map.map;
      frames.value=map.surface;
    },
    set(grip?:Object3D,support?:Object3D|null) {
      held.value=!!grip;
      if(grip) frame.value.copy(grip.matrixWorld).invert().multiply(skin.matrixWorld);
      if(support===undefined || grip) {
        plane.value.set(0,0,0,1);
        return;
      }
      // Subtract the tracking camera's slot transform, including the
      // actor scale. Height is evaluated in the pose's metre frame.
      studio.copy(skin.matrixWorld);
      if(support) studio.premultiply(frame.value.copy(support.matrixWorld).invert());
      const m=studio.elements;
      return plane.value.set(m[1],m[5],m[9],m[13]);
    },
    bind(shader:WebGLProgramParametersWithUniforms) {
      shader.uniforms.handToGrip=frame;
      shader.uniforms.holdingTote=held;
      shader.uniforms.supportPlane=plane;
      shader.uniforms.thighFrame=frames;
      shader.uniforms.thighHeight=height;
      shader.uniforms.thighWeight=weight;
      shader.vertexShader=gripContact+shader.vertexShader.replace("#include <project_vertex>",`
        seatPad(transformed,position,handPad.zw);
        #include <project_vertex>`);
    },
  };
}
