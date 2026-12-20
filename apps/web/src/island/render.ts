// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { boxes, boxFloats, mostBoxes } from "./animals";
import { partBytes, Stat, tileBytes, TX, TY, TZ, X, Y, Z, type Ray, type View } from "./model";
import { animalColor, animalVertex, boltColor, boltVertex, dropColor, dropVertex, land, screen } from "./shaders";

export interface Camera { yaw: number; pitch: number; zoom: number; x: number; y: number; z: number }
type V3 = [number, number, number];
interface Program { p: WebGLProgram; u(name: string): WebGLUniformLocation | null }
const far = 640;

export class Renderer {
  readonly gl: WebGL2RenderingContext;
  readonly cam: Camera = { yaw: 0.72, pitch: 0.56, zoom: 1, x: X / 2, y: 44, z: Z / 2 };
  /** Screen pixels per scene pixel. */
  px = 0;
  wide = 0;
  tall = 0;
  R: V3 = [1, 0, 0];
  U: V3 = [0, 1, 0];
  D: V3 = [0, 0, -1];
  O: V3 = [0, 0, 0];
  scale = 1;
  aim: readonly [number, number, number, number] = [0, 0, 0, 0];
  private view: View | undefined;
  private beasts = new Int32Array();
  private bolt: Float32Array | undefined;
  private flash = 0;
  private seen = 0;
  private readonly scene: Program;
  private readonly drops: Program;
  private readonly spark: Program;
  private readonly animals: Program;
  private readonly textures: WebGLTexture[];
  private readonly vaos: WebGLVertexArrayObject[];
  private readonly buffers: WebGLBuffer[];
  private readonly frame: WebGLFramebuffer;
  private readonly color: WebGLRenderbuffer;
  private readonly depth: WebGLRenderbuffer;
  private readonly boxData = new Float32Array(mostBoxes * boxFloats);

