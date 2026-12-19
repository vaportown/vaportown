// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { trial } from "./timing";
import { pigment } from "./look";
import { drawSize, field, joint, positions, record, state, type Vec } from "./model";
import { headland, terrainVertex, terrainPixel } from "./headland";
import { skin, surface } from "./shaders";

type GL = WebGL2RenderingContext;
export function program(gl: GL, vert: string, frag: string, options = "") {
  const p = gl.createProgram()!;
  function attach(type: number, code: string) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, "#version 300 es\nprecision highp float;\nprecision highp int;\n" + options + "\n" + code);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader) ?? "Shader error");
    gl.attachShader(p, shader);
    gl.deleteShader(shader);
  }
  attach(gl.VERTEX_SHADER, vert);
  attach(gl.FRAGMENT_SHADER, frag);
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p) ?? "Program error");
  const locations = new Map<string, WebGLUniformLocation | null>();
  return {
    use() {
      gl.useProgram(p);
    },
    loc(key: string) {
      if (!locations.has(key)) locations.set(key, gl.getUniformLocation(p, key));
      return locations.get(key)!;
    },
  };
}
type Shader = ReturnType<typeof program>;
export type View = {
  yaw: number;
  tilt: number;
  zoom: number;
  focus: number;
  light: number;
  time: number;
  breeze: number;
  costume: number;
  split: number;
  colors?: number;
};
export type Camera = {
  screen: [number, number];
  target: Vec;
  eye: number[];
  scale: number;
  sun: Vec;
};
export function camera(w: number, h: number, view: View, p: Float32Array, cssHeight = h, captured = false): Camera {
  const { yaw, tilt, light, zoom, focus } = view;
  const a = Math.sin(yaw),
    b = Math.cos(yaw),
    c = Math.cos(tilt),
    d = Math.sin(tilt);
  const eye = [b, 0, -a, -a * d, c, -b * d, a * c, d, b * c];
  const sun: Vec = [light === 0 ? -0.86 : 0.86, 0.74, light === 0 ? 0.74 : 0.52];
  const head = joint(p, 5),
    leg = joint(p, 7);
  // On short stages follow part of the ascent to keep the head below the toolbar.
  const follow = Math.max(0, Math.min(0.9, (550 - cssHeight) / 265));
  const root = joint(p, 0);
  const target: Vec =
    focus === 3
      ? [root[0], root[1] + 0.032, root[2]]
      : focus === 1
        ? captured
          ? head
          : [head[0], head[1] + 0.074, head[2] + 0.046]
        : focus === 2
          ? [leg[0], leg[1] - 0.182, leg[2]]
          : [0, 0.911 + follow * p[state + 6]!, 0];
  const size = focus === 1 ? 0.425 : focus === 2 ? 0.927 : focus === 3 ? 0.635 : 2.56;
  const scale = (zoom * Math.min(h, w * (focus === 1 ? 1.22 : focus === 2 ? 1.32 : focus === 3 ? 1.15 : 1.94))) / size;
  return { screen: [w, h], target, eye, sun, scale };
}

export function uniforms(gl: GL, shader: Shader, cam: Camera, view: View) {
  const loc = shader.loc;
  shader.use();
  gl.uniformMatrix3fv(loc("eye"), false, cam.eye);
  gl.uniform3fv(loc("target"), cam.target);
  gl.uniform2fv(loc("screen"), cam.screen);
  gl.uniform1f(loc("scale"), cam.scale);
  gl.uniform3fv(loc("sun"), cam.sun);
  gl.uniform1f(loc("clock"), view.time);
  gl.uniform1f(loc("breeze"), view.breeze);
}

