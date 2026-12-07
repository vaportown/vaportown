/**
 * Multi-pass HDR Post-Processing Pipeline for the Vapor Ripple Lab.
 *
 * Pipeline:
 *   1. Scene renders linear HDR radiance into `sceneRT` (RGBA16F; RGB = HDR, A = water mask 1.0 / sky 0.0)
 *   2. Bright-pass extraction with soft knee, clamped peak (prevents bloom blow-out), and optional sky suppression
 *   3. 4-level Dual-Kawase Downsample -> Upsample HDR Bloom pyramid
 *   4. Full-scene Composite & Display Transform Pass supporting 10 curated post-processing shaders:
 *      Verified Blender 4.0 AgX Cinema, Khronos PBR Neutral, ACES Filmic,
 *      Light Ripples (White on Black), Inverted Ink (Black on Paper), Luminous Iso-Contours,
 *      Sobel Silver Etch, Halftone Lithograph, Anamorphic Chrome Glint, and Diagnostic AOV.
 */

import * as THREE from "three";
import type { PostProcessMode, RippleStudioParams } from "@vaportown/mockups/ocean-spectrum";

const POST_MODE_INDEX: Record<PostProcessMode, number> = {
  "agx-cinema": 0,
  "pbr-neutral": 1,
  "aces-filmic": 2,
  "light-ripples-white": 3,
  "inverted-ink": 4,
  "iso-contours": 5,
  "sobel-etch": 6,
  "halftone-litho": 7,
  "anamorphic-chrome": 8,
  "diagnostic-aov": 9,
};

const FULLSCREEN_VERT = /* glsl */ `
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const BRIGHT_EXTRACT_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uSceneTex;
uniform float uThreshold;
uniform float uExposure;
uniform float uMaskSky;
uniform int uAnamorphic;

void main() {
  vec4 sample0 = texture(uSceneTex, vUv);
  vec3 col = sample0.rgb * uExposure;
  float waterMask = sample0.a;
  col *= mix(1.0, waterMask, uMaskSky);

  if (uAnamorphic == 1) {
    // Crisp horizontal anamorphic streak extraction off brightest specular peaks
    vec2 tx = vec2(1.0 / float(textureSize(uSceneTex, 0).x), 0.0);
    vec3 streak = vec3(0.0);
    for (int i = -6; i <= 6; i++) {
      float w = exp(-abs(float(i)) * 0.36);
      vec4 s = texture(uSceneTex, vUv + tx * float(i) * 4.5);
      vec3 sc = s.rgb * uExposure * mix(1.0, s.a, uMaskSky);
      float l = dot(sc, vec3(0.2126, 0.7152, 0.0722));
      float k = max(l - uThreshold * 1.25, 0.0) / max(l, 1e-4);
      streak += min(sc * k, vec3(2.2)) * w;
    }
    col = max(col, streak * 0.22);
  }

  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float knee = max(uThreshold * 0.42, 0.08);
  float soft = clamp(luma - uThreshold + knee, 0.0, 2.0 * knee);
  soft = (soft * soft) / (4.0 * knee + 1e-5);
  float contrib = max(luma - uThreshold, soft) / max(luma, 1e-4);

  // Clamp bloom energy cleanly so pinpoint specular peaks produce silky halos without nuclear washout
  vec3 extracted = min(col * clamp(contrib, 0.0, 1.5), vec3(2.4));
  fragColor = vec4(extracted, 1.0);
}
`;

const KAWASE_DOWN_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTex;
uniform vec2 uTexelSize;
uniform float uOffset;

void main() {
  vec2 d = uTexelSize * uOffset;
  vec3 sum = texture(uTex, vUv).rgb * 4.0;
  sum += texture(uTex, vUv + vec2(-d.x, -d.y)).rgb;
  sum += texture(uTex, vUv + vec2( d.x, -d.y)).rgb;
  sum += texture(uTex, vUv + vec2(-d.x,  d.y)).rgb;
  sum += texture(uTex, vUv + vec2( d.x,  d.y)).rgb;
  fragColor = vec4(sum * 0.125, 1.0);
}
`;

const KAWASE_UP_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTex;
uniform vec2 uTexelSize;
uniform float uOffset;

void main() {
  vec2 d = uTexelSize * uOffset;
  vec3 sum = vec3(0.0);
  sum += texture(uTex, vUv + vec2(-d.x * 2.0, 0.0)).rgb;
  sum += texture(uTex, vUv + vec2(-d.x,  d.y)).rgb * 2.0;
  sum += texture(uTex, vUv + vec2( 0.0,  d.y * 2.0)).rgb;
  sum += texture(uTex, vUv + vec2( d.x,  d.y)).rgb * 2.0;
  sum += texture(uTex, vUv + vec2( d.x * 2.0, 0.0)).rgb;
  sum += texture(uTex, vUv + vec2( d.x, -d.y)).rgb * 2.0;
  sum += texture(uTex, vUv + vec2( 0.0, -d.y * 2.0)).rgb;
  sum += texture(uTex, vUv + vec2(-d.x, -d.y)).rgb * 2.0;
  sum += texture(uTex, vUv).rgb * 4.0;
  fragColor = vec4(sum * (1.0 / 16.0), 1.0);
}
`;

