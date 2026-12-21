import { Matrix4, type Texture, type WebGLProgramParametersWithUniforms } from "three";
import type { LapMap } from "./fitness-hand-support";

// Contact with a thigh can be hidden from the camera and the key
// light at the same time. Use the posed pad footprint to attenuate
// the incoming light, including through the gaps between the fingers.
export function lapShade() {
  const map={value:null as Texture|null},weight={value:0};
  const frames={value:[new Matrix4(),new Matrix4()]};
  return {
    set(contact?:LapMap,blend=1) {
      weight.value=contact ? blend : 0;
      if(contact) {
        map.value=contact.map;
        frames.value=contact.surface;
      }
    },
    bind(shader:WebGLProgramParametersWithUniforms) {
      if(!shader.fragmentShader.includes("#include <opaque_fragment>")) return;
      shader.uniforms.padField=map;
      shader.uniforms.padFrame=frames;
      shader.uniforms.padWeight=weight;
      shader.vertexShader=`
        uniform mat4 padFrame[2];
        uniform float padWeight;
        varying vec3 padUV;
        `+shader.vertexShader.replace("#include <project_vertex>",`
          padUV=vec3(-1.);
          if(padWeight>0. && position.y<1.04 && position.y>.29) {
            padUV=(padFrame[position.x>0. ? 0 : 1]*vec4(transformed,1.)).xyz;
          }
          #include <project_vertex>`);
      shader.fragmentShader=`
        uniform sampler2D padField;
        uniform float padWeight;
        varying vec3 padUV;
        `+shader.fragmentShader.replace("#include <opaque_fragment>",`
          if(padWeight>0. && padUV.x>0. && padUV.x<1. && padUV.z>0. && padUV.z<1.) {
            vec3 chart=texture2D(padField,padUV.xz).rgb;
            float h=dot(chart.rg,vec2(256.,1.))*(.512/257.)-.128;
            float contact=chart.b*padWeight*(1.-smoothstep(.004,.015,abs(padUV.y-h)));
            outgoingLight*=1.-vec3(.46,.51,.55)*contact;
          }
          #include <opaque_fragment>`);
    },
  };
}
