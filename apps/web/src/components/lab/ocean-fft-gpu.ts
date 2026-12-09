// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Real-time 3-Cascade WebGL2 GPU Stockham IFFT Ocean Simulation Engine.
 *
 * Implements the AAA ocean architecture used in Horvath (2015), Dupuy & Bruneton (2012),
 * and modern open-world engines (GTA VI RAGE 9 / Unreal 5):
 *   1. Deterministic Hermitian-paired H0(k) & dispersion upload per cascade
 *   2. Single-pass MRT time evolution packing all 8 real spatial fields
 *      (Dy, Dx, Dz, Jxz, dHy/dx, dHy/dz, Jxx, Jzz) into 2 RGBA16F/32F targets
 *   3. Autosorting Stockham radix-2 butterfly IFFT ping-pong passes (H then V)
 *   4. Sign-flip merge, Jacobian determinant computation, and temporal persistent foam
 *      accumulation with hardware mipmapping + anisotropic filtering (LEADR-style AA)
 */

import * as THREE from "three";
import {
  buildCascadeSpecs,
  generateCascadeInitData,
  type CascadeSpec,
  type FftResolution,
  type RippleStudioParams,
} from "@vaportown/mockups/ocean-spectrum";

const FULLSCREEN_VERT = /* glsl */ `
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

/**
 * Pass 1 (MRT x2): Evolves Hermitian-paired H0(k) in time and packs all 8 real
 * ocean fields into 4 complex signals across 2 RGBA float render targets:
 *   outPack0.rg = h(k,t) + i * Dx(k,t)
 *   outPack0.ba = Dz(k,t) + i * Jxz(k,t)
 *   outPack1.rg = Sx(k,t) + i * Sz(k,t)
 *   outPack1.ba = Jxx(k,t) + i * Jzz(k,t)
 */
const TIME_EVOLVE_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uH0Tex;
uniform sampler2D uKTex;
uniform float uTime;

layout(location = 0) out vec4 outPack0;
layout(location = 1) out vec4 outPack1;

vec2 cMul(vec2 a, vec2 b) {
  return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x);
}

// Combines two Hermitian-symmetric complex spectra f and g into f + i*g
// so one complex IFFT yields Re = f(x) and Im = g(x) without interference.
vec2 packPair(vec2 f, vec2 g) {
  return vec2(f.x - g.y, f.y + g.x);
}

void main() {
  ivec2 coord = ivec2(gl_FragCoord.xy);
  vec4 h0 = texelFetch(uH0Tex, coord, 0);
  vec4 kd = texelFetch(uKTex, coord, 0);

  float kx = kd.x;
  float kz = kd.y;
  float omega = kd.z;
  float invK = kd.w;

  if (invK <= 0.0) {
    outPack0 = vec4(0.0);
    outPack1 = vec4(0.0);
    return;
  }

  float phase = omega * uTime;
  float c = cos(phase);
  float s = sin(phase);
  vec2 expPos = vec2(c, s);
  vec2 expNeg = vec2(c, -s);

  // h(k, t) = h0(k) * e^(i*w*t) + conj(h0(-k)) * e^(-i*w*t)
  vec2 h = cMul(h0.xy, expPos) + cMul(h0.zw, expNeg);

  // -i * h = (h.y, -h.x), +i * h = (-h.y, h.x)
  vec2 minusIH = vec2(h.y, -h.x);
  vec2 plusIH = vec2(-h.y, h.x);

  vec2 Dx = minusIH * (kx * invK);
  vec2 Dz = minusIH * (kz * invK);
  vec2 Sx = plusIH * kx;
  vec2 Sz = plusIH * kz;
  vec2 Jxx = h * (kx * kx * invK);
  vec2 Jzz = h * (kz * kz * invK);
  vec2 Jxz = h * (kx * kz * invK);

  outPack0 = vec4(packPair(h, Dx), packPair(Dz, Jxz));
  outPack1 = vec4(packPair(Sx, Sz), packPair(Jxx, Jzz));
}
`;