const COMPOSITE_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uSceneTex;
uniform sampler2D uBloomTex;
uniform vec2 uResolution;
uniform int uPostMode;
uniform float uExposure;
uniform float uContrast;
uniform float uSaturation;
uniform float uBloomIntensity;
uniform float uRippleThreshold;
uniform float uRippleSoftness;
uniform float uRippleSlopeMix;
uniform float uMaskSky;
uniform float uChromaticAberration;
uniform float uFilmGrain;
uniform float uVignette;
uniform float uTime;

float luma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec3 linearToSrgb(vec3 c) {
  vec3 lo = c * 12.92;
  vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
  return clamp(mix(lo, hi, step(vec3(0.0031308), c)), 0.0, 1.0);
}

// Verified Blender 4.0 / Benjamin Wrensch AgX (column-major exact inverse + 6th-order sigmoid)
// Outputs display-encoded sRGB [0, 1] directly with strictly neutral gray axis.
vec3 tonemapAgX(vec3 col) {
  const mat3 agxMat = mat3(
    0.842479062253094,  0.0423282422610123, 0.0423756549057051,
    0.0784335999999992, 0.878468636469772,  0.0784336,
    0.0792237451477643, 0.0791661274605434, 0.879142973793104
  );
  const mat3 agxMatInv = mat3(
     1.19687900512017,   -0.0528968517574562, -0.0529716355144438,
    -0.0980208811401368,  1.15190312990417,   -0.0980434501171241,
    -0.0990297440797205, -0.0989611768448433,  1.15107367264116
  );

  vec3 c = agxMat * max(col, vec3(0.0));
  c = clamp(log2(max(c, vec3(1e-5))), -12.47393, 4.026069);
  c = (c + 12.47393) / (4.026069 + 12.47393);

  vec3 x2 = c * c;
  vec3 x4 = x2 * x2;
  c = 15.5 * x4 * x2
    - 40.14 * x4 * c
    + 31.96 * x4
    - 6.868 * x2 * c
    + 0.4298 * x2
    + 0.1191 * c
    - 0.00232;

  c = agxMatInv * c;
  return clamp(c, 0.0, 1.0);
}

// Official Khronos PBR Neutral tone mapper (linear -> sRGB)
vec3 tonemapPbrNeutral(vec3 color) {
  const float startCompression = 0.8 - 0.04;
  const float desaturation = 0.15;
  float x = min(color.r, min(color.g, color.b));
  float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
  color -= offset;
  float peak = max(color.r, max(color.g, color.b));
  if (peak < startCompression) return linearToSrgb(max(color, vec3(0.0)));
  const float d = 1.0 - startCompression;
  float newPeak = 1.0 - d * d / (peak + d - startCompression);
  color *= newPeak / peak;
  float g = 1.0 - 1.0 / (desaturation * (peak - newPeak) + 1.0);
  return linearToSrgb(mix(color, vec3(newPeak), g));
}

// Cinema ACES Filmic (linear -> sRGB)
vec3 tonemapAces(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  vec3 lin = clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
  return linearToSrgb(lin);
}

// Smooth 5-tap pre-filtered HDR luminance (eliminates pixel grit before ripple isolation)
float smoothHdrLuma(vec2 uv, vec2 tx) {
  float c = luma(texture(uSceneTex, uv).rgb * uExposure);
  float l = luma(texture(uSceneTex, uv - vec2(tx.x, 0.0)).rgb * uExposure);
  float r = luma(texture(uSceneTex, uv + vec2(tx.x, 0.0)).rgb * uExposure);
  float u = luma(texture(uSceneTex, uv + vec2(0.0, tx.y)).rgb * uExposure);
  float d = luma(texture(uSceneTex, uv - vec2(0.0, tx.y)).rgb * uExposure);
  return (c * 4.0 + l + r + u + d) * 0.125;
}

