// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from '../runtime/three.mjs';

export const screenVertex = `
precision highp float;
in vec3 position;
out vec2 uv;
void main(){
  uv = position.xy * .5 + .5;
  gl_Position = vec4(position.xy, 0., 1.);
}`;

// Filter on the way down. Blurring a single bright texel after decimation
// makes sparks twinkle as they cross a pixel boundary.
const filter = `
precision highp float;
uniform sampler2D source;
uniform vec2 pixel;
in vec2 uv;
out vec4 pixelColour;
void main(){
  vec2 r = pixel * .92, s = vec2(r.x,-r.y);
  vec3 sum = texture(source,uv).rgb * .25;
  sum += (texture(source,uv+r).rgb + texture(source,uv-r).rgb +
          texture(source,uv+s).rgb + texture(source,uv-s).rgb) * .125;
  sum += (texture(source,uv+vec2(2.*r.x,0.)).rgb + texture(source,uv-vec2(2.*r.x,0.)).rgb +
          texture(source,uv+vec2(0.,2.*r.y)).rgb + texture(source,uv-vec2(0.,2.*r.y)).rgb) * .0625;
  pixelColour = vec4(sum,1.);
}`;

const grade = `
precision highp float;
uniform sampler2D source, nearGlow, midGlow, farGlow, haze;
uniform vec4 grade;
uniform vec2 resolution;
in vec2 uv;
out vec4 pixelColour;
vec3 film(vec3 x){
  x = max(vec3(0.),x);
  return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14),0.,1.);
}
void main() {
  vec2 p = uv - .5;
  float r = dot(p,p);
  vec2 d = p * (.0015 + grade.z * .007) * r;
  vec3 rgb = vec3(texture(source,uv+d).r,texture(source,uv).g,texture(source,uv-d).b);
  vec3 glow = .18 * texture(nearGlow,uv).rgb + .23 * texture(midGlow,uv).rgb
            + .31 * texture(farGlow,uv).rgb + .28 * texture(haze,uv).rgb;
  vec3 col = rgb + glow * grade.y;
  col *= 1. - smoothstep(.05,.58,r) * .62;
  col = pow(film(col * grade.x),vec3(.45455));
  float grain = fract(52.982 * fract(dot(floor(uv*resolution),vec2(.06711,.005837)) + grade.w));
  col += (grain - .5) * .023;
  pixelColour = vec4(col,1.);
}`;

export function lens(renderer) {
  const camera = new T.Camera(), scene = new T.Scene();
  const hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  const type = hdr ? T.HalfFloatType : T.UnsignedByteType;
  const full = new T.WebGLRenderTarget(1, 1, {type});
  const gl = renderer.getContext();
  const samples = gl.getInternalformatParameter(gl.RENDERBUFFER, hdr ? gl.RGBA16F : gl.RGBA8, gl.SAMPLES);
  const mips = Array.from({length: 5}, () => new T.WebGLRenderTarget(1, 1, {type, depthBuffer: false}));
  const fit = (w, h) => {
    // Spend spare pixels on the bevels at small sizes. Larger buffers
    // already have dense coverage, and a multisample HDR target is costly.
    full.samples = w * h <= 1350000 ? (samples?.find(n => n <= 4) ?? 0) : 0;
    full.setSize(w, h);
    for (const mip of mips) {
      w = Math.max(1, w >> 1); h = Math.max(1, h >> 1);
      mip.setSize(w, h);
    }
  };
  const pass = (fragmentShader, uniforms) => new T.RawShaderMaterial({glslVersion: T.GLSL3,
    vertexShader: screenVertex, fragmentShader, uniforms, depthTest: false, depthWrite: false,
  });
  const blur = pass(filter, {source: {value: null}, pixel: {value: new T.Vector2()}});
  const finish = pass(grade, {
    source: {value: full.texture}, nearGlow: {value: mips[0].texture}, midGlow: {value: mips[1].texture},
    farGlow: {value: mips[3].texture}, haze: {value: mips[4].texture},
    grade: {value: new T.Vector4()}, resolution: {value: new T.Vector2()},
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), blur);
  quad.frustumCulled = false;
  scene.add(quad);
  return {
    resize: fit,
    draw(stage, eye, exposure, bloom, fringe, grain) {
      renderer.setRenderTarget(full);
      renderer.render(stage, eye);
      let src = full;
      quad.material = blur;
      for (const mip of mips) {
        blur.uniforms.source.value = src.texture;
        blur.uniforms.pixel.value.set(1 / src.width, 1 / src.height);
        renderer.setRenderTarget(mip);
        renderer.render(scene, camera);
        src = mip;
      }
      renderer.setRenderTarget(null);
      finish.uniforms.grade.value.set(exposure, bloom, fringe, grain);
      finish.uniforms.resolution.value.set(full.width, full.height);
      quad.material = finish;
      renderer.render(scene, camera);
    },
    dispose() {
      quad.geometry.dispose();
      for (const resource of [full, ...mips, blur, finish]) resource.dispose();
    },
  };
}
