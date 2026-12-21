// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { boxes, boxFloats, mostBoxes } from "./animals";
import { builders, builderBoxes } from "./builders";
import { CompanySigns } from "./company-signs";
import type { Ground } from "./ground";
import { dawn } from "./journal";
import { bayOffset, blockBytes, blockSide, day as dayTicks, daylight, layout, partBytes, sea, Stat, tileBytes, Y, type Ray, type V3, type View } from "./model";
import type { Fleet } from "./rides";
import { SkyLife, skyBoxes } from "./sky-life";
import * as glsl from "./shaders";

/** The camera circles a point. Distance is in voxels. */
export interface Camera { yaw: number; pitch: number; far: number; x: number; y: number; z: number }
interface Program { p: WebGLProgram; u(name: string): WebGLUniformLocation | null }
interface Target { f: WebGLFramebuffer; t: WebGLTexture[]; w: number; h: number; d?: WebGLRenderbuffer }
const Unit = { G: 0, M: 1, E: 2, RA: 3, LG: 4, NT: 5, SK: 6, R: 7, P: 8, V: 9, A: 10, C3: 11, F: 12, D: 12, H: 13, CS: 13, MS: 14, BL: 15 } as const;
const drops = 7000;

export class Renderer {
  fleet: Fleet | undefined;
  readonly gl: WebGL2RenderingContext;
  readonly cam: Camera;
  /** Scene pixels for each screen pixel along one edge. */
  detail = 1;
  aim: readonly [number, number, number, number] = [0, 0, 0, 0];
  O: V3 = [0, 0, 0];
  R: V3 = [1, 0, 0];
  U: V3 = [0, 1, 0];
  D: V3 = [0, 0, -1];
  tan: [number, number] = [1, 1];
  /** Milliseconds the graphics card spent on a recent frame, when the browser tells. */
  cost = 0;
  private S: V3 = [0.5, 0.6, 0.3];
  private view: View | undefined;
  private beasts = new Int32Array();
  private bolt: Float32Array | undefined;
  private flash = 0;
  private seen = -1;
  private frame = 0;
  private wet = 0;
  private still = 0;
  private last: { O: V3; R: V3; U: V3; D: V3; tan: [number, number] } | undefined;
  private readonly all: Record<"land" | "mist" | "shadows" | "air" | "settle" | "shrink" | "grow" | "finish" | "bits" | "rain" | "bolt" | "animals", Program>;
  private readonly tex: Partial<Record<keyof typeof Unit, WebGLTexture>> = {};
  private readonly vaos: WebGLVertexArrayObject[];
  private readonly buffers: WebGLBuffer[];
  private readonly breeze: [number, number] = [0, 0];
  private readonly blown: [number, number] = [0, 0];
  private then = 0;
  private boxData = new Float32Array((mostBoxes + builderBoxes + 2000) * boxFloats);
  private life?: SkyLife;
  private signProgram?: Program;
  private signs?: CompanySigns;
  private readonly skyView: Target;
  private readonly shadow: Target;
  private murk = false;
  private scene!: Target;
  private haze!: [Target, Target];
  private veiled = false;
  private past!: [Target, Target];
  private glare: Target[] = [];
  private timer: { e: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number }; q: WebGLQuery | null } | null = null;
  private deep: number;

  constructor(private readonly canvas: HTMLCanvasElement, readonly side: number, private readonly calm: boolean) {
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: false, powerPreference: "high-performance" });
    if (!gl) throw Error("The island needs WebGL 2. Try a current browser with hardware acceleration on.");
    this.gl = gl;
    if (!gl.getExtension("EXT_color_buffer_float")) throw Error("The island needs a graphics card that can draw in high dynamic range.");
    gl.getExtension("OES_texture_float_linear");
    const e = gl.getExtension("EXT_disjoint_timer_query_webgl2") as { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null;
    if (e) this.timer = { e, q: null };
    this.cam = { yaw: 0.5, pitch: 0.3, far: side * 0.35, x: side / 2, y: sea + 10, z: side / 2 };
    const s = glsl.screen;
    // Start every compile before asking about any, so the driver can do them together.
    const made = Object.entries({
      land: [s, glsl.land], mist: [s, glsl.mist], shadows: [s, glsl.shadows], air: [s, glsl.air], settle: [s, glsl.settle], shrink: [s, glsl.shrink], grow: [s, glsl.grow], finish: [s, glsl.finish],
      bits: [glsl.bitVertex, glsl.bitColor], rain: [glsl.rainVertex, glsl.rainColor], bolt: [glsl.boltVertex, glsl.boltColor], animals: [glsl.animalVertex, glsl.animalColor],
      noise2: [s, glsl.noise2], noise3: [s, glsl.noise3],
    } as const).map(([name, [v, f]]) => [name, this.compile(v, f)] as const);
    const ready = Object.fromEntries(made.map(([name, make]) => [name, make()])) as Record<string, Program>;
    this.all = ready as typeof this.all;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    const n = side, b = side / blockSide, t = side / 8;
    this.deep = Math.min(gl.getParameter(gl.MAX_3D_TEXTURE_SIZE) as number, (side > 1024 ? 30 : 14) * 8);
    const N = gl.NEAREST, L = gl.LINEAR;
    this.make("G", gl.TEXTURE_2D, gl.RGBA16I, [n, n], N, N);
    this.make("M", gl.TEXTURE_2D, gl.RGBA8, [n, n], L, L);
    this.make("E", gl.TEXTURE_2D, gl.RGBA8, [n, n], L, L);
    this.make("RA", gl.TEXTURE_2D, gl.RG8, [n / 4, n / 4], gl.LINEAR_MIPMAP_LINEAR, L, Math.log2(n / 4) + 1);
    this.make("LG", gl.TEXTURE_2D, gl.R8, [t, t], L, L);
    this.make("R", gl.TEXTURE_2D, gl.R8UI, [n / 4, n / 4], gl.NEAREST_MIPMAP_NEAREST, N, 6);
    this.make("P", gl.TEXTURE_3D, gl.R32UI, [t, Y / 8, t], N, N);
    this.make("V", gl.TEXTURE_3D, gl.R8UI, [512, 512, this.deep], N, N);
    // The wind carries clouds around from one edge of the world to the other, so the picture
    // of the air repeats sideways. It does not repeat upward.
    this.make("A", gl.TEXTURE_3D, gl.RGBA8, [b, 16, b], L, L, 1, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.make("NT", gl.TEXTURE_2D, gl.RGBA8, [256, 256], gl.LINEAR_MIPMAP_LINEAR, L, 9, gl.REPEAT);
    this.make("C3", gl.TEXTURE_3D, gl.RGBA8, [64, 64, 64], gl.LINEAR_MIPMAP_LINEAR, L, 7, gl.REPEAT);
    this.make("SK", gl.TEXTURE_2D, gl.RGBA16F, [256, 128], gl.LINEAR_MIPMAP_LINEAR, L, 8);
    if (gl.getError()) throw Error("The graphics driver could not hold the island.");
    this.vaos = [0, 1, 2, 3].map(() => gl.createVertexArray());
    this.buffers = [0, 1, 2].map(() => gl.createBuffer());
    gl.bindVertexArray(this.vaos[1]!);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers[0]!);
    for (const [i, c, at] of [[0, 3, 0], [1, 3, 12], [2, 2, 24]] as const) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribIPointer(i, c, gl.INT, partBytes, at);
      gl.vertexAttribDivisor(i, 1);
    }
    gl.bindVertexArray(this.vaos[2]!);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers[1]!);
    for (const [i, c, at] of [[0, 3, 0], [1, 3, 12], [2, 1, 24]] as const) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, c, gl.FLOAT, false, 28, at);
      gl.vertexAttribDivisor(i, 1);
    }
    gl.bindVertexArray(this.vaos[3]!);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers[2]!);
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, boxFloats * 4, i * 16);
      gl.vertexAttribDivisor(i, 1);
    }
    this.skyView = { f: gl.createFramebuffer(), t: [this.tex.SK!], w: 256, h: 128 };
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.skyView.f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex.SK!, 0);
    this.shadow = this.target(256, 256, [gl.R8]);
    this.patterns(ready.noise2!, ready.noise3!);
  }

  private compile(vertex: string, fragment: string): () => Program {
    const gl = this.gl, p = gl.createProgram();
    const parts = ([[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const).map(([kind, text]) => {
      const s = gl.createShader(kind)!;
      gl.shaderSource(s, text);
      gl.compileShader(s);
      gl.attachShader(p, s);
      return s;
    });
    gl.linkProgram(p);
    return () => {
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(`Shader: ${parts.map((s) => gl.getShaderInfoLog(s) ?? "").join("")}${gl.getProgramInfoLog(p)}`);
      const at = new Map<string, WebGLUniformLocation | null>();
      const u = (name: string) => (at.has(name) || at.set(name, gl.getUniformLocation(p, name)), at.get(name)!);
      gl.useProgram(p);
      for (const [name, unit] of Object.entries(Unit)) if (u(name)) gl.uniform1i(u(name), unit);
      return { p, u };
    };
  }

  private make(name: keyof typeof Unit, kind: number, format: number, dims: number[], min: number, mag: number, levels = 1, wrap: number = this.gl.CLAMP_TO_EDGE) {
    const gl = this.gl, t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + Unit[name]);
    gl.bindTexture(kind, t);
    if (dims.length === 3) gl.texStorage3D(kind, levels, format, dims[0]!, dims[1]!, dims[2]!);
    else gl.texStorage2D(kind, levels, format, dims[0]!, dims[1]!);
    gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, min);
    gl.texParameteri(kind, gl.TEXTURE_MAG_FILTER, mag);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(kind, k, wrap);
    this.tex[name] = t;
  }

  private patterns(flat: Program, solid: Program) {
    const gl = this.gl, f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.bindVertexArray(this.vaos[0]!);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(flat.p);
    gl.viewport(0, 0, 256, 256);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex.NT!, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0 + Unit.NT);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.useProgram(solid.p);
    gl.viewport(0, 0, 64, 64);
    for (let z = 0; z < 64; z++) {
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.tex.C3!, 0, z);
      gl.uniform1f(solid.u("z"), (z + 0.5) / 64);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.activeTexture(gl.TEXTURE0 + Unit.C3);
    gl.generateMipmap(gl.TEXTURE_3D);
    gl.deleteFramebuffer(f);
  }

  private target(w: number, h: number, formats: number[], depth = false): Target {
    const gl = this.gl, f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.activeTexture(gl.TEXTURE0 + Unit.F);
    const t = formats.map((format, i) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h);
      const filter = format === gl.R32F ? gl.NEAREST : gl.LINEAR;
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, filter);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
      return t;
    });
    gl.drawBuffers(formats.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    const out: Target = { f, t, w, h };
    if (depth) {
      out.d = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, out.d);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT32F, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, out.d);
    }
    return out;
  }
  private drop(...list: (Target | undefined)[]) {
    for (const x of list) {
      if (!x) continue;
      for (const t of x.t) this.gl.deleteTexture(t);
      if (x.d) this.gl.deleteRenderbuffer(x.d);
      this.gl.deleteFramebuffer(x.f);
    }
  }

  /** Upload a new state. The buffer can be handed back as soon as this returns. */
  take(view: View) {
    const gl = this.gl, at = layout({ ...view, side: this.side }), bytes = new Uint8Array(view.buffer), words = new Uint32Array(view.buffer, 0, at.sky >> 2);
    this.view = view;
    const bind = (name: keyof typeof Unit, kind: number) => {
      gl.activeTexture(gl.TEXTURE0 + Unit[name]);
      gl.bindTexture(kind, this.tex[name]!);
    };
    const s = blockSide, b = this.side / s, t = this.side / 8;
    for (const [name, bit, from, size] of [["G", 1, 8, 8], ["M", 2, 8 + s * s * 8, 4], ["E", 4, 8 + s * s * 12, 4]] as const) {
      bind(name, gl.TEXTURE_2D);
      for (let i = 0; i < view.blocks; i++) {
        const o = i * blockBytes, k = words[o >> 2]!;
        if (!(words[(o >> 2) + 1]! & bit)) continue;
        const x = (k % b) * s, y = Math.floor(k / b) * s;
        if (size === 8) gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, s, s, gl.RGBA_INTEGER, gl.SHORT, new Int16Array(view.buffer, o + from, s * s * 4));
        else gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, s, s, gl.RGBA, gl.UNSIGNED_BYTE, bytes, o + from);
      }
    }
    // Voxels first, then the map that points at them.
    const needed = Math.ceil(view.stat[Stat.bricks]! / 4096) * 8;
    if (needed > this.deep) {
      // Never alias a new brick to empty space. Rebuild the cache from the
      // worker before showing another frame at the greater depth.
      const limit = gl.getParameter(gl.MAX_3D_TEXTURE_SIZE) as number;
      if (needed > limit) throw Error("The island exceeds this graphics card’s capacity. Save and open a smaller island.");
      this.deep = Math.min(limit, Math.max(needed, this.deep * 2));
      // A freed brick number can already belong to a different tile.
      // Refresh only sends live tiles, so invalidate every old reference.
      gl.deleteTexture(this.tex.P!);
      gl.deleteTexture(this.tex.V!);
      this.make("P", gl.TEXTURE_3D, gl.R32UI, [t, Y / 8, t], gl.NEAREST, gl.NEAREST);
      this.make("V", gl.TEXTURE_3D, gl.R8UI, [512, 512, this.deep], gl.NEAREST, gl.NEAREST);
      if (gl.getError()) throw Error("The graphics card ran out of space. Try a smaller island with ?size=1024.");
      return false;
    }
    bind("V", gl.TEXTURE_3D);
    for (let i = 0; i < view.tiles; i++) {
      const o = at.tiles + i * tileBytes, k = words[(o >> 2) + 1]!;
      if (k) gl.texSubImage3D(gl.TEXTURE_3D, 0, (k & 63) * 8, ((k >> 6) & 63) * 8, (k >> 12) * 8, 8, 8, 8, gl.RED_INTEGER, gl.UNSIGNED_BYTE, bytes, o + 8);
    }
    bind("P", gl.TEXTURE_3D);
    for (let i = 0; i < view.tiles; i++) {
      const o = (at.tiles + i * tileBytes) >> 2, k = words[o]!;
      gl.texSubImage3D(gl.TEXTURE_3D, 0, k % t, Math.floor(k / (t * t)), Math.floor(k / t) % t, 1, 1, 1, gl.RED_INTEGER, gl.UNSIGNED_INT, words, o + 1);
    }
    bind("A", gl.TEXTURE_3D);
    // Cells arrive as layers of height. The texture keeps height in the middle.
    const layer = b * b * 4;
    for (let y = 0; y < 16; y++) for (let z = 0; z < b; z++) this.air.set(bytes.subarray(at.sky + y * layer + z * b * 4, at.sky + y * layer + (z + 1) * b * 4), (y + z * 16) * b * 4);
    gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, b, 16, b, gl.RGBA, gl.UNSIGNED_BYTE, this.air);
    bind("LG", gl.TEXTURE_2D);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, t, t, gl.RED, gl.UNSIGNED_BYTE, bytes, at.glow);
    bind("R", gl.TEXTURE_2D);
    for (let l = 0, n = this.side / 4, o = at.roof; l < 6; l++, o += n * n, n /= 2) gl.texSubImage2D(gl.TEXTURE_2D, l, 0, 0, n, n, gl.RED_INTEGER, gl.UNSIGNED_BYTE, bytes, o);
    bind("RA", gl.TEXTURE_2D);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.side / 4, this.side / 4, gl.RG, gl.UNSIGNED_BYTE, bytes, at.tops);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers[0]!);
    // A length of zero would mean the rest of the view.
    if (view.parts) gl.bufferData(gl.ARRAY_BUFFER, bytes, gl.STREAM_DRAW, at.parts, view.parts * partBytes);
    this.beasts = new Int32Array(view.buffer.slice(at.beasts, at.roof));
    // Skip the pass near the ground when there is no smoke or rain to see.
    this.murk = view.stat[Stat.rain]! > 0;
    for (let i = at.sky + 1; !this.murk && i < at.glow; i += 4) this.murk = bytes[i]! > 12;
    const e = view.event;
    if (this.seen < 0) this.seen = e[0]!;
    if (e[0] !== this.seen) {
      this.seen = e[0]!;
      if (e[1] === 1) this.strike(e[2]!, e[3]!, e[4]!);
    }
    return true;
  }
  private get air(): Uint8Array { return (this.cells ??= new Uint8Array((this.side / blockSide) ** 2 * 16 * 4)); }
  private cells: Uint8Array | undefined;

  private strike(x: number, y: number, z: number) {
    const any = (k: number) => (Math.random() - 0.5) * k, v: number[] = [];
    const fork = (a: number[], b: number[], w: number, n: number) => {
      let p = a;
      for (let i = 1; i <= n; i++) {
        const left = n - i + 1, rough = (w * 34) / Math.sqrt(n);
        const q = p.map((c, j) => c + (b[j]! - c) / left + (i < n ? any(rough * (j === 1 ? 0.3 : 1)) : 0));
        v.push(...p, ...q, w * 0.5);
        if (w > 0.6 && Math.random() < 0.16) fork(q, [q[0]! + any(90), q[1]! - 20 - Math.random() * 50, q[2]! + any(90)], w * 0.45, 9);
        p = q;
      }
    };
    fork([x + any(70), 190, z + any(70)], [x + 0.5, y, z + 0.5], 1, 34);
    this.bolt = new Float32Array(v);
    this.flash = 1;
  }

  resize() {
    const gl = this.gl, r = Math.min(devicePixelRatio || 1, 2.5, Math.sqrt(4e6 / (innerWidth * innerHeight))), cw = Math.max(1, Math.round(innerWidth * r)), ch = Math.max(1, Math.round(innerHeight * r));
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw;
      this.canvas.height = ch;
    }
    const w = Math.max(16, Math.round(cw * this.detail)), h = Math.max(16, Math.round(ch * this.detail));
    if (this.scene?.w !== w || this.scene.h !== h) {
      this.drop(this.scene, ...(this.haze ?? []));
      this.veiled = false;
      this.scene = this.target(w, h, [gl.RGBA16F, gl.R32F], true);
      const veil = () => this.target(Math.ceil(w / 3), Math.ceil(h / 3), [gl.RGBA16F]);
      this.haze = [veil(), veil()];
    }
    if (this.past?.[0].w !== cw || this.past[0].h !== ch) {
      this.drop(...(this.past ?? []), ...this.glare);
      this.past = [this.target(cw, ch, [gl.RGBA16F]), this.target(cw, ch, [gl.RGBA16F])];
      this.glare = [2, 4, 8, 16, 32, 64].map((k) => this.target(Math.max(1, cw / k | 0), Math.max(1, ch / k | 0), [gl.R11F_G11F_B10F]));
      this.last = undefined;
    }
  }

  cut() {
    this.last = undefined;
    this.veiled = false;
  }

  private place() {
    const { yaw, pitch, far, x, y, z } = this.cam, c = Math.cos(pitch), quake = this.view?.stat[Stat.quake] ?? 0;
    const D: V3 = [-Math.sin(yaw) * c, -Math.sin(pitch), -Math.cos(yaw) * c], R: V3 = [Math.cos(yaw), 0, -Math.sin(yaw)];
    const U: V3 = [R[1] * D[2] - R[2] * D[1], R[2] * D[0] - R[0] * D[2], R[0] * D[1] - R[1] * D[0]];
    const jolt = this.calm ? 0 : (quake / 240) * 0.004 * far, shake = () => (Math.random() - 0.5) * jolt;
    const aspect = this.canvas.width / this.canvas.height, tall = Math.tan((aspect < 1 ? 30 : 23) * (Math.PI / 180));
    this.tan = [tall * aspect, tall];
    this.O = [x + shake() - D[0] * far, y + shake() - D[1] * far, z + shake() - D[2] * far];
    this.R = R;
    this.U = U;
    this.D = D;
  }

  /** The ray under a point on the page. */
  ray(clientX: number, clientY: number): Ray {
    const { R, U, O, D, tan } = this, a = ((clientX / innerWidth) * 2 - 1) * tan[0], b = (1 - (clientY / innerHeight) * 2) * tan[1];
    const d = [0, 1, 2].map((i) => D[i]! + R[i]! * a + U[i]! * b), l = Math.hypot(...d);
    return [...O, d[0]! / l, d[1]! / l, d[2]! / l];
  }

  private light(hour: number, storm: number) {
    // The sun rises in the east, leans south at noon and sets in the west.
    const a = hour < daylight ? (hour / daylight) * Math.PI : Math.PI + ((hour - daylight) / (7200 - daylight)) * Math.PI;
    const v = [Math.cos(a) * 0.9, Math.sin(a) * 0.82 + 0.02, 0.5], l = Math.hypot(...v);
    this.S = [v[0]! / l, v[1]! / l, v[2]! / l];
    const h = Math.max(0, this.S[1]), m = 1 / (h + 0.15 * (93.885 - Math.acos(h) * 57.2958) ** -1.253);
    const on = Math.min(1, Math.max(0, (this.S[1] + 0.01) / 0.05)) * (1 - storm * 0.55);
    return [0.055, 0.125, 0.29].map((k) => Math.exp(-k * m) * 9.5 * on) as unknown as V3;
  }

  draw(time: number, ahead: number, field: Ground) {
    const v = this.view, gl = this.gl;
    this.resize();
    this.place();
    if (!v || gl.isContextLost()) return;
    const { stat } = v, hour = (stat[Stat.time]! + ahead * (v.tempo ?? 1)) % dayTicks;
    const storm = Math.min(1, stat[Stat.storm]! / 200);
    const marine = v.civic?.fog ? 1 : 0, overcast = Math.max(storm, marine * .74);
    const sunc = this.light(hour, overcast);
    const high = this.S[1], day = Math.max(0, Math.min(1, high * 5)), scene = this.scene, n = this.frame++;
    this.wet += ((storm > 0 ? 1 : Math.min(0.5, stat[Stat.rain]! / 4000)) - this.wet) * 0.004;
    // Where inside each pixel this frame looks from.
    const halton = (i: number, b: number) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; };
    const turn = 1 + (n % (this.detail < 0.8 ? 16 : 8)), jit: [number, number] = [halton(turn, 2) - 0.5, halton(turn, 3) - 0.5];
    const seconds = (time / 1000) % 3600, wind = this.breeze, step = Math.min(0.1, Math.max(0, (time - this.then) / 1000));
    this.then = time;
    // Add up how far the wind has blown. Multiplying it by the time would move every
    // cloud and raindrop at once whenever the wind turns.
    for (const i of [0, 1] as const) {
      wind[i] += (stat[i ? Stat.windZ : Stat.windX]! - wind[i]) * (1 - Math.exp(-step * 1.5));
      this.blown[i] += wind[i] * step;
    }
    const eyes = (p: Program) => {
      gl.useProgram(p.p);
      gl.uniform3fv(p.u("O"), this.O);
      gl.uniform3fv(p.u("CR"), this.R);
      gl.uniform3fv(p.u("CU"), this.U);
      gl.uniform3fv(p.u("CD"), this.D);
      gl.uniform3fv(p.u("S"), this.S);
      gl.uniform3fv(p.u("sunc"), sunc);
      const moon = 1 - day;
      gl.uniform3f(p.u("moonc"), 0.5 * moon, 0.66 * moon, 1.1 * moon);
      gl.uniform2f(p.u("size"), scene.w, scene.h);
      gl.uniform2fv(p.u("tan2"), this.tan);
      gl.uniform2fv(p.u("jit"), jit);
      gl.uniform2f(p.u("wind"), wind[0], wind[1]);
      gl.uniform2f(p.u("blown"), this.blown[0], this.blown[1]);
      gl.uniform4fv(p.u("aim"), this.aim);
      for (const [name, x] of [["time", seconds], ["day", day], ["flash", this.flash * (this.calm ? 0.1 : 1.6)], ["frame", n % 1024], ["N", this.side], ["wetness", this.wet], ["calm", 1], ["ahead", ahead]] as const) if (p.u(name)) gl.uniform1f(p.u(name), x);
    };
    const all = this.all, tri = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
    const onto = (t: Target | null) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t?.f ?? null); gl.viewport(0, 0, t?.w ?? this.canvas.width, t?.h ?? this.canvas.height); };
    const read = (unit: keyof typeof Unit, t: WebGLTexture) => { gl.activeTexture(gl.TEXTURE0 + Unit[unit]); gl.bindTexture(gl.TEXTURE_2D, t); };
    const before = (p: Program) => {
      const was = this.last ?? this;
      // Preserve subpixel motion near a surface even at the far end of
      // the island. Subtract the two origins before converting to floats.
      gl.uniform3f(p.u("eyeDelta"), this.O[0] - was.O[0], this.O[1] - was.O[1], this.O[2] - was.O[2]);
      gl.uniform3fv(p.u("PR"), was.R);
      gl.uniform3fv(p.u("PU"), was.U);
      gl.uniform3fv(p.u("PD"), was.D);
      gl.uniform2fv(p.u("ptan"), was.tan);
    };
    let timing = false;
    if (this.timer) {
      const { e, q } = this.timer;
      if (q && gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) {
        if (!gl.getParameter(e.GPU_DISJOINT_EXT)) this.cost = (gl.getQueryParameter(q, gl.QUERY_RESULT) as number) / 1e6;
        gl.deleteQuery(q);
        this.timer.q = null;
      }
      if (!this.timer.q) {
        this.timer.q = gl.createQuery();
        gl.beginQuery(e.TIME_ELAPSED_EXT, this.timer.q!);
        timing = true;
      }
    }
    gl.bindVertexArray(this.vaos[0]!);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    // The sky moves slowly, so it is drawn every fourth frame.
    if (n % 4 === 0 || v.tempo === 16) {
      gl.useProgram(all.air.p);
      gl.uniform3fv(all.air.u("S"), this.S);
      gl.uniform1f(all.air.u("storm"), overcast);
      onto(this.skyView);
      tri();
      gl.activeTexture(gl.TEXTURE0 + Unit.SK);
      gl.generateMipmap(gl.TEXTURE_2D);
    }
    onto(this.shadow);
    eyes(all.shadows);
    tri();
    read("CS", this.shadow.t[0]!);
    // Sight.
    onto(scene);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.depthFunc(gl.ALWAYS);
    eyes(all.land);
    gl.uniform2f(all.land.u("bayHub"), v.urban?.[bayOffset + 1] ?? 0, v.urban?.[bayOffset + 3] ?? 0);
    if (this.fleet) gl.uniform4fv(all.land.u("rides[0]"), this.fleet.shadows());
    tri();
    gl.depthFunc(gl.LEQUAL);
    if (v.civic && !this.life) {
      this.life = new SkyLife();
      this.boxData = new Float32Array(this.boxData.length + skyBoxes * boxFloats);
    }
    const rides = this.fleet?.boxes(this.boxData, this.O) ?? 0;
    // Stop at the end of the current lift. At the fastest civic tempo a
    // physical step can cross a whole phase before its new panels arrive.
    const buildTick = v.elapsed === undefined ? stat[Stat.tick]! + ahead :
      dawn + v.elapsed + Math.min(ahead * (v.tempo ?? 1), 14.999 - v.elapsed % 15);
    const rigs = v.urban ? builders(v.urban, buildTick, this.boxData.subarray(rides * boxFloats), this.O, field) : 0;
    const city = this.life?.draw(v, ahead, this.boxData.subarray((rides + rigs) * boxFloats), this.O, field, this.fleet?.position("glider")) ?? 0;
    const start = rides + rigs + city;
    const count = start + boxes(this.beasts, ahead, this.boxData.subarray(start * boxFloats), this.O);
    if (count) {
      eyes(all.animals);
      gl.bindVertexArray(this.vaos[3]!);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers[2]!);
      gl.bufferData(gl.ARRAY_BUFFER, this.boxData.subarray(0, count * boxFloats), gl.STREAM_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, count);
    }
    if (v.civic && v.urban) {
      const p = this.signProgram ??= this.compile(glsl.signVertex, glsl.signColor)();
      eyes(p);
      this.signs ??= new CompanySigns(gl, p.u("boards"));
      this.signs.draw(field, v.urban);
    }
    gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (v.parts) {
      eyes(all.bits);
      gl.bindVertexArray(this.vaos[1]!);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, v.parts);
    }
    if (stat[Stat.rain]!) {
      eyes(all.rain);
      gl.bindVertexArray(this.vaos[0]!);
      gl.drawArrays(gl.LINES, 0, drops * 2);
    }
    if (this.bolt && this.flash > 0.05) {
      eyes(all.bolt);
      gl.bindVertexArray(this.vaos[2]!);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers[1]!);
      gl.bufferData(gl.ARRAY_BUFFER, this.bolt, gl.STREAM_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.bolt.length / 7);
    }
    this.flash *= 0.9;
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.vaos[0]!);
    // Clouds.
    const [old, veil] = n & 1 ? this.haze : [this.haze[1], this.haze[0]], was = this.last;
    onto(veil);
    eyes(all.mist);
    before(all.mist);
    read("MS", old.t[0]!);
    gl.uniform1f(all.mist.u("keep"), was && this.veiled ? 0.9 : 0);
    this.veiled = true;
    read("D", scene.t[1]!);
    gl.uniform1f(all.mist.u("murk"), Math.max(Number(this.murk), marine));
    gl.uniform1f(all.mist.u("marine"), marine);
    tri();
    // Join with the frames before.
    const [from, to] = n & 1 ? this.past : [this.past[1], this.past[0]], cw = this.canvas.width, ch = this.canvas.height;
    onto(to);
    eyes(all.settle);
    const p = all.settle;
    gl.uniform1i(p.u("F"), Unit.F);
    gl.uniform1i(p.u("D"), Unit.BL);
    read("F", scene.t[0]!);
    read("BL", scene.t[1]!);
    read("H", from.t[0]!);
    read("MS", veil.t[0]!);
    gl.uniform2f(p.u("full"), cw, ch);
    before(p);
    gl.uniform1f(p.u("keep"), was ? (this.detail < 0.8 ? 0.93 : 0.9) : 0);
    tri();
    this.last = { O: this.O, R: this.R, U: this.U, D: this.D, tan: [...this.tan] };
    // Bright things bleed a little light.
    gl.useProgram(all.shrink.p);
    let src = to;
    for (const [i, t] of this.glare.entries()) {
      onto(t);
      read("F", src.t[0]!);
      gl.uniform2f(all.shrink.u("px"), 1 / src.w, 1 / src.h);
      gl.uniform1f(all.shrink.u("first"), i ? 0 : 1);
      tri();
      src = t;
    }
    gl.useProgram(all.grow.p);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = this.glare.length - 2; i >= 0; i--) {
      const t = this.glare[i]!;
      onto(t);
      read("F", src.t[0]!);
      gl.uniform2f(all.grow.u("px"), 1 / src.w, 1 / src.h);
      gl.uniform1f(all.grow.u("mixin"), 0.9);
      tri();
      src = t;
    }
    gl.disable(gl.BLEND);
    onto(null);
    gl.useProgram(all.finish.p);
    read("F", to.t[0]!);
    read("BL", this.glare[0]!.t[0]!);
    gl.uniform2f(all.finish.u("full"), cw, ch);
    // Eyes open wider in the dark.
    gl.uniform1f(all.finish.u("gain"), 0.56 + 5.2 * Math.exp(-Math.max(0, high + 0.06) * 15) + storm * 0.35);
    gl.uniform1f(all.finish.u("sharp"), this.detail < 0.8 ? 0.22 : 0.12);
    gl.uniform1f(all.finish.u("frame"), n % 1024);
    tri();
    if (timing) gl.endQuery(this.timer!.e.TIME_ELAPSED_EXT);
    this.still++;
  }
}