function attributes(gl: GL, indexed: boolean) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const vertices = gl.createBuffer(),
    indices = indexed ? gl.createBuffer() : null;
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  const set = (i: number, n: number, type: number, offset: number, norm = false) => {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, n, type, norm, record, offset);
  };
  set(0, 3, gl.SHORT, 0);
  set(1, 2, gl.UNSIGNED_BYTE, 6);
  set(2, 4, gl.UNSIGNED_BYTE, 8, true);
  set(3, 3, gl.BYTE, 12, true);
  set(4, 1, gl.UNSIGNED_BYTE, 15);
  set(5, 3, gl.BYTE, 16);
  set(6, 1, gl.UNSIGNED_BYTE, 19);
  set(7, 3, gl.BYTE, 20);
  set(8, 1, gl.UNSIGNED_BYTE, 23, true);
  if (indexed) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
  let count = 0;
  return {
    upload(data: Uint8Array, faces?: Uint16Array) {
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      if (faces) gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, faces, gl.STATIC_DRAW);
      count = faces ? faces.length : data.length / record;
    },
    draw() {
      if (!count) return;
      gl.bindVertexArray(vao);
      if (indexed) gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
      else gl.drawArrays(gl.POINTS, 0, count);
    },
  };
}
const palette = [
  [1, 1, 1],
  [2.9, 0.61, 0.4],
  [1.65, 0.82, 1.38],
];
const accents = [
  [1, 1, 1],
  [0.27, 2.43, 4.5],
  [1.14, 2.65, 1.82],
];
export function softwarePose(cam: Camera, v: View, p: Float32Array) {
  const values = new Float32Array(drawSize);
  const c = pigment(v.colors ?? 0);
  values.set(p);
  values.set(
    [
      ...cam.eye,
      ...cam.target,
      cam.scale,
      v.split,
      v.focus,
      v.time,
      v.breeze,
      v.light,
      ...palette[v.costume]!,
      ...accents[v.costume]!,
      ...c.skin,
      ...c.hair,
      ...c.eyes,
      c.beard,
    ],
    p.length,
  );
  return values;
}
export function renderer(gl: GL) {
  const mesh = attributes(gl, true),
    voxels = attributes(gl, false);
  const original = program(gl, skin, surface),
    cubes = program(gl, skin, surface, "#define CUBES");
  const maxSize = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1];
  const tex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, 8, 18);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  const land = program(gl, terrainVertex, terrainPixel);
  const rock = gl.createVertexArray();
  const map = gl.createTexture();
  const fieldData = headland(),
    count = fieldData.length / 12,
    rows = Math.ceil(count / 64);
  const padded = new Float32Array(64 * 12 * rows);
  padded.set(fieldData);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, map);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 192, rows, 0, gl.RGBA, gl.FLOAT, padded);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

  function draw(cam: Camera, view: View, pose: Float32Array) {
    const [w, h] = cam.screen;
    gl.viewport(0, 0, w, h);
    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 8, 18, gl.RGBA, gl.FLOAT, pose, field);
    if (view.focus !== 1) {
      uniforms(gl, land, cam, view);
      gl.uniform3fv(land.loc("foot[0]"), [...joint(pose, 8), ...joint(pose, 11)]);
      gl.uniform1f(land.loc("jump"), pose[state + 6]!);
      gl.uniform1i(land.loc("inspectLegs"), Number(view.focus === 2));
      gl.bindVertexArray(rock);
      gl.uniform1i(land.loc("blocks"), 1);
      gl.drawArrays(gl.TRIANGLES, 0, 18 * count);
    }
    const c = pigment(view.colors ?? 0);
    const set = (s: Shader) => {
      uniforms(gl, s, cam, view);
      const loc = s.loc;
      gl.uniform4fv(loc("bones[0]"), pose, 0, positions);
      gl.uniform4fv(loc("action"), pose, state, 4);
      gl.uniform4f(
        loc("flex"),
        pose[positions + 4 * 12 + 3]!,
        pose[positions + 4 * 15 + 3]!,
        pose[positions + 4 * 6 + 3]!,
        pose[positions + 4 * 9 + 3]!,
      );
      gl.uniform1f(loc("maxSize"), maxSize);
      gl.uniform3fv(loc("dye"), palette[view.costume]!);
      gl.uniform3fv(loc("wrap"), accents[view.costume]!);
      gl.uniform3fv(loc("skinTone"), c.skin);
      gl.uniform3fv(loc("hairTint"), c.hair);
      gl.uniform3fv(loc("irisColor"), c.eyes);
      gl.uniform1f(loc("beard"), c.beard);
      gl.uniform1i(loc("calves"), 0);
    };
    const stop = Math.round(w * view.split);
    gl.enable(gl.SCISSOR_TEST);
    if (stop > 0) {
      gl.scissor(0, 0, stop, h);
      set(original);
      gl.uniform1f(original.loc("underlay"), 0);
      mesh.draw();
    }
    if (stop < w) {
      gl.scissor(stop, 0, w - stop, h);
      // The continuous inner layer closes gaps where cells move apart
      // at knees and elbows. Leave the stepped voxel relief in front.
      set(original);
      gl.uniform1f(original.loc("underlay"), 0.004);
      mesh.draw();
      set(cubes);
      voxels.draw();
    }
    gl.disable(gl.SCISSOR_TEST);
  }
  function measure(cam: Camera, view: View, pose: Float32Array, reverse: boolean) {
    const pixel = new Uint8Array(4);
    const [w, h] = cam.screen;
    const complete = (split: number) => {
      draw(cam, { ...view, split }, pose);
      // A completed one-pixel read includes the GPU wait. Without it the
      // timer can measure submission alone on an asynchronous driver.
      gl.readPixels(w >> 1, h >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    };
    const times = trial(reverse, complete);
    // Wait for any restore outside the timer. Otherwise the following
    // sample can include the cost of drawing the user's original view.
    if (view.split !== Number(reverse)) complete(view.split);
    return times;
  }
  return { mesh: mesh.upload, grid: voxels.upload, draw, measure };
}