// 3x3 Sobel gradient magnitude on compressed HDR radiance (silky ripple edge detection)
float sobelRippleGradient(vec2 uv, vec2 tx) {
  vec2 s = tx * 1.35;
  float tl = log2(1.0 + luma(texture(uSceneTex, uv + vec2(-s.x,  s.y)).rgb * uExposure));
  float t  = log2(1.0 + luma(texture(uSceneTex, uv + vec2( 0.0,  s.y)).rgb * uExposure));
  float tr = log2(1.0 + luma(texture(uSceneTex, uv + vec2( s.x,  s.y)).rgb * uExposure));
  float l  = log2(1.0 + luma(texture(uSceneTex, uv + vec2(-s.x,  0.0)).rgb * uExposure));
  float r  = log2(1.0 + luma(texture(uSceneTex, uv + vec2( s.x,  0.0)).rgb * uExposure));
  float bl = log2(1.0 + luma(texture(uSceneTex, uv + vec2(-s.x, -s.y)).rgb * uExposure));
  float b  = log2(1.0 + luma(texture(uSceneTex, uv + vec2( 0.0, -s.y)).rgb * uExposure));
  float br = log2(1.0 + luma(texture(uSceneTex, uv + vec2( s.x, -s.y)).rgb * uExposure));

  float gx = -tl - 2.0 * l - bl + tr + 2.0 * r + br;
  float gy = -tl - 2.0 * t - tr + bl + 2.0 * b + br;
  return sqrt(gx * gx + gy * gy) * 0.45;
}

