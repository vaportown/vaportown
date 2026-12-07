/**
 * Multi-pass HDR Post-Processing & FXAA 3.11 Pipeline for the Vapor Ripple Lab.
 *
 * Pipeline:
 *   1. Scene renders via WebGL2 MRT (count=2, RGBA16F) into `sceneRT`:
 *      - Attachment 0 (`outBeauty`): RGB = linear HDR radiance, A = water mask (1.0 water / 0.0 sky)
 *      - Attachment 1 (`outOptics`): R = pure physical specular & glint energy,
 *                                    G = Fresnel rim & grazing slope energy,
 *                                    B = hydrodynamic crest & curvature ridge,
 *                                    A = persistent Jacobian & Kelvin wake foam
 *   2. Bright-pass extraction with soft knee, peak clamping, & optional anamorphic streak
 *   3. 4-level Dual-Kawase Downsample -> Upsample HDR Bloom pyramid
 *   4. Full-scene Composite & Display Transform supporting 10 shaders + 5 MRT ripple isolation
 *      sources + interactive Real-Time A/B Split-Screen Wipe comparison
 *   5. NVIDIA FXAA 3.11 Quality anti-aliasing pass smoothing razor specular & white-on-black edges
 */

import * as THREE from "three";
import type {
  PostProcessMode,
  RippleIsolationSource,
  RippleStudioParams,
} from "@vaportown/mockups/ocean-spectrum";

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

