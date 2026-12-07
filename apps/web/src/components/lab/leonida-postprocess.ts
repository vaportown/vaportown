/**
 * Photorealistic Cinema HDR Post-Processing & FXAA 3.11 Pipeline for the Leonida Ocean Engine.
 *
 *   1. Scene renders linear HDR radiance into `sceneRT` (RGBA16F)
 *   2. 4-level Dual-Kawase HDR Bloom pyramid (soft-knee, peak-clamped so golden sunset
 *      glitter & midnight electric-blue bioluminescence bloom organically without washout)
 *   3. Verified Blender 4.0 AgX Cinema / Khronos PBR Neutral display transform with
 *      diurnal auto-exposure compensation
 *   4. NVIDIA FXAA 3.11 Quality edge anti-aliasing pass
 */

import * as THREE from "three";
import {
  evaluateSolarState,
  type LeonidaOceanParams,
} from "@vaportown/mockups/leonida-ocean";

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
uniform float uExposure;
uniform float uThreshold;

void main() {
  vec3 col = texture(uSceneTex, vUv).rgb * uExposure;
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float knee = max(uThreshold * 0.45, 0.12);
  float soft = clamp(luma - uThreshold + knee, 0.0, 2.0 * knee);
  soft = (soft * soft) / (4.0 * knee + 1e-5);
  float contrib = max(luma - uThreshold, soft) / max(luma, 1e-4);
  vec3 extracted = min(col * clamp(contrib, 0.0, 1.4), vec3(2.6));
  fragColor = vec4(extracted, 1.0);
}
`;

const KAWASE_DOWN_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTex;
uniform vec2 uTexelSize;

void main() {
  vec2 d = uTexelSize * 1.15;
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

void main() {
  vec2 d = uTexelSize * 1.15;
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
uniform int uToneMode; // 0 = AgX Cinema, 1 = PBR Neutral, 2 = Raw Inspect
uniform float uExposure;
uniform float uBloomIntensity;

float luma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

vec3 linearToSrgb(vec3 c) {
  vec3 lo = c * 12.92;
  vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
  return clamp(mix(lo, hi, step(vec3(0.0031308), c)), 0.0, 1.0);
}

// Verified Blender 4.0 / Benjamin Wrensch AgX (column-major exact inverse + 6th-order sigmoid)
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

void main() {
  vec4 sample0 = texture(uSceneTex, vUv);
  vec3 hdr = sample0.rgb;
  float waterMask = sample0.a;
  if (uToneMode == 2 && waterMask > 0.5) {
    vec3 raw = clamp(hdr, 0.0, 1.0);
    fragColor = vec4(raw, luma(raw));
    return;
  }

  vec3 bloom = texture(uBloomTex, vUv).rgb;
  vec3 lin = hdr * uExposure + (uToneMode == 2 ? vec3(0.0) : bloom * uBloomIntensity * 0.58);
  vec3 ldr = uToneMode == 1 ? tonemapPbrNeutral(lin) : tonemapAgX(lin);

  // Subtle filmic saturation punch & gentle natural lens vignette
  float g = luma(ldr);
  ldr = clamp(mix(vec3(g), ldr, 1.07), 0.0, 1.0);
  vec2 c = vUv - 0.5;
  ldr *= 1.0 - smoothstep(0.38, 1.05, sqrt(dot(c, c) * 2.0)) * 0.14;

  fragColor = vec4(ldr, luma(ldr));
}
`;

const FXAA_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uLdrTex;
uniform vec2 uTexelSize;