  constructor(private readonly canvas: HTMLCanvasElement, private readonly calm: boolean) {
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
    if (!gl) throw Error("The island needs WebGL 2. Try a current browser with hardware acceleration on.");
    this.gl = gl;
    this.scene = this.build(screen, land);
    this.drops = this.build(dropVertex, dropColor);
    this.spark = this.build(boltVertex, boltColor);
    this.animals = this.build(animalVertex, animalColor);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    const volume = (unit: number, format: number, w: number, h: number, d: number, filter: number) => {
      const t = gl.createTexture(), kind = d ? gl.TEXTURE_3D : gl.TEXTURE_2D;
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(kind, t);
      if (d) gl.texStorage3D(kind, 1, format, w, h, d);
      else gl.texStorage2D(kind, 1, format, w, h);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(kind, k, filter);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(kind, k, gl.CLAMP_TO_EDGE);
      return t;
    };
    this.textures = [volume(0, gl.RG8UI, X, Y, Z, gl.NEAREST), volume(1, gl.RGBA8, TX, TY, TZ, gl.LINEAR), volume(2, gl.RG16I, X, Z, 0, gl.NEAREST)];
    if (gl.getError()) throw Error("The graphics driver could not hold the island.");
    this.vaos = [0, 1, 2, 3].map(() => gl.createVertexArray());
    this.buffers = [0, 1, 2].map(() => gl.createBuffer());
    gl.bindVertexArray(this.vaos[1]!);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers[0]!);
    for (const [i, n, at] of [[0, 3, 0], [1, 3, 12], [2, 2, 24]] as const) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribIPointer(i, n, gl.INT, partBytes, at);
      gl.vertexAttribDivisor(i, 1);
    }
    gl.bindVertexArray(this.vaos[2]!);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers[1]!);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(this.vaos[3]!);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers[2]!);
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, boxFloats * 4, i * 16);
      gl.vertexAttribDivisor(i, 1);
    }
    this.frame = gl.createFramebuffer();
    this.color = gl.createRenderbuffer();
    this.depth = gl.createRenderbuffer();
  }

  private build(vertex: string, fragment: string): Program {
    const gl = this.gl, p = gl.createProgram();
    for (const [kind, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const s = gl.createShader(kind)!;
      gl.shaderSource(s, text);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(`Shader: ${gl.getShaderInfoLog(s)}`);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(`Shader: ${gl.getProgramInfoLog(p)}`);
    const at = new Map<string, WebGLUniformLocation | null>();
    return { p, u: (name) => (at.has(name) || at.set(name, gl.getUniformLocation(p, name)), at.get(name)!) };
  }

  /** Upload a new state. The buffers can be reused as soon as this returns. */
  take(view: View) {
    const gl = this.gl;
    this.view = view;
    this.beasts = new Int32Array(view.beasts);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_3D, this.textures[0]!);
    if (view.all) gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, X, Y, Z, gl.RG_INTEGER, gl.UNSIGNED_BYTE, new Uint8Array(view.all));
    const data = new Uint8Array(view.packed), index = new DataView(view.packed);
    for (let i = 0; i < view.changed; i++) {
      const at = i * tileBytes, t = index.getUint32(at, true);
      gl.texSubImage3D(gl.TEXTURE_3D, 0, (t % TX) * 8, (Math.floor(t / TX) % TY) * 8, Math.floor(t / (TX * TY)) * 8, 8, 8, 8, gl.RG_INTEGER, gl.UNSIGNED_BYTE, data, at + 4);
    }
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_3D, this.textures[1]!);
    gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, TX, TY, TZ, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(view.skin));
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.textures[2]!);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, X, Z, gl.RG_INTEGER, gl.SHORT, new Int16Array(view.sheet));
    const e = view.event;
    if (e[0] !== this.seen) {
      this.seen = e[0]!;
      if (e[1] === 1) this.strike(e[2]!, e[3]!, e[4]!);
    }
  }

  private strike(x: number, y: number, z: number) {
    const any = (k: number) => (Math.random() - 0.5) * k, v: number[] = [], end = [x + 0.5, y, z + 0.5], n = 14;
    let p = [x + any(30), Y - 4, z + any(30)];
    for (let i = 1; i <= n; i++) {
      const q = p.map((a, j) => a + (end[j]! - a) / (n - i + 1) + (i < n && j !== 1 ? any(12) : 0));
      v.push(...p, ...q);
      if (i % 4 === 0) v.push(...q, q[0]! + any(30), q[1]! - 12, q[2]! + any(30));
      p = q;
    }
    this.bolt = new Float32Array(v);
    this.flash = 1;
  }

  resize() {
    const gl = this.gl, r = devicePixelRatio || 1, cw = Math.round(innerWidth * r), ch = Math.round(innerHeight * r);
    if (!this.px) this.px = Math.max(1, Math.round(Math.sqrt((cw * ch) / 800_000)));
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw;
      this.canvas.height = ch;
    }
    const a = Math.ceil(cw / this.px), b = Math.ceil(ch / this.px);
    if (a === this.wide && b === this.tall) return;
    this.wide = a;
    this.tall = b;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.frame);
    for (const [buffer, format, slot] of [[this.color, gl.RGBA8, gl.COLOR_ATTACHMENT0], [this.depth, gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]] as const) {
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
      gl.renderbufferStorage(gl.RENDERBUFFER, format, a, b);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, slot, gl.RENDERBUFFER, buffer);
    }
  }

  private place() {
    const { yaw, pitch, zoom, x, y, z } = this.cam, c = Math.cos(pitch), quake = this.view?.stat[Stat.quake] ?? 0;
    const D: V3 = [-Math.sin(yaw) * c, -Math.sin(pitch), -Math.cos(yaw) * c], R: V3 = [Math.cos(yaw), 0, -Math.sin(yaw)];
    const U: V3 = [R[1] * D[2] - R[2] * D[1], R[2] * D[0] - R[0] * D[2], R[0] * D[1] - R[1] * D[0]];
    const jolt = this.calm ? 0 : (quake / 150) * 3, shake = () => (Math.random() - 0.5) * jolt;
    this.scale = Math.max(555 / this.wide, 385 / this.tall) / zoom;
    this.O = [x + shake() - D[0] * far, y + shake() - D[1] * far, z + shake() - D[2] * far];
    this.R = R;
    this.U = U;
    this.D = D;
  }

  /** The ray under a point on the page. */
  ray(clientX: number, clientY: number): Ray {
    const { canvas, px, scale, R, U, O, D } = this, kx = canvas.width / innerWidth / px, ky = canvas.height / innerHeight / px;
    const a = (clientX * kx - this.wide / 2) * scale, b = (canvas.height / px - clientY * ky - this.tall / 2) * scale;
    return [O[0] + R[0] * a + U[0] * b, O[1] + R[1] * a + U[1] * b, O[2] + R[2] * a + U[2] * b, ...D];
  }

  draw(time: number, ahead: number) {
    const v = this.view, gl = this.gl;
    this.resize();
    this.place();
    if (!v || gl.isContextLost()) return;
    const { stat } = v, day = Math.min(1, (stat[Stat.sun]! / 256) * 1.15), hour = stat[Stat.time]!;
    const angle = hour < 2160 ? (hour / 2160) * Math.PI : Math.PI * 0.36, up = Math.max(0.3, Math.sin(angle));
    const l = Math.hypot(Math.cos(angle) * 0.8, up, 0.42), sun = [(Math.cos(angle) * 0.8) / l + 1e-4, up / l, 0.42 / l];
    const common = (p: Program) => {
      gl.useProgram(p.p);
      gl.uniform3fv(p.u("O"), this.O);
      gl.uniform3fv(p.u("R"), this.R);
      gl.uniform3fv(p.u("U"), this.U);
      gl.uniform3fv(p.u("D"), this.D);
      gl.uniform2f(p.u("size"), this.wide, this.tall);
      gl.uniform1f(p.u("scale"), this.scale);
    };
    const lit = (p: Program) => {
      common(p);
      gl.uniform1i(p.u("V"), 0);
      gl.uniform1i(p.u("A"), 1);
      gl.uniform1i(p.u("L"), 2);
      gl.uniform3fv(p.u("S"), sun);
      gl.uniform1f(p.u("day"), day);
    };
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.frame);
    gl.viewport(0, 0, this.wide, this.tall);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.ALWAYS);
    lit(this.scene);
    gl.uniform1f(this.scene.u("time"), (time / 1000) % 4096);
    gl.uniform1f(this.scene.u("veil"), Math.min(1, 1 / this.cam.zoom ** 1.6));
    gl.uniform1f(this.scene.u("flash"), this.flash * (this.calm ? 0.15 : 0.8));
    gl.uniform3f(this.scene.u("wind"), stat[Stat.windX]! / 22, 0, stat[Stat.windZ]! / 22);
    gl.uniform4fv(this.scene.u("aim"), this.aim);
    gl.bindVertexArray(this.vaos[0]!);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthFunc(gl.LEQUAL);
    const n = boxes(this.beasts, ahead, this.boxData);
    if (n) {
      lit(this.animals);
      gl.bindVertexArray(this.vaos[3]!);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers[2]!);
      gl.bufferData(gl.ARRAY_BUFFER, this.boxData.subarray(0, n * boxFloats), gl.STREAM_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, n);
    }
    const parts = stat[Stat.parts]!;
    if (parts) {
      common(this.drops);
      gl.bindVertexArray(this.vaos[1]!);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers[0]!);
      gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(v.parts), gl.STREAM_DRAW);
      gl.uniform1f(this.drops.u("bright"), 0.45 + 0.55 * day);
      gl.uniform1i(this.drops.u("rain"), 1);
      gl.drawArraysInstanced(gl.LINES, 0, 2, parts);
      gl.uniform1f(this.drops.u("bright"), 0.75 + 0.35 * day);
      gl.uniform1i(this.drops.u("rain"), 0);
      gl.drawArraysInstanced(gl.POINTS, 0, 1, parts);
    }
    if (this.bolt && this.flash > 0.12) {
      common(this.spark);
      gl.bindVertexArray(this.vaos[2]!);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers[1]!);
      gl.bufferData(gl.ARRAY_BUFFER, this.bolt, gl.STREAM_DRAW);
      gl.drawArrays(gl.LINES, 0, this.bolt.length / 3);
    }
    this.flash *= 0.88;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.frame);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    gl.blitFramebuffer(0, 0, this.wide, this.tall, 0, 0, this.wide * this.px, this.tall * this.px, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  }
}