/**
 * Pass 2a (MRT x2): Autosorting Stockham Radix-4 Inverse FFT butterfly step.
 * Cuts GPU render passes & memory bandwidth by 2.0x at N=64/256 and 1.75x at N=128
 * compared to pure radix-2 Stockham, operating on all 4 packed complex signals simultaneously.
 */
const STOCKHAM_RADIX4_IFFT_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uPack0;
uniform sampler2D uPack1;
uniform int uN;
uniform int uSpan;
uniform int uVertical;

layout(location = 0) out vec4 outPack0;
layout(location = 1) out vec4 outPack1;

vec2 cMul(vec2 a, vec2 b) {
  return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x);
}

vec2 radix4C(vec2 a0, vec2 a1, vec2 a2, vec2 a3, vec2 w1, vec2 w2, vec2 w3, int q) {
  vec2 t0 = a0;
  vec2 t1 = cMul(w1, a1);
  vec2 t2 = cMul(w2, a2);
  vec2 t3 = cMul(w3, a3);

  vec2 a02 = t0 + t2;
  vec2 s02 = t0 - t2;
  vec2 a13 = t1 + t3;
  vec2 s13 = t1 - t3;
  vec2 iS13 = vec2(-s13.y, s13.x);

  if (q == 0) return a02 + a13;
  if (q == 1) return s02 + iS13;
  if (q == 2) return a02 - a13;
  return s02 - iS13;
}

vec4 radix4Vec4(vec4 a0, vec4 a1, vec4 a2, vec4 a3, vec2 w1, vec2 w2, vec2 w3, int q) {
  return vec4(
    radix4C(a0.xy, a1.xy, a2.xy, a3.xy, w1, w2, w3, q),
    radix4C(a0.zw, a1.zw, a2.zw, a3.zw, w1, w2, w3, q)
  );
}

void main() {
  ivec2 coord = ivec2(gl_FragCoord.xy);
  int x = uVertical == 0 ? coord.x : coord.y;
  int y = uVertical == 0 ? coord.y : coord.x;

  int span4 = uSpan * 4;
  int group = x / span4;
  int pos = x - group * span4;
  int q = pos / uSpan;
  int j = pos - q * uSpan;

  int qN = uN >> 2;
  int i0 = group * uSpan + j;
  int i1 = i0 + qN;
  int i2 = i0 + (qN << 1);
  int i3 = i0 + qN * 3;

  float theta = 6.28318530718 * float(j) / float(span4);
  vec2 w1 = vec2(cos(theta), sin(theta));
  vec2 w2 = cMul(w1, w1);
  vec2 w3 = cMul(w2, w1);

  ivec2 c0 = uVertical == 0 ? ivec2(i0, y) : ivec2(y, i0);
  ivec2 c1 = uVertical == 0 ? ivec2(i1, y) : ivec2(y, i1);
  ivec2 c2 = uVertical == 0 ? ivec2(i2, y) : ivec2(y, i2);
  ivec2 c3 = uVertical == 0 ? ivec2(i3, y) : ivec2(y, i3);

  outPack0 = radix4Vec4(
    texelFetch(uPack0, c0, 0),
    texelFetch(uPack0, c1, 0),
    texelFetch(uPack0, c2, 0),
    texelFetch(uPack0, c3, 0),
    w1, w2, w3, q
  );
  outPack1 = radix4Vec4(
    texelFetch(uPack1, c0, 0),
    texelFetch(uPack1, c1, 0),
    texelFetch(uPack1, c2, 0),
    texelFetch(uPack1, c3, 0),
    w1, w2, w3, q
  );
}
`;

/**
 * Pass 2b (MRT x2): Autosorting Stockham Radix-2 tail step for odd powers of 2 (e.g. N=128 = 4^3 * 2).
 */
const STOCKHAM_IFFT_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uPack0;
uniform sampler2D uPack1;
uniform int uN;
uniform int uHalfSpan;
uniform int uVertical;

layout(location = 0) out vec4 outPack0;
layout(location = 1) out vec4 outPack1;

vec2 cMul(vec2 a, vec2 b) {
  return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x);
}

vec4 butterfly4(vec4 a, vec4 b, vec2 twiddle, float signDir) {
  vec2 t0 = cMul(twiddle, b.xy);
  vec2 t1 = cMul(twiddle, b.zw);
  return vec4(a.xy + signDir * t0, a.zw + signDir * t1);
}

void main() {
  ivec2 coord = ivec2(gl_FragCoord.xy);
  int x = uVertical == 0 ? coord.x : coord.y;
  int y = uVertical == 0 ? coord.y : coord.x;

  int span = uHalfSpan * 2;
  int group = x / span;
  int pos = x - group * span;
  int j = pos < uHalfSpan ? pos : pos - uHalfSpan;

  int i0 = group * uHalfSpan + j;
  int i1 = i0 + (uN / 2);

  float angle = 6.28318530718 * float(j) / float(span);
  vec2 twiddle = vec2(cos(angle), sin(angle));
  float signDir = pos < uHalfSpan ? 1.0 : -1.0;

  ivec2 c0 = uVertical == 0 ? ivec2(i0, y) : ivec2(y, i0);
  ivec2 c1 = uVertical == 0 ? ivec2(i1, y) : ivec2(y, i1);

  vec4 a0 = texelFetch(uPack0, c0, 0);
  vec4 b0 = texelFetch(uPack0, c1, 0);
  vec4 a1 = texelFetch(uPack1, c0, 0);
  vec4 b1 = texelFetch(uPack1, c1, 0);

  outPack0 = butterfly4(a0, b0, twiddle, signDir);
  outPack1 = butterfly4(a1, b1, twiddle, signDir);
}
`;