const RIPPLE_SOURCE_INDEX: Record<RippleIsolationSource, number> = {
  "beauty-glint": 0,
  "specular-pure": 1,
  "fresnel-rim": 2,
  "crest-curvature": 3,
  "foam-folding": 4,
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
uniform sampler2D uOpticsTex;
uniform float uThreshold;
uniform float uExposure;
uniform float uMaskSky;
uniform int uAnamorphic;
uniform int uRippleSource;
uniform int uUseOpticsBloom;

void main() {
  vec4 sample0 = texture(uSceneTex, vUv);
  vec3 col = sample0.rgb * uExposure;
  float waterMask = sample0.a;

  if (uUseOpticsBloom == 1 && uRippleSource > 0) {
    vec4 opt = texture(uOpticsTex, vUv);
    float ch = uRippleSource == 1 ? opt.r * uExposure
             : (uRippleSource == 2 ? opt.g * 1.4
             : (uRippleSource == 3 ? opt.b * 1.2 : opt.a * 1.6));
    col = vec3(ch);
  }

  col *= mix(1.0, waterMask, uMaskSky);

  if (uAnamorphic == 1) {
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
uniform sampler2D uOpticsTex;
uniform sampler2D uBloomTex;
uniform vec2 uResolution;
uniform int uPostMode;
uniform int uRippleSource;
uniform int uSplitCompare;
uniform float uSplitPos;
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

vec3 tonemapAces(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  vec3 lin = clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
  return linearToSrgb(lin);
}

// Samples the selected physical MRT optical channel or combined HDR luminance
float sampleRippleField(vec2 uv) {
  if (uRippleSource == 0) {
    return luma(texture(uSceneTex, uv).rgb * uExposure);
  }
  vec4 opt = texture(uOpticsTex, uv);
  if (uRippleSource == 1) return opt.r * uExposure * 1.15; // Pure physical specular & glint
  if (uRippleSource == 2) return opt.g * 1.25;             // Exact Fresnel camera-facing wave rims
  if (uRippleSource == 3) return opt.b * 0.95;             // Hydrodynamic crest & curvature
  return opt.a * 1.95;                                     // Persistent Jacobian & wake foam
}

float smoothRippleField(vec2 uv, vec2 tx) {
  float c = sampleRippleField(uv);
  float l = sampleRippleField(uv - vec2(tx.x, 0.0));
  float r = sampleRippleField(uv + vec2(tx.x, 0.0));
  float u = sampleRippleField(uv + vec2(0.0, tx.y));
  float d = sampleRippleField(uv - vec2(0.0, tx.y));
  return (c * 4.0 + l + r + u + d) * 0.125;
}

float sobelRippleGradient(vec2 uv, vec2 tx) {
  vec2 s = tx * 1.35;
  float tl = log2(1.0 + sampleRippleField(uv + vec2(-s.x,  s.y)));
  float t  = log2(1.0 + sampleRippleField(uv + vec2( 0.0,  s.y)));
  float tr = log2(1.0 + sampleRippleField(uv + vec2( s.x,  s.y)));
  float l  = log2(1.0 + sampleRippleField(uv + vec2(-s.x,  0.0)));
  float r  = log2(1.0 + sampleRippleField(uv + vec2( s.x,  0.0)));
  float bl = log2(1.0 + sampleRippleField(uv + vec2(-s.x, -s.y)));
  float b  = log2(1.0 + sampleRippleField(uv + vec2( 0.0, -s.y)));
  float br = log2(1.0 + sampleRippleField(uv + vec2( s.x, -s.y)));

  float gx = -tl - 2.0 * l - bl + tr + 2.0 * r + br;
  float gy = -tl - 2.0 * t - tr + bl + 2.0 * b + br;
  return sqrt(gx * gx + gy * gy) * 0.45;
}

vec3 evalCinemaMode(int mode, vec3 hdr, vec3 bloom, float rad2) {
  vec3 lin = hdr * uExposure + bloom * uBloomIntensity * 0.65;
  if (mode == 8) {
    lin += bloom * vec3(0.76, 0.92, 1.24) * uBloomIntensity * 0.42;
  }
  vec3 ldr = mode == 1
    ? tonemapPbrNeutral(lin)
    : (mode == 2 ? tonemapAces(lin) : tonemapAgX(lin));
  ldr = clamp((ldr - 0.5) * uContrast + 0.5, 0.0, 1.0);
  float g = luma(ldr);
  ldr = clamp(mix(vec3(g), ldr, uSaturation), 0.0, 1.0);
  if (uVignette > 0.001) {
    float vig = 1.0 - smoothstep(0.30, 0.95, sqrt(rad2 * 2.1)) * uVignette * 0.65;
    ldr *= vig;
  }
  if (uFilmGrain > 0.001) {
    float grain = (hash12(gl_FragCoord.xy + fract(uTime * 17.3) * 100.0) - 0.5) * uFilmGrain;
    ldr = clamp(ldr + grain, 0.0, 1.0);
  }
  return ldr;
}

void main() {
  vec2 tx = 1.0 / max(uResolution, vec2(1.0));
  vec2 centered = vUv - 0.5;
  float rad2 = dot(centered, centered);

  vec4 baseSample = texture(uSceneTex, vUv);
  vec3 hdr = baseSample.rgb;
  float waterMask = baseSample.a;

  // Determine effective mode (left side of A/B split shows pure Studio Chrome AgX beauty)
  int activeMode = (uSplitCompare == 1 && vUv.x < uSplitPos) ? 0 : uPostMode;

  if (uChromaticAberration > 0.005 && (activeMode == 0 || activeMode == 1 || activeMode == 2 || activeMode == 8)) {
    vec2 caShift = centered * (0.007 * uChromaticAberration) * (0.3 + rad2 * 2.4);
    hdr.r = texture(uSceneTex, vUv + caShift).r;
    hdr.b = texture(uSceneTex, vUv - caShift).b;
  }

  vec3 bloom = texture(uBloomTex, vUv).rgb;
  float skyKeep = mix(1.0, waterMask, uMaskSky);
  vec3 outColor = vec3(0.0);

  if (activeMode == 9) {
    // Diagnostic AOV buffer
    outColor = clamp(hdr, 0.0, 1.0);
  } else if (activeMode == 3) {
    // Mode 3: Light Ripples · Pure White Ripples on Velvet Pitch Black
    float lum = smoothRippleField(vUv, tx);
    float grad = sobelRippleGradient(vUv, tx);
    float compLum = log2(1.0 + lum * 1.45);
    float localAvg = log2(1.0 + luma(bloom) * 1.25);
    float crestSep = uRippleSource == 0
      ? (max(compLum - localAvg * 0.44, 0.0) + compLum * 0.36)
      : (uRippleSource == 1
        ? (max(compLum - localAvg * 0.62, 0.0) + compLum * 0.30)
        : (max(compLum - localAvg * 0.22, 0.0) + compLum * 0.62));
    float signal = mix(crestSep, grad * 1.25 + crestSep * 0.55, uRippleSlopeMix);
    float soft = max(uRippleSoftness, 0.02);
    float ripple = smoothstep(uRippleThreshold - soft, uRippleThreshold + soft, signal);
    float bloomHalo = min(luma(bloom) * uBloomIntensity * 0.24, 0.28);
    float outVal = clamp((ripple + bloomHalo * ripple * 0.7) * skyKeep, 0.0, 1.0);
    outVal = pow(outVal, 1.0 / max(uContrast, 0.35));
    outColor = vec3(outVal);
  } else if (activeMode == 4) {
    // Mode 4: Inverted Ink · Carbon Black Light Ripples on Archival Paper
    float lum = smoothRippleField(vUv, tx);
    float grad = sobelRippleGradient(vUv, tx);
    float compLum = log2(1.0 + lum * 1.45);
    float localAvg = log2(1.0 + luma(bloom) * 1.15);
    float crestSep = uRippleSource == 0
      ? (max(compLum - localAvg * 0.38, 0.0) + compLum * 0.40)
      : (max(compLum - localAvg * 0.24, 0.0) + compLum * 0.65);
    float signal = mix(crestSep, grad * 1.18 + crestSep * 0.52, uRippleSlopeMix);
    float soft = max(uRippleSoftness, 0.02);
    float ripple = smoothstep(uRippleThreshold - soft, uRippleThreshold + soft, signal) * skyKeep;
    vec3 paper = vec3(0.954, 0.948, 0.930);
    vec3 ink = vec3(0.055, 0.060, 0.072);
    outColor = mix(paper, ink, clamp(pow(ripple, 1.0 / max(uContrast, 0.35)), 0.0, 1.0));
  } else if (activeMode == 5) {
    // Mode 5: Luminous Topographic Iso-Contours
    float lum = smoothRippleField(vUv, tx) * skyKeep;
    float logL = log2(1.0 + lum * 3.0) * (2.6 + (1.0 - clamp(uRippleThreshold * 0.45, 0.0, 0.8)) * 3.4);
    float fw = max(fwidth(logL), 0.045);
    float line = 1.0 - smoothstep(0.0, fw * (1.25 + uRippleSoftness * 2.2), abs(fract(logL) - 0.5));
    float env = smoothstep(uRippleThreshold * 0.25, uRippleThreshold * 1.05, log2(1.0 + lum * 1.4));
    float glow = min(luma(bloom) * uBloomIntensity * 0.22, 0.26) * skyKeep;
    outColor = clamp(vec3(0.92, 0.96, 1.0) * (line * env * 0.96 + glow * 0.45), 0.0, 1.0);
  } else if (activeMode == 6) {
    // Mode 6: Sobel Silver Edge Etching
    float grad = sobelRippleGradient(vUv, tx) * skyKeep;
    float soft = max(uRippleSoftness, 0.02);
    float edge = smoothstep(uRippleThreshold * 0.62 - soft * 0.5, uRippleThreshold * 0.62 + soft, grad);
    float glow = min(luma(bloom) * uBloomIntensity * 0.28, 0.35) * skyKeep;
    outColor = vec3(0.94, 0.96, 0.99) * clamp(edge + glow * 0.4, 0.0, 1.0);
  } else if (activeMode == 7) {
    // Mode 7: Halftone Lithograph
    float lum = smoothRippleField(vUv, tx) * skyKeep;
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
    outColor = vec3(dotMask);
  } else {
    outColor = evalCinemaMode(activeMode, hdr, bloom, rad2);
  }

  // Crisp 1px vertical hairline divider during interactive A/B split-screen compare
  if (uSplitCompare == 1) {
    float distPx = abs(vUv.x - uSplitPos) * uResolution.x;
    if (distPx < 1.1) {
      outColor = mix(outColor, vec3(0.95, 0.97, 1.0), 0.9);
    }
  }

  // Pack perceptual luma into alpha for zero-overhead FXAA 3.11 edge detection
  fragColor = vec4(outColor, luma(outColor));
}
`;

/**
 * NVIDIA FXAA 3.11 Quality single-pass edge & high-contrast specular anti-aliasing.
 * Smooths stair-stepped white-on-black ripple filaments and chrome horizon edges
 * without softening fine capillary textures.
 */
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
  float subpix = clamp(abs(lAvg - lM) / lRange, 0.0, 1.0);
  subpix = smoothstep(0.0, 1.0, subpix);
  subpix = subpix * subpix * 0.65;

  float edgeH = abs(lNW + lNE - 2.0 * lN) + 2.0 * abs(lW + lE - 2.0 * lM) + abs(lSW + lSE - 2.0 * lS);
  float edgeV = abs(lNW + lSW - 2.0 * lW) + 2.0 * abs(lN + lS - 2.0 * lM) + abs(lNE + lSE - 2.0 * lE);
  bool isHoriz = edgeH >= edgeV;

  float lPos = isHoriz ? lN : lE;
  float lNeg = isHoriz ? lS : lW;
  float gradPos = abs(lPos - lM);
  float gradNeg = abs(lNeg - lM);
  float stepLen = isHoriz ? uTexelSize.y : uTexelSize.x;
  float lLocalAvg;
  if (gradPos >= gradNeg) {
    lLocalAvg = 0.5 * (lPos + lM);
  } else {
    stepLen = -stepLen;
    lLocalAvg = 0.5 * (lNeg + lM);
  }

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
  float distFinal = min(dist1, dist2);
  float edgeLen = max(dist1 + dist2, 1e-5);
  float pixelOffset = -distFinal / edgeLen + 0.5;

  bool isMLower = lM < lLocalAvg;
  bool correctVar = ((isDir1 ? end1 : end2) < 0.0) != isMLower;
  float finalOffset = max(correctVar ? pixelOffset : 0.0, subpix);

  vec2 finalUv = vUv + (isHoriz ? vec2(0.0, finalOffset * stepLen) : vec2(finalOffset * stepLen, 0.0));
  fragColor = vec4(texture(uLdrTex, finalUv).rgb, 1.0);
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
  private readonly fxaaMat: THREE.ShaderMaterial;

  /** WebGL2 MRT render target: textures[0] = HDR beauty + waterMask, textures[1] = physical optical AOVs. */
  readonly sceneRT: THREE.WebGLRenderTarget;
  private readonly ldrRT: THREE.WebGLRenderTarget;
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
      count: 2,
      type: this.texType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
      samples: 0,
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
        uSceneTex: { value: this.sceneRT.textures[0] },
        uOpticsTex: { value: this.sceneRT.textures[1] },
        uThreshold: { value: 1.15 },
        uExposure: { value: 1.0 },
        uMaskSky: { value: 0.0 },
        uAnamorphic: { value: 0 },
        uRippleSource: { value: 0 },
        uUseOpticsBloom: { value: 0 },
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
        uSceneTex: { value: this.sceneRT.textures[0] },
        uOpticsTex: { value: this.sceneRT.textures[1] },
        uBloomTex: { value: this.bloomMipRTs[0]!.texture },
        uResolution: { value: new THREE.Vector2(this.width, this.height) },
        uPostMode: { value: 0 },
        uRippleSource: { value: 0 },
        uSplitCompare: { value: 0 },
        uSplitPos: { value: 0.5 },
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
    this.compositeMat.uniforms.uResolution!.value.set(w, h);
    this.fxaaMat.uniforms.uTexelSize!.value.set(1 / w, 1 / h);
  }

  render(
    params: RippleStudioParams,
    timeSec: number,
    splitCompare = false,
    splitPos = 0.5,
  ): void {
    const prevAutoClear = this.renderer.autoClear;
    this.renderer.autoClear = false;

    const exposureLin = Math.pow(2, params.exposureEv);
    const modeIdx = POST_MODE_INDEX[params.postMode];
    const sourceIdx = RIPPLE_SOURCE_INDEX[params.rippleSource];
    const isIsolationMode =
      modeIdx === 3 || modeIdx === 4 || modeIdx === 5 || modeIdx === 6 || modeIdx === 7;

    if (params.bloomIntensity > 0.005 && modeIdx !== 9) {
      this.extractMat.uniforms.uSceneTex!.value = this.sceneRT.textures[0];
      this.extractMat.uniforms.uOpticsTex!.value = this.sceneRT.textures[1];
      this.extractMat.uniforms.uThreshold!.value = isIsolationMode
        ? Math.max(0.28, params.rippleThreshold * 0.85)
        : params.bloomThreshold;
      this.extractMat.uniforms.uExposure!.value = exposureLin;
      this.extractMat.uniforms.uMaskSky!.value = isIsolationMode && !splitCompare ? params.maskSkyInPost : 0.0;
      this.extractMat.uniforms.uAnamorphic!.value = modeIdx === 8 ? 1 : 0;
      this.extractMat.uniforms.uRippleSource!.value = sourceIdx;
      this.extractMat.uniforms.uUseOpticsBloom!.value = isIsolationMode && !splitCompare ? 1 : 0;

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

    this.compositeMat.uniforms.uSceneTex!.value = this.sceneRT.textures[0];
    this.compositeMat.uniforms.uOpticsTex!.value = this.sceneRT.textures[1];
    this.compositeMat.uniforms.uBloomTex!.value = this.bloomMipRTs[0]!.texture;
    this.compositeMat.uniforms.uPostMode!.value = modeIdx;
    this.compositeMat.uniforms.uRippleSource!.value = sourceIdx;
    this.compositeMat.uniforms.uSplitCompare!.value = splitCompare ? 1 : 0;
    this.compositeMat.uniforms.uSplitPos!.value = splitPos;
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
    if (params.fxaaEnabled && modeIdx !== 7) {
      // Render LDR composite -> ldrRT, then crisp FXAA 3.11 -> screen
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