void main() {
  vec4 cM  = texture(uLdrTex, vUv);
  float lM = cM.a;
  float lN = texture(uLdrTex, vUv + vec2( 0.0,  uTexelSize.y)).a;
  float lS = texture(uLdrTex, vUv + vec2( 0.0, -uTexelSize.y)).a;
  float lE = texture(uLdrTex, vUv + vec2( uTexelSize.x,  0.0)).a;
  float lW = texture(uLdrTex, vUv + vec2(-uTexelSize.x,  0.0)).a;

  float lMin = min(lM, min(min(lN, lS), min(lE, lW)));
  float lMax = max(lM, max(max(lN, lS), max(lE, lW)));
  float lRange = lMax - lMin;
  if (lRange < max(0.0312, lMax * 0.125)) {
    fragColor = vec4(cM.rgb, 1.0);
    return;
  }

  float lNW = texture(uLdrTex, vUv + vec2(-uTexelSize.x,  uTexelSize.y)).a;
  float lNE = texture(uLdrTex, vUv + vec2( uTexelSize.x,  uTexelSize.y)).a;
  float lSW = texture(uLdrTex, vUv + vec2(-uTexelSize.x, -uTexelSize.y)).a;
  float lSE = texture(uLdrTex, vUv + vec2( uTexelSize.x, -uTexelSize.y)).a;

  float lAvg = (2.0 * (lN + lS + lE + lW) + lNW + lNE + lSW + lSE) * (1.0 / 12.0);
  float subpix = smoothstep(0.0, 1.0, clamp(abs(lAvg - lM) / lRange, 0.0, 1.0));
  subpix = subpix * subpix * 0.65;

  float edgeH = abs(lNW + lNE - 2.0 * lN) + 2.0 * abs(lW + lE - 2.0 * lM) + abs(lSW + lSE - 2.0 * lS);
  float edgeV = abs(lNW + lSW - 2.0 * lW) + 2.0 * abs(lN + lS - 2.0 * lM) + abs(lNE + lSE - 2.0 * lE);
  bool isHoriz = edgeH >= edgeV;

  float lPos = isHoriz ? lN : lE;
  float lNeg = isHoriz ? lS : lW;
  float gradPos = abs(lPos - lM);
  float gradNeg = abs(lNeg - lM);
  float stepLen = isHoriz ? uTexelSize.y : uTexelSize.x;
  float lLocalAvg = gradPos >= gradNeg ? 0.5 * (lPos + lM) : 0.5 * (lNeg + lM);
  if (gradPos < gradNeg) stepLen = -stepLen;

  vec2 uvEdge = vUv + (isHoriz ? vec2(0.0, stepLen * 0.5) : vec2(stepLen * 0.5, 0.0));
  vec2 stepTan = isHoriz ? vec2(uTexelSize.x, 0.0) : vec2(0.0, uTexelSize.y);
  float gradScaled = max(gradPos, gradNeg) * 0.25;

  vec2 uv1 = uvEdge - stepTan;
  vec2 uv2 = uvEdge + stepTan;
  float end1 = texture(uLdrTex, uv1).a - lLocalAvg;
  float end2 = texture(uLdrTex, uv2).a - lLocalAvg;
  bool done1 = abs(end1) >= gradScaled;
  bool done2 = abs(end2) >= gradScaled;

  for (int i = 0; i < 4; i++) {
    if (!done1) {
      uv1 -= stepTan * 1.5;
      end1 = texture(uLdrTex, uv1).a - lLocalAvg;
      done1 = abs(end1) >= gradScaled;
    }
    if (!done2) {
      uv2 += stepTan * 1.5;
      end2 = texture(uLdrTex, uv2).a - lLocalAvg;
      done2 = abs(end2) >= gradScaled;
    }
    if (done1 && done2) break;
  }

  float dist1 = isHoriz ? (vUv.x - uv1.x) : (vUv.y - uv1.y);
  float dist2 = isHoriz ? (uv2.x - vUv.x) : (uv2.y - vUv.y);
  bool isDir1 = dist1 < dist2;
  float pixelOffset = -min(dist1, dist2) / max(dist1 + dist2, 1e-5) + 0.5;
  bool correctVar = ((isDir1 ? end1 : end2) < 0.0) != (lM < lLocalAvg);
  float finalOffset = max(correctVar ? pixelOffset : 0.0, subpix);

  vec2 finalUv = vUv + (isHoriz ? vec2(0.0, finalOffset * stepLen) : vec2(finalOffset * stepLen, 0.0));
  fragColor = vec4(texture(uLdrTex, finalUv).rgb, 1.0);
}
`;

export class LeonidaPostPipeline {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly quadScene: THREE.Scene;
  private readonly quadCamera: THREE.OrthographicCamera;
  private readonly quadGeo: THREE.PlaneGeometry;
  private readonly quadMesh: THREE.Mesh;

  private readonly extractMat: THREE.ShaderMaterial;
  private readonly downMat: THREE.ShaderMaterial;
  private readonly upMat: THREE.ShaderMaterial;
  private readonly compositeMat: THREE.ShaderMaterial;
  private readonly fxaaMat: THREE.ShaderMaterial;

  readonly sceneRT: THREE.WebGLRenderTarget;
  private readonly ldrRT: THREE.WebGLRenderTarget;
  private readonly bloomMipRTs: THREE.WebGLRenderTarget[] = [];
  private width = 640;
  private height = 400;

  constructor(renderer: THREE.WebGLRenderer, width: number, height: number) {
    this.renderer = renderer;
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const hasFloat = Boolean(
      renderer.capabilities.isWebGL2 &&
        (gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float")),
    );
    const texType = hasFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.width = Math.max(64, width);
    this.height = Math.max(64, height);

    this.sceneRT = new THREE.WebGLRenderTarget(this.width, this.height, {
      type: texType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
    });

    this.ldrRT = new THREE.WebGLRenderTarget(this.width, this.height, {
      type: THREE.UnsignedByteType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    });

    for (let i = 1; i <= 4; i++) {
      this.bloomMipRTs.push(
        new THREE.WebGLRenderTarget(Math.max(16, this.width >> i), Math.max(16, this.height >> i), {
          type: texType,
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
        uExposure: { value: 1.0 },
        uThreshold: { value: 1.05 },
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
        uToneMode: { value: 0 },
        uExposure: { value: 1.0 },
        uBloomIntensity: { value: 0.34 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.fxaaMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: FXAA_FRAG,
      uniforms: {
        uLdrTex: { value: this.ldrRT.texture },
        uTexelSize: { value: new THREE.Vector2(1 / this.width, 1 / this.height) },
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
    this.ldrRT.setSize(w, h);
    for (let i = 0; i < this.bloomMipRTs.length; i++) {
      this.bloomMipRTs[i]!.setSize(Math.max(16, w >> (i + 1)), Math.max(16, h >> (i + 1)));
    }
    this.fxaaMat.uniforms.uTexelSize!.value.set(1 / w, 1 / h);
  }

  render(params: LeonidaOceanParams): void {
    const prevAutoClear = this.renderer.autoClear;
    this.renderer.autoClear = false;

    const solar = evaluateSolarState(params);
    const exposureLin = solar.autoExposureGain * Math.pow(2, params.exposureEv);
    const isInspect = params.displayMode.startsWith("inspect-");
    const toneMode = isInspect ? 2 : params.displayMode === "pbr-neutral" ? 1 : 0;

    if (!isInspect && params.bloomIntensity > 0.005) {
      this.extractMat.uniforms.uSceneTex!.value = this.sceneRT.texture;
      this.extractMat.uniforms.uExposure!.value = exposureLin;
      // Lower bloom threshold slightly at night so electric-blue bioluminescence glows softly
      this.extractMat.uniforms.uThreshold!.value = 1.05 - solar.nightFactor * 0.35;
      this.quadMesh.material = this.extractMat;
      this.renderer.setRenderTarget(this.bloomMipRTs[0]!);
      this.renderer.render(this.quadScene, this.quadCamera);

      this.quadMesh.material = this.downMat;
      for (let i = 0; i < this.bloomMipRTs.length - 1; i++) {
        const src = this.bloomMipRTs[i]!;
        const dst = this.bloomMipRTs[i + 1]!;
        this.downMat.uniforms.uTex!.value = src.texture;
        this.downMat.uniforms.uTexelSize!.value.set(1 / src.width, 1 / src.height);
        this.renderer.setRenderTarget(dst);
        this.renderer.render(this.quadScene, this.quadCamera);
      }

      this.quadMesh.material = this.upMat;
      for (let i = this.bloomMipRTs.length - 1; i > 0; i--) {
        const src = this.bloomMipRTs[i]!;
        const dst = this.bloomMipRTs[i - 1]!;
        this.upMat.uniforms.uTex!.value = src.texture;
        this.upMat.uniforms.uTexelSize!.value.set(1 / src.width, 1 / src.height);
        this.renderer.setRenderTarget(dst);
        this.renderer.render(this.quadScene, this.quadCamera);
      }
    }

    this.compositeMat.uniforms.uSceneTex!.value = this.sceneRT.texture;
    this.compositeMat.uniforms.uBloomTex!.value = this.bloomMipRTs[0]!.texture;
    this.compositeMat.uniforms.uToneMode!.value = toneMode;
    this.compositeMat.uniforms.uExposure!.value = exposureLin;
    this.compositeMat.uniforms.uBloomIntensity!.value = params.bloomIntensity;

    this.quadMesh.material = this.compositeMat;
    if (params.fxaaEnabled) {
      this.renderer.setRenderTarget(this.ldrRT);
      this.renderer.render(this.quadScene, this.quadCamera);

      this.quadMesh.material = this.fxaaMat;
      this.fxaaMat.uniforms.uLdrTex!.value = this.ldrRT.texture;
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.quadScene, this.quadCamera);
    } else {
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.quadScene, this.quadCamera);
    }

    this.renderer.autoClear = prevAutoClear;
  }

  dispose(): void {
    this.sceneRT.dispose();
    this.ldrRT.dispose();
    for (const rt of this.bloomMipRTs) rt.dispose();
    this.quadGeo.dispose();
    this.extractMat.dispose();
    this.downMat.dispose();
    this.upMat.dispose();
    this.compositeMat.dispose();
    this.fxaaMat.dispose();
  }
}
