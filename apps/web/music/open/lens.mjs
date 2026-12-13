// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from '../runtime/three.mjs';
import {optics} from './edits.mjs';
import {print} from './print.mjs';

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
` + optics + `
vec3 film(vec3 x){
  x = max(vec3(0.),x);
  return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14),0.,1.);
}
` + print + `
void main() {
  vec2 p = uv - .5;
  float r = dot(p,p);
  vec2 q=(uv-frame.xy)*frame.zw;
  float upper=smoothstep(-.31,.025,q.y);
  vec2 ray=cameraRay(q,upper);
  bool tape=setLight.x>.5&&setLight.x<2.5;
  if(tape)ray=handheld(ray);
  vec2 split=tear(ray,glitch.x*upper);
  vec2 st=fold((ray+split)/frame.zw+frame.xy);
  vec2 d = p * (.0015 + grade.z * .007) * r;
  d+=upper*(.34*split+.024*glitch.y*glitch.y*ray+.0042*glitch.x*vec2(1.,0.));
  vec4 centre=texture(source,st);
  vec3 rgb=vec3(texture(source,fold(st+d)).r,centre.g,texture(source,fold(st-d)).b);
  rgb=drag(st,q,rgb,glitch.z*upper);
  vec3 glow = .18 * texture(nearGlow,st).rgb + .23 * texture(midGlow,st).rgb
            + .31 * texture(farGlow,st).rgb + .28 * texture(haze,st).rgb;
  vec3 col = rgb + glow * grade.y;
  col *= 1. - smoothstep(.05,.58,r) * .62;
  col = pow(film(col * grade.x),vec3(.45455));
  if(plate.y>.0){
    vec2 px=vec2(.00186)/frame.zw;
    vec3 dx=texture(nearGlow,st+vec2(px.x,0.)).rgb-texture(nearGlow,st-vec2(px.x,0.)).rgb;
    vec3 dy=texture(nearGlow,st+vec2(0.,px.y)).rgb-texture(nearGlow,st-vec2(0.,px.y)).rgb;
    float edge=smoothstep(.028,.47,length(vec2(lightness(dx),lightness(dy))));
    vec3 printed=printColour(q,col,smoothstep(.11,.83,centre.a),edge);
    float mixIn=plate.y*max(.15,upper)*(.84+.16*plate.w)*smoothstep(.02,.46,grade.x);
    col=mix(col,printed,mixIn);
  }
  if(tape)col=mix(col,camcorder(q,st,col,glow),smoothstep(.015,.39,grade.x));
  if(setLight.x>2.5&&q.y>-.31)
    col=mix(col,pasteUp(q,st,col,centre.a),upper*smoothstep(.02,.33,grade.x));
  float grain = fract(52.982 * fract(dot(floor(uv*resolution),vec2(.06711,.005837)) + grade.w));
  col += (grain - .5) * .023;
  pixelColour = vec4(col,1.);
}`;

export function lens(renderer, uniforms, software) {
  const camera = new T.Camera(), scene = new T.Scene();
  const hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  const type = hdr ? T.HalfFloatType : T.UnsignedByteType;
  const full = new T.WebGLRenderTarget(1, 1, {type});
  const mirrored = new T.WebGLRenderTarget(1, 1, {type});
  uniforms.mirror.value = mirrored.texture;
  const gl = renderer.getContext();
  const samples = gl.getInternalformatParameter(gl.RENDERBUFFER, hdr ? gl.RGBA16F : gl.RGBA8, gl.SAMPLES);
  const mips = Array.from({length: 5}, () => new T.WebGLRenderTarget(1, 1, {type, depthBuffer: false}));
  const fit = (w, h) => {
    // Spend spare pixels on the bevels at small sizes. Larger buffers
    // already have dense coverage, and a multisample HDR target is costly.
    full.samples = !software && w * h <= 1350000 ? (samples?.find(n => n <= 4) ?? 0) : 0;
    full.setSize(w, h);
    mirrored.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2));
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
    camera: {value: new T.Vector4()}, glitch: {value: new T.Vector4()}, plate: {value: new T.Vector4()},
    phase: {value: new T.Vector4()}, frame: uniforms.frame, setLight: uniforms.setLight, clock: uniforms.clock,
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), blur);
  quad.frustumCulled = false;
  scene.add(quad);
  return {
    resize: fit,
    draw(stage, eye, exposure, bloom, fringe, grain, edit) {
      // The mirror sees only the actors. A second reflection across X
      // preserves triangle winding. Undo that flip when sampling the floor.
      renderer.setRenderTarget(mirrored);
      eye.layers.set(1);
      uniforms.lookingGlass.value = 1;
      renderer.render(stage, eye);
      uniforms.lookingGlass.value = 0;
      eye.layers.set(0);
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
      finish.uniforms.camera.value.fromArray(edit.camera);
      finish.uniforms.glitch.value.fromArray(edit.glitch);
      finish.uniforms.plate.value.fromArray(edit.print);
      finish.uniforms.phase.value.fromArray(edit.phase);
      finish.uniforms.resolution.value.set(full.width, full.height);
      quad.material = finish;
      renderer.render(scene, camera);
    },
    dispose() {
      quad.geometry.dispose();
      for (const resource of [full, mirrored, ...mips, blur, finish]) resource.dispose();
    },
  };
}