void main() {
  vec2 tx = 1.0 / max(uResolution, vec2(1.0));
  vec2 centered = vUv - 0.5;
  float rad2 = dot(centered, centered);

  vec4 baseSample = texture(uSceneTex, vUv);
  vec3 hdr = baseSample.rgb;
  float waterMask = baseSample.a;

  if (uChromaticAberration > 0.005 && (uPostMode == 0 || uPostMode == 1 || uPostMode == 2 || uPostMode == 8)) {
    vec2 caShift = centered * (0.007 * uChromaticAberration) * (0.3 + rad2 * 2.4);
    hdr.r = texture(uSceneTex, vUv + caShift).r;
    hdr.b = texture(uSceneTex, vUv - caShift).b;
  }

  vec3 bloom = texture(uBloomTex, vUv).rgb;

  // Diagnostic AOV mode bypasses artistic tone curve so normals/fresnel/foam read cleanly
  if (uPostMode == 9) {
    fragColor = vec4(clamp(hdr, 0.0, 1.0), 1.0);
    return;
  }

  // Exact alpha-channel water mask cleanly suppresses sky when maskSkyInPost == 1
  float skyKeep = mix(1.0, waterMask, uMaskSky);

  // --- Mode 3: Light Ripples · Pure White Ripples on Velvet Pitch Black ---
  // Uses local high-pass crest separation (via Dual-Kawase bloom average) so even the brightest
  // center reflection column resolves into crisp individual white ripple filaments instead of a solid blob!
  if (uPostMode == 3) {
    float lum = smoothHdrLuma(vUv, tx);
    float grad = sobelRippleGradient(vUv, tx);
    float compLum = log2(1.0 + lum * 1.45);
    float localAvg = log2(1.0 + luma(bloom) * 1.15);
    float crestSep = max(compLum - localAvg * 0.42, 0.0) + compLum * 0.38;
    float signal = mix(crestSep, grad * 1.25 + crestSep * 0.55, uRippleSlopeMix);
    float soft = max(uRippleSoftness, 0.02);
    float ripple = smoothstep(uRippleThreshold - soft, uRippleThreshold + soft, signal);
    float bloomHalo = min(luma(bloom) * uBloomIntensity * 0.24, 0.28);
    float outVal = clamp((ripple + bloomHalo * ripple * 0.7) * skyKeep, 0.0, 1.0);
    outVal = pow(outVal, 1.0 / max(uContrast, 0.35));
    fragColor = vec4(vec3(outVal), 1.0);
    return;
  }

  // --- Mode 4: Inverted Ink · Carbon Black Light Ripples on Archival Paper ---
  if (uPostMode == 4) {
    float lum = smoothHdrLuma(vUv, tx);
    float grad = sobelRippleGradient(vUv, tx);
    float compLum = log2(1.0 + lum * 1.45);
    float localAvg = log2(1.0 + luma(bloom) * 1.15);
    float crestSep = max(compLum - localAvg * 0.38, 0.0) + compLum * 0.40;
    float signal = mix(crestSep, grad * 1.18 + crestSep * 0.52, uRippleSlopeMix);
    float soft = max(uRippleSoftness, 0.02);
    float ripple = smoothstep(uRippleThreshold - soft, uRippleThreshold + soft, signal) * skyKeep;
    vec3 paper = vec3(0.954, 0.948, 0.930);
    vec3 ink = vec3(0.055, 0.060, 0.072);
    vec3 outCol = mix(paper, ink, clamp(pow(ripple, 1.0 / max(uContrast, 0.35)), 0.0, 1.0));
    fragColor = vec4(outCol, 1.0);
    return;
  }

  // --- Mode 5: Luminous Topographic Iso-Contours ---
  if (uPostMode == 5) {
    float lum = smoothHdrLuma(vUv, tx) * skyKeep;
    float logL = log2(1.0 + lum * 3.0) * (2.6 + (1.0 - clamp(uRippleThreshold * 0.45, 0.0, 0.8)) * 3.4);
    float fw = max(fwidth(logL), 0.045);
    float line = 1.0 - smoothstep(0.0, fw * (1.25 + uRippleSoftness * 2.2), abs(fract(logL) - 0.5));
    float env = smoothstep(uRippleThreshold * 0.25, uRippleThreshold * 1.05, log2(1.0 + lum * 1.4));
    float glow = min(luma(bloom) * uBloomIntensity * 0.22, 0.26) * skyKeep;
    vec3 col = vec3(0.92, 0.96, 1.0) * (line * env * 0.96 + glow * 0.45);
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    return;
  }

  // --- Mode 6: Sobel Silver Edge Etching ---
  if (uPostMode == 6) {
    float grad = sobelRippleGradient(vUv, tx) * skyKeep;
    float soft = max(uRippleSoftness, 0.02);
    float edge = smoothstep(uRippleThreshold * 0.62 - soft * 0.5, uRippleThreshold * 0.62 + soft, grad);
    float glow = min(luma(bloom) * uBloomIntensity * 0.28, 0.35) * skyKeep;
    vec3 col = vec3(0.94, 0.96, 0.99) * clamp(edge + glow * 0.4, 0.0, 1.0);
    fragColor = vec4(col, 1.0);
    return;
  }

  // --- Mode 7: Halftone Lithograph ---
  if (uPostMode == 7) {
    float lum = smoothHdrLuma(vUv, tx) * skyKeep;
    float grad = sobelRippleGradient(vUv, tx) * skyKeep;
    float compLum = log2(1.0 + lum * 1.4);
    float signal = mix(compLum, grad * 0.95 + compLum * 0.45, uRippleSlopeMix);
    float val = smoothstep(uRippleThreshold * 0.55, uRippleThreshold * 1.5 + uRippleSoftness, signal);
    vec2 p = gl_FragCoord.xy;
    mat2 rot45 = mat2(0.7071, -0.7071, 0.7071, 0.7071);
    vec2 cell = fract((rot45 * p) / 5.4) - 0.5;
    float distDot = length(cell);
    float radius = sqrt(clamp(val, 0.0, 1.0)) * 0.60;
    float dotMask = 1.0 - smoothstep(radius - 0.08, radius + 0.08, distDot);
    fragColor = vec4(vec3(dotMask), 1.0);
    return;
  }

  // --- Cinema HDR modes (0 = AgX, 1 = PBR Neutral, 2 = ACES, 8 = Anamorphic Chrome) ---
  vec3 lin = hdr * uExposure + bloom * uBloomIntensity * 0.65;
  if (uPostMode == 8) {
    lin += bloom * vec3(0.76, 0.92, 1.24) * uBloomIntensity * 0.42;
  }

  vec3 ldr = uPostMode == 1
    ? tonemapPbrNeutral(lin)
    : (uPostMode == 2 ? tonemapAces(lin) : tonemapAgX(lin));

  // Subtle contrast pivot around display mid-gray 0.5
  ldr = clamp((ldr - 0.5) * uContrast + 0.5, 0.0, 1.0);

  // Saturation
  float g = luma(ldr);
  ldr = clamp(mix(vec3(g), ldr, uSaturation), 0.0, 1.0);

  // Optical vignette
  if (uVignette > 0.001) {
    float vig = 1.0 - smoothstep(0.30, 0.95, sqrt(rad2 * 2.1)) * uVignette * 0.65;
    ldr *= vig;
  }

  // Subtle temporal filmic grain
  if (uFilmGrain > 0.001) {
    float grain = (hash12(gl_FragCoord.xy + fract(uTime * 17.3) * 100.0) - 0.5) * uFilmGrain;
    ldr = clamp(ldr + grain, 0.0, 1.0);
  }

  fragColor = vec4(ldr, 1.0);
}
`;

export class RipplePostPipeline {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly quadScene: THREE.Scene;
  private readonly quadCamera: THREE.OrthographicCamera;
  private readonly quadGeo: THREE.PlaneGeometry;
  private readonly quadMesh: THREE.Mesh;

  private readonly extractMat: THREE.ShaderMaterial;
  private readonly downMat: THREE.ShaderMaterial;
  private readonly upMat: THREE.ShaderMaterial;
  private readonly compositeMat: THREE.ShaderMaterial;

  readonly sceneRT: THREE.WebGLRenderTarget;
  private readonly bloomMipRTs: THREE.WebGLRenderTarget[] = [];
  private readonly texType: THREE.TextureDataType;
  private width = 640;
  private height = 400;

  constructor(renderer: THREE.WebGLRenderer, width: number, height: number) {
    this.renderer = renderer;
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const hasFloat = Boolean(
      renderer.capabilities.isWebGL2 &&
        (gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float")),
    );
    this.texType = hasFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.width = Math.max(64, width);
    this.height = Math.max(64, height);

    this.sceneRT = new THREE.WebGLRenderTarget(this.width, this.height, {
      type: this.texType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
      samples: 0,
    });

    for (let i = 1; i <= 4; i++) {
      const mw = Math.max(16, this.width >> i);
      const mh = Math.max(16, this.height >> i);
      this.bloomMipRTs.push(
        new THREE.WebGLRenderTarget(mw, mh, {
          type: this.texType,
          format: THREE.RGBAFormat,
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
          depthBuffer: false,
          stencilBuffer: false,
        }),
      );
    }

    this.quadScene = new THREE.Scene();
    this.quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quadGeo = new THREE.PlaneGeometry(2, 2);

    this.extractMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BRIGHT_EXTRACT_FRAG,
      uniforms: {
        uSceneTex: { value: this.sceneRT.texture },
        uThreshold: { value: 1.15 },
        uExposure: { value: 1.0 },
        uMaskSky: { value: 0.0 },
        uAnamorphic: { value: 0 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.downMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: KAWASE_DOWN_FRAG,
      uniforms: {
        uTex: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / 640, 1 / 400) },
        uOffset: { value: 1.0 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.upMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: KAWASE_UP_FRAG,
      uniforms: {
        uTex: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / 640, 1 / 400) },
        uOffset: { value: 1.0 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.compositeMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: COMPOSITE_FRAG,
      uniforms: {
        uSceneTex: { value: this.sceneRT.texture },
        uBloomTex: { value: this.bloomMipRTs[0]!.texture },
        uResolution: { value: new THREE.Vector2(this.width, this.height) },
        uPostMode: { value: 0 },
        uExposure: { value: 1.0 },
        uContrast: { value: 1.06 },
        uSaturation: { value: 1.0 },
        uBloomIntensity: { value: 0.3 },
        uRippleThreshold: { value: 0.88 },
        uRippleSoftness: { value: 0.16 },
        uRippleSlopeMix: { value: 0.2 },
        uMaskSky: { value: 1.0 },
        uChromaticAberration: { value: 0.1 },
        uFilmGrain: { value: 0.02 },
        uVignette: { value: 0.22 },
        uTime: { value: 0 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.quadMesh = new THREE.Mesh(this.quadGeo, this.compositeMat);
    this.quadScene.add(this.quadMesh);
  }

  resize(width: number, height: number): void {
    const w = Math.max(64, Math.round(width));
    const h = Math.max(64, Math.round(height));
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.sceneRT.setSize(w, h);
    for (let i = 0; i < this.bloomMipRTs.length; i++) {
      this.bloomMipRTs[i]!.setSize(Math.max(16, w >> (i + 1)), Math.max(16, h >> (i + 1)));
    }
    this.compositeMat.uniforms.uResolution!.value.set(w, h);
  }

  render(params: RippleStudioParams, timeSec: number): void {
    const prevAutoClear = this.renderer.autoClear;
    this.renderer.autoClear = false;

    const exposureLin = Math.pow(2, params.exposureEv);
    const modeIdx = POST_MODE_INDEX[params.postMode];
    const isIsolationMode =
      modeIdx === 3 || modeIdx === 4 || modeIdx === 5 || modeIdx === 6 || modeIdx === 7;

    if (params.bloomIntensity > 0.005 && modeIdx !== 9) {
      this.extractMat.uniforms.uSceneTex!.value = this.sceneRT.texture;
      this.extractMat.uniforms.uThreshold!.value = isIsolationMode
        ? Math.max(0.35, params.rippleThreshold * 0.95)
        : params.bloomThreshold;
      this.extractMat.uniforms.uExposure!.value = exposureLin;
      this.extractMat.uniforms.uMaskSky!.value = isIsolationMode ? params.maskSkyInPost : 0.0;
      this.extractMat.uniforms.uAnamorphic!.value = modeIdx === 8 ? 1 : 0;
      this.quadMesh.material = this.extractMat;
      this.renderer.setRenderTarget(this.bloomMipRTs[0]!);
      this.renderer.render(this.quadScene, this.quadCamera);

      this.quadMesh.material = this.downMat;
      for (let i = 0; i < this.bloomMipRTs.length - 1; i++) {
        const src = this.bloomMipRTs[i]!;
        const dst = this.bloomMipRTs[i + 1]!;
        this.downMat.uniforms.uTex!.value = src.texture;
        this.downMat.uniforms.uTexelSize!.value.set(1 / src.width, 1 / src.height);
        this.downMat.uniforms.uOffset!.value = params.bloomRadius;
        this.renderer.setRenderTarget(dst);
        this.renderer.render(this.quadScene, this.quadCamera);
      }

      this.quadMesh.material = this.upMat;
      for (let i = this.bloomMipRTs.length - 1; i > 0; i--) {
        const src = this.bloomMipRTs[i]!;
        const dst = this.bloomMipRTs[i - 1]!;
        this.upMat.uniforms.uTex!.value = src.texture;
        this.upMat.uniforms.uTexelSize!.value.set(1 / src.width, 1 / src.height);
        this.upMat.uniforms.uOffset!.value = params.bloomRadius;
        this.renderer.setRenderTarget(dst);
        this.renderer.render(this.quadScene, this.quadCamera);
      }
    }

    this.compositeMat.uniforms.uSceneTex!.value = this.sceneRT.texture;
    this.compositeMat.uniforms.uBloomTex!.value = this.bloomMipRTs[0]!.texture;
    this.compositeMat.uniforms.uPostMode!.value = modeIdx;
    this.compositeMat.uniforms.uExposure!.value = exposureLin;
    this.compositeMat.uniforms.uContrast!.value = params.contrast;
    this.compositeMat.uniforms.uSaturation!.value = params.saturation;
    this.compositeMat.uniforms.uBloomIntensity!.value = params.bloomIntensity;
    this.compositeMat.uniforms.uRippleThreshold!.value = params.rippleThreshold;
    this.compositeMat.uniforms.uRippleSoftness!.value = params.rippleSoftness;
    this.compositeMat.uniforms.uRippleSlopeMix!.value = params.rippleSlopeMix;
    this.compositeMat.uniforms.uMaskSky!.value = params.maskSkyInPost;
    this.compositeMat.uniforms.uChromaticAberration!.value = params.chromaticAberration;
    this.compositeMat.uniforms.uFilmGrain!.value = params.filmGrain;
    this.compositeMat.uniforms.uVignette!.value = params.vignette;
    this.compositeMat.uniforms.uTime!.value = timeSec;

    this.quadMesh.material = this.compositeMat;
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.quadScene, this.quadCamera);

    this.renderer.autoClear = prevAutoClear;
  }

  dispose(): void {
    this.sceneRT.dispose();
    for (const rt of this.bloomMipRTs) rt.dispose();
    this.quadGeo.dispose();
    this.extractMat.dispose();
    this.downMat.dispose();
    this.upMat.dispose();
    this.compositeMat.dispose();
  }
}