/**
 * Pass 3 (MRT x2): Applies checkerboard sign-flip (-1)^(x+y), computes exact
 * Jacobian determinant J, and temporally accumulates & decays whitecap foam.
 *   outDisp  = (Dx * chop, Dy, Dz * chop, persistentFoam)
 *   outDeriv = (dHy/dx, dHy/dz, Jxx * chop, Jzz * chop)
 */
const MERGE_FOAM_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uPack0;
uniform sampler2D uPack1;
uniform sampler2D uPrevDisp;
uniform float uChoppiness;
uniform float uFoamDecay;
uniform float uFoamBias;

layout(location = 0) out vec4 outDisp;
layout(location = 1) out vec4 outDeriv;

void main() {
  ivec2 coord = ivec2(gl_FragCoord.xy);
  float signFlip = ((coord.x + coord.y) & 1) == 0 ? 1.0 : -1.0;

  vec4 p0 = texelFetch(uPack0, coord, 0) * signFlip;
  vec4 p1 = texelFetch(uPack1, coord, 0) * signFlip;

  float dy = p0.r;
  float dx = p0.g * uChoppiness;
  float dz = p0.b * uChoppiness;
  float jxz = p0.a * uChoppiness;

  float sx = p1.r;
  float sz = p1.g;
  float jxx = p1.b * uChoppiness;
  float jzz = p1.a * uChoppiness;

  // Jacobian determinant of horizontal displacement mapping (Dupuy & Bruneton 2012)
  float jacobian = (1.0 + jxx) * (1.0 + jzz) - jxz * jxz;
  float instantFoam = clamp((1.0 - jacobian) + uFoamBias, 0.0, 2.0);
  float prevFoam = texelFetch(uPrevDisp, coord, 0).a;
  float foam = max(instantFoam, prevFoam * uFoamDecay);

  outDisp = vec4(dx, dy, dz, clamp(foam, 0.0, 2.0));
  // Pack slopes and horizontal compression for fragment normal & LEADR roughness
  outDeriv = vec4(sx, sz, jxx + jzz, jacobian);
}
`;

interface CascadeGpuState {
  spec: CascadeSpec;
  h0Tex: THREE.DataTexture;
  kTex: THREE.DataTexture;
  outA: THREE.WebGLRenderTarget; // MRT [disp, deriv]
  outB: THREE.WebGLRenderTarget; // ping-pong previous disp for temporal foam
  useA: boolean;
  varianceM0: number;
}

export interface OceanCascadeTextures {
  readonly spec: CascadeSpec;
  readonly displacement: THREE.Texture;
  readonly derivatives: THREE.Texture;
}

export class OceanFftGpuEngine {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly gl: WebGL2RenderingContext;
  private readonly texType: THREE.TextureDataType;
  private readonly maxAnisotropy: number;
  private readonly quadScene: THREE.Scene;
  private readonly quadCamera: THREE.OrthographicCamera;
  private readonly quadGeo: THREE.PlaneGeometry;
  private readonly quadMesh: THREE.Mesh;

  private readonly timeMat: THREE.ShaderMaterial;
  private readonly fftRadix4Mat: THREE.ShaderMaterial;
  private readonly fftMat: THREE.ShaderMaterial;
  private readonly mergeMat: THREE.ShaderMaterial;

  private size: FftResolution = 128;
  private pingA!: THREE.WebGLRenderTarget;
  private pingB!: THREE.WebGLRenderTarget;
  private cascades: CascadeGpuState[] = [];
  private lastSpectrumKey = "";
  private totalVarianceM0 = 0;
  readonly supported: boolean;

  constructor(renderer: THREE.WebGLRenderer, initialParams: RippleStudioParams) {
    this.renderer = renderer;
    this.gl = renderer.getContext() as WebGL2RenderingContext;

    const isWebGL2 = renderer.capabilities.isWebGL2;
    const extFloat = this.gl.getExtension("EXT_color_buffer_float");
    const extHalfFloat = this.gl.getExtension("EXT_color_buffer_half_float");
    this.gl.getExtension("OES_texture_float_linear");
    this.gl.getExtension("OES_texture_half_float_linear");

    this.supported = Boolean(isWebGL2 && (extFloat || extHalfFloat));
    // HalfFloatType is 2x faster bandwidth and universally linearly filterable on WebGL2!
    this.texType = extHalfFloat || extFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    this.quadScene = new THREE.Scene();
    this.quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quadGeo = new THREE.PlaneGeometry(2, 2);

    this.timeMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: TIME_EVOLVE_FRAG,
      uniforms: {
        uH0Tex: { value: null },
        uKTex: { value: null },
        uTime: { value: 0 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.fftRadix4Mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: STOCKHAM_RADIX4_IFFT_FRAG,
      uniforms: {
        uPack0: { value: null },
        uPack1: { value: null },
        uN: { value: 128 },
        uSpan: { value: 1 },
        uVertical: { value: 0 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.fftMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: STOCKHAM_IFFT_FRAG,
      uniforms: {
        uPack0: { value: null },
        uPack1: { value: null },
        uN: { value: 128 },
        uHalfSpan: { value: 1 },
        uVertical: { value: 0 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.mergeMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: MERGE_FOAM_FRAG,
      uniforms: {
        uPack0: { value: null },
        uPack1: { value: null },
        uPrevDisp: { value: null },
        uChoppiness: { value: 1.0 },
        uFoamDecay: { value: 0.96 },
        uFoamBias: { value: 0.14 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.quadMesh = new THREE.Mesh(this.quadGeo, this.timeMat);
    this.quadScene.add(this.quadMesh);

    if (this.supported) {
      this.allocateSize(initialParams.fftSize, initialParams);
    }
  }

  private createPingTarget(n: number): THREE.WebGLRenderTarget {
    return new THREE.WebGLRenderTarget(n, n, {
      count: 2,
      type: this.texType,
      format: THREE.RGBAFormat,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      depthBuffer: false,
      stencilBuffer: false,
      generateMipmaps: false,
    });
  }

  private createOutputTarget(n: number): THREE.WebGLRenderTarget {
    const rt = new THREE.WebGLRenderTarget(n, n, {
      count: 2,
      type: this.texType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      depthBuffer: false,
      stencilBuffer: false,
      generateMipmaps: true,
    });
    for (const tex of rt.textures) {
      tex.anisotropy = this.maxAnisotropy;
    }
    return rt;
  }

  private allocateSize(n: FftResolution, params: RippleStudioParams): void {
    this.disposeCascades();
    this.size = n;
    this.pingA = this.createPingTarget(n);
    this.pingB = this.createPingTarget(n);

    const specs = buildCascadeSpecs(n, params.domainScale);
    this.cascades = specs.map((spec) => {
      const init = generateCascadeInitData(params, spec);
      const h0Tex = new THREE.DataTexture(init.h0Data, n, n, THREE.RGBAFormat, THREE.FloatType);
      h0Tex.minFilter = THREE.NearestFilter;
      h0Tex.magFilter = THREE.NearestFilter;
      h0Tex.needsUpdate = true;

      const kTex = new THREE.DataTexture(init.kData, n, n, THREE.RGBAFormat, THREE.FloatType);
      kTex.minFilter = THREE.NearestFilter;
      kTex.magFilter = THREE.NearestFilter;
      kTex.needsUpdate = true;

      return {
        spec,
        h0Tex,
        kTex,
        outA: this.createOutputTarget(n),
        outB: this.createOutputTarget(n),
        useA: true,
        varianceM0: init.varianceM0,
      };
    });

    this.totalVarianceM0 = this.cascades.reduce((acc, c) => acc + c.varianceM0, 0);
    this.lastSpectrumKey = this.spectrumKey(params);
  }

  private spectrumKey(p: RippleStudioParams): string {
    return `${p.fftSize}|${p.spectrum}|${p.windSpeedMps.toFixed(2)}|${p.windAngleDeg}|${p.fetchKm}|${p.depthMeters.toFixed(1)}|${p.swell.toFixed(2)}|${p.swellOffsetDeg}|${p.turbulence.toFixed(2)}|${p.jonswapGamma.toFixed(2)}|${p.capillaryBoost.toFixed(2)}|${p.domainScale.toFixed(2)}`;
  }

  /** Rebuilds H0(k) textures only when spectrum parameters or FFT size change. */
  syncSpectrum(params: RippleStudioParams): void {
    if (!this.supported) return;
    if (params.fftSize !== this.size) {
      this.allocateSize(params.fftSize, params);
      return;
    }
    const key = this.spectrumKey(params);
    if (key === this.lastSpectrumKey) return;
    this.lastSpectrumKey = key;

    const specs = buildCascadeSpecs(this.size, params.domainScale);
    let m0 = 0;
    for (let i = 0; i < 3; i++) {
      const c = this.cascades[i]!;
      const init = generateCascadeInitData(params, specs[i]!);
      c.spec = specs[i]!;
      c.varianceM0 = init.varianceM0;
      m0 += init.varianceM0;
      (c.h0Tex.image.data as Float32Array).set(init.h0Data);
      c.h0Tex.needsUpdate = true;
      (c.kTex.image.data as Float32Array).set(init.kData);
      c.kTex.needsUpdate = true;
    }
    this.totalVarianceM0 = m0;
  }

  /** Steps all 3 GPU FFT cascades for simulation instant `timeSec`. */
  update(timeSec: number, dtSec: number, params: RippleStudioParams): void {
    if (!this.supported || this.cascades.length < 3) return;
    this.syncSpectrum(params);

    const prevTarget = this.renderer.getRenderTarget();
    const prevAutoClear = this.renderer.autoClear;
    this.renderer.autoClear = false;

    const N = this.size;
    const foamDecay = Math.pow(0.28, Math.max(0.001, Math.min(0.1, Math.abs(dtSec))));

    for (let cIdx = 0; cIdx < 3; cIdx++) {
      const cascade = this.cascades[cIdx]!;

      // 1. Time evolution -> pingA
      this.timeMat.uniforms.uH0Tex!.value = cascade.h0Tex;
      this.timeMat.uniforms.uKTex!.value = cascade.kTex;
      this.timeMat.uniforms.uTime!.value = timeSec;
      this.quadMesh.material = this.timeMat;
      this.renderer.setRenderTarget(this.pingA);
      this.renderer.render(this.quadScene, this.quadCamera);

      // 2. Autosorting Stockham Mixed Radix-4 / Radix-2 Horizontal & Vertical IFFT
      this.fftRadix4Mat.uniforms.uN!.value = N;
      this.fftMat.uniforms.uN!.value = N;

      let readRT = this.pingA;
      let writeRT = this.pingB;

      for (let dir = 0; dir < 2; dir++) {
        this.fftRadix4Mat.uniforms.uVertical!.value = dir;
        this.fftMat.uniforms.uVertical!.value = dir;

        let span = 1;
        this.quadMesh.material = this.fftRadix4Mat;
        while (span * 4 <= N) {
          this.fftRadix4Mat.uniforms.uSpan!.value = span;
          this.fftRadix4Mat.uniforms.uPack0!.value = readRT.textures[0];
          this.fftRadix4Mat.uniforms.uPack1!.value = readRT.textures[1];
          this.renderer.setRenderTarget(writeRT);
          this.renderer.render(this.quadScene, this.quadCamera);
          const tmp = readRT;
          readRT = writeRT;
          writeRT = tmp;
          span *= 4;
        }

        if (span < N) {
          this.quadMesh.material = this.fftMat;
          this.fftMat.uniforms.uHalfSpan!.value = span;
          this.fftMat.uniforms.uPack0!.value = readRT.textures[0];
          this.fftMat.uniforms.uPack1!.value = readRT.textures[1];
          this.renderer.setRenderTarget(writeRT);
          this.renderer.render(this.quadScene, this.quadCamera);
          const tmp = readRT;
          readRT = writeRT;
          writeRT = tmp;
        }
      }

      // 3. Merge sign-flip + Jacobian + temporal persistent foam
      const dstOut = cascade.useA ? cascade.outA : cascade.outB;
      const prevOut = cascade.useA ? cascade.outB : cascade.outA;
      cascade.useA = !cascade.useA;

      this.quadMesh.material = this.mergeMat;
      this.mergeMat.uniforms.uPack0!.value = readRT.textures[0];
      this.mergeMat.uniforms.uPack1!.value = readRT.textures[1];
      this.mergeMat.uniforms.uPrevDisp!.value = prevOut.textures[0];
      // Scale horizontal choppiness gently across cascades for natural peaked swells without self-fold artifacts
      const chopMult = cIdx === 0 ? 1.0 : cIdx === 1 ? 0.85 : 0.65;
      this.mergeMat.uniforms.uChoppiness!.value = params.choppiness * chopMult;
      this.mergeMat.uniforms.uFoamDecay!.value = dtSec === 0 ? 1.0 : foamDecay;
      this.mergeMat.uniforms.uFoamBias!.value = params.foamThreshold - 0.12;

      this.renderer.setRenderTarget(dstOut);
      this.renderer.render(this.quadScene, this.quadCamera);
    }

    this.renderer.setRenderTarget(prevTarget);
    this.renderer.autoClear = prevAutoClear;
  }

  getCascades(): readonly OceanCascadeTextures[] {
    return this.cascades.map((c) => {
      // Note: useA flipped after writing, so the latest written RT is the opposite of useA
      const active = c.useA ? c.outB : c.outA;
      return {
        spec: c.spec,
        displacement: active.textures[0]!,
        derivatives: active.textures[1]!,
      };
    });
  }

  getVarianceM0(): number {
    return this.totalVarianceM0;
  }

  private disposeCascades(): void {
    this.pingA?.dispose();
    this.pingB?.dispose();
    for (const c of this.cascades) {
      c.h0Tex.dispose();
      c.kTex.dispose();
      c.outA.dispose();
      c.outB.dispose();
    }
    this.cascades = [];
  }

  dispose(): void {
    this.disposeCascades();
    this.quadGeo.dispose();
    this.timeMat.dispose();
    this.fftRadix4Mat.dispose();
    this.fftMat.dispose();
    this.mergeMat.dispose();
  }
}
