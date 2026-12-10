// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Sébastien Hillaire (SIGGRAPH / EGSR 2020) "A Scalable and Production Ready Sky
 * and Atmosphere Rendering Technique" — WebGL 2 GPU LUT Engine.
 *
 * Precomputes & caches 3 RGBA16F GPU lookup tables (rebuilt ONLY when diurnal clock
 * or atmospheric physics parameters change -> 0.0 ms/frame during steady playback):
 *   1. Transmittance LUT (256 x 64): Exact optical depth through Rayleigh air,
 *      Mie aerosols (turbidity), and stratospheric Chappuis-band Ozone (25 km tent).
 *   2. Multi-Scattering LUT (32 x 32): Infinite-order isotropic multiple scattering
 *      Psi_ms = L_2nd / (1 - f_ms) for realistic twilight & horizon bounce.
 *   3. Sky-View LUT (256 x 128): Non-linear horizon-dense latitude parameterization
 *      integrating single + multiple scattering with exact planetary Earth shadow.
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

const ATMOS_COMMON_GLSL = /* glsl */ `
const float PI = 3.14159265359;
const float R_PLANET = 6360.0;
const float R_ATMOS  = 6460.0;

uniform float uRayleighScale;
uniform float uTurbidity;
uniform float uOzoneScale;
uniform float uMieG;
uniform float uGroundAlbedo;

struct MediumSample {
  vec3 scatterR;
  vec3 scatterM;
  vec3 extinction;
};

MediumSample sampleMedium(float altKm) {
  float h = max(altKm, 0.0);
  float dR = exp(-h / 8.0);
  float dM = exp(-h / 1.2);
  // Stratospheric ozone Chappuis band (25 km peak, 15 km half-width)
  float dO = max(0.0, 1.0 - abs(h - 25.0) / 15.0);

  vec3 sR = vec3(5.802e-3, 13.558e-3, 33.1e-3) * dR * uRayleighScale;
  vec3 sM = vec3(3.996e-3) * dM * uTurbidity;
  vec3 aM = vec3(4.40e-3) * dM * uTurbidity;
  vec3 aO = vec3(0.650e-3, 1.881e-3, 0.085e-3) * dO * uOzoneScale;

  MediumSample m;
  m.scatterR = sR;
  m.scatterM = sM;
  m.extinction = sR + sM + aM + aO;
  return m;
}

vec2 raySphereIntersect(vec3 ro, vec3 rd, float radius) {
  float b = dot(ro, rd);
  float c = dot(ro, ro) - radius * radius;
  float disc = b * b - c;
  if (disc < 0.0) return vec2(-1.0);
  float s = sqrt(disc);
  return vec2(-b - s, -b + s);
}

float rayleighPhase(float cosTheta) {
  return (3.0 / (16.0 * PI)) * (1.0 + cosTheta * cosTheta);
}

float miePhaseCS(float cosTheta, float g) {
  float g2 = g * g;
  float num = 3.0 * (1.0 - g2) * (1.0 + cosTheta * cosTheta);
  float denom = 8.0 * PI * (2.0 + g2) * pow(max(1.0 + g2 - 2.0 * g * cosTheta, 1e-4), 1.5);
  return num / denom;
}

vec2 transmittanceUv(float altKm, float cosZenith) {
  float u = clamp((cosZenith + 0.25) / 1.25, 0.0, 1.0);
  float v = clamp(sqrt(max(altKm, 0.0) / (R_ATMOS - R_PLANET)), 0.0, 1.0);
  return vec2(u, v);
}
`;

const TRANSMITTANCE_LUT_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 fragColor;

${ATMOS_COMMON_GLSL}

void main() {
  float cosZ = vUv.x * 1.25 - 0.25;
  float sinZ = sqrt(max(0.0, 1.0 - cosZ * cosZ));
  float altKm = vUv.y * vUv.y * (R_ATMOS - R_PLANET);

  vec3 ro = vec3(0.0, R_PLANET + altKm, 0.0);
  vec3 rd = vec3(sinZ, cosZ, 0.0);

  vec2 atmoHit = raySphereIntersect(ro, rd, R_ATMOS);
  float tMax = max(atmoHit.y, 0.0);

  const int STEPS = 32;
  float dt = tMax / float(STEPS);
  vec3 opticalDepth = vec3(0.0);
  for (int i = 0; i < STEPS; i++) {
    float t = (float(i) + 0.5) * dt;
    vec3 p = ro + rd * t;
    float h = length(p) - R_PLANET;
    MediumSample m = sampleMedium(h);
    opticalDepth += m.extinction * dt;
  }

  fragColor = vec4(exp(-opticalDepth), 1.0);
}
`;

const MULTISCATTER_LUT_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTransmittanceTex;
${ATMOS_COMMON_GLSL}

void main() {
  float cosSunZ = vUv.x * 1.25 - 0.25;
  float sinSunZ = sqrt(max(0.0, 1.0 - cosSunZ * cosSunZ));
  vec3 sunDir = vec3(sinSunZ, cosSunZ, 0.0);
  float altKm = vUv.y * (R_ATMOS - R_PLANET);
  vec3 ro = vec3(0.0, R_PLANET + altKm + 0.01, 0.0);

  vec3 lumTotal = vec3(0.0);
  vec3 fmsTotal = vec3(0.0);

  const int DIRS = 32;
  const int STEPS = 14;
  float invDirs = 1.0 / float(DIRS);

  for (int d = 0; d < DIRS; d++) {
    // Fibonacci uniform sphere quadrature
    float fi = float(d) + 0.5;
    float y = 1.0 - 2.0 * fi * invDirs;
    float r = sqrt(max(0.0, 1.0 - y * y));
    float phi = fi * 2.399963229728653;
    vec3 rd = vec3(cos(phi) * r, y, sin(phi) * r);

    vec2 atmoHit = raySphereIntersect(ro, rd, R_ATMOS);
    vec2 groundHit = raySphereIntersect(ro, rd, R_PLANET);
    bool hitsGround = groundHit.x > 0.0;
    float tMax = hitsGround ? groundHit.x : atmoHit.y;
    float dt = tMax / float(STEPS);

    vec3 throughput = vec3(1.0);
    vec3 L = vec3(0.0);
    vec3 fms = vec3(0.0);

    for (int s = 0; s < STEPS; s++) {
      float t = (float(s) + 0.5) * dt;
      vec3 p = ro + rd * t;
      float rP = length(p);
      float h = rP - R_PLANET;
      MediumSample m = sampleMedium(h);
      vec3 stepTrans = exp(-m.extinction * dt);

      vec3 up = p / rP;
      float sCos = dot(up, sunDir);
      vec2 shadowHit = raySphereIntersect(p, sunDir, R_PLANET);
      float shadow = shadowHit.x > 0.0 ? 0.0 : 1.0;
      vec3 sunTrans = texture(uTransmittanceTex, transmittanceUv(h, sCos)).rgb * shadow;

      vec3 scatterIso = (m.scatterR + m.scatterM) * (1.0 / (4.0 * PI));
      vec3 sInt = (scatterIso - scatterIso * stepTrans) / max(m.extinction, vec3(1e-6));
      L += throughput * sInt * sunTrans;
      fms += throughput * sInt;
      throughput *= stepTrans;
    }

    if (hitsGround) {
      vec3 hitP = ro + rd * groundHit.x;
      vec3 up = normalize(hitP);
      float ndl = max(dot(up, sunDir), 0.0);
      vec3 sunTrans = texture(uTransmittanceTex, transmittanceUv(0.0, ndl)).rgb;
      L += throughput * (uGroundAlbedo / PI) * ndl * sunTrans;
    }

    lumTotal += L * invDirs * (4.0 * PI);
    fmsTotal += fms * invDirs * (4.0 * PI);
  }

  vec3 psi = lumTotal / max(vec3(1.0) - fmsTotal, vec3(0.08));
  fragColor = vec4(psi, 1.0);
}
`;

const SKY_VIEW_LUT_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTransmittanceTex;
uniform sampler2D uMultiScatterTex;
uniform vec3 uSunDir;
uniform float uSunRadiance;

${ATMOS_COMMON_GLSL}

void main() {
  // Non-linear latitude mapping concentrates resolution tightly near horizon (sunset & twilight!)
  float az = (vUv.x - 0.5) * 2.0 * PI;
  float vNorm = vUv.y * 2.0 - 1.0;
  float lat = sign(vNorm) * vNorm * vNorm * (PI * 0.5);

  float cosLat = cos(lat);
  vec3 rd = normalize(vec3(sin(az) * cosLat, sin(lat), -cos(az) * cosLat));
  vec3 sunDir = normalize(uSunDir);

  // Camera slightly above sea level (0.04 km)
  vec3 ro = vec3(0.0, R_PLANET + 0.04, 0.0);
  vec2 atmoHit = raySphereIntersect(ro, rd, R_ATMOS);
  vec2 groundHit = raySphereIntersect(ro, rd, R_PLANET);
  float tMax = groundHit.x > 0.0 ? groundHit.x : atmoHit.y;
  tMax = min(tMax, 280.0);

  const int STEPS = 32;
  float cosTheta = dot(rd, sunDir);
  float phaseR = rayleighPhase(cosTheta);
  float phaseM = miePhaseCS(cosTheta, uMieG);

  vec3 throughput = vec3(1.0);
  vec3 lum = vec3(0.0);
  float prevT = 0.0;

  for (int i = 0; i < STEPS; i++) {
    // Quadratic step distribution packs fine samples right along the dense lower troposphere!
    float s = (float(i) + 0.5) / float(STEPS);
    float nextS = float(i + 1) / float(STEPS);
    float t = s * s * tMax;
    float tNext = nextS * nextS * tMax;
    float dt = max(tNext - prevT, 1e-4);
    prevT = tNext;

    vec3 p = ro + rd * t;
    float rP = length(p);
    float h = max(rP - R_PLANET, 0.0);
    MediumSample m = sampleMedium(h);

    vec3 up = p / rP;
    float sunCos = dot(up, sunDir);
    vec2 shadowHit = raySphereIntersect(p, sunDir, R_PLANET - 0.15);
    float shadow = shadowHit.x > 0.0 ? 0.0 : 1.0;
    vec3 sunTrans = texture(uTransmittanceTex, transmittanceUv(h, sunCos)).rgb * shadow;

    vec2 msUv = vec2(clamp((sunCos + 0.25) / 1.25, 0.0, 1.0), clamp(h / (R_ATMOS - R_PLANET), 0.0, 1.0));
    vec3 multiScatter = texture(uMultiScatterTex, msUv).rgb;

    vec3 singleScatter = (m.scatterR * phaseR + m.scatterM * phaseM) * sunTrans;
    vec3 totalScatter = singleScatter + (m.scatterR + m.scatterM) * multiScatter;

    vec3 stepTrans = exp(-m.extinction * dt);
    vec3 scatterInt = (totalScatter - totalScatter * stepTrans) / max(m.extinction, vec3(1e-6));
    lum += throughput * scatterInt;
    throughput *= stepTrans;
  }

  fragColor = vec4(lum * uSunRadiance, 1.0);
}
`;

/**
 * Shared GLSL snippet for 1-tap Hillaire Sky-View & Transmittance LUT sampling
 * used by the 3D Volumetric Cloud Raymarcher, Sky Dome, and Ocean Shader.
 */
export const HILLAIRE_SKY_LOOKUP_GLSL = /* glsl */ `
vec2 dirToSkyViewUv(vec3 dir) {
  vec3 d = normalize(dir);
  float az = atan(d.x, -d.z);
  float lat = asin(clamp(d.y, -1.0, 1.0));
  float u = az / (2.0 * 3.14159265359) + 0.5;
  float v = 0.5 + 0.5 * sign(lat) * sqrt(abs(lat) / (0.5 * 3.14159265359));
  return vec2(fract(u), clamp(v, 0.002, 0.998));
}

vec3 sampleHillaireTransmittance(sampler2D transTex, float altKm, float cosZenith) {
  float u = clamp((cosZenith + 0.25) / 1.25, 0.002, 0.998);
  float v = clamp(sqrt(max(altKm, 0.0) / 100.0), 0.002, 0.998);
  return texture(transTex, vec2(u, v)).rgb;
}

vec3 sampleHillaireSky(sampler2D skyViewTex, vec3 dir) {
  return texture(skyViewTex, dirToSkyViewUv(dir)).rgb;
}
`;

export class SkyAtmosphereGpuEngine {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly quadScene: THREE.Scene;
  private readonly quadCamera: THREE.OrthographicCamera;
  private readonly quadGeo: THREE.PlaneGeometry;
  private readonly quadMesh: THREE.Mesh;

  private readonly transMat: THREE.ShaderMaterial;
  private readonly msMat: THREE.ShaderMaterial;
  private readonly skyViewMat: THREE.ShaderMaterial;

  readonly transmittanceRT: THREE.WebGLRenderTarget;
  readonly multiScatterRT: THREE.WebGLRenderTarget;
  readonly skyViewRT: THREE.WebGLRenderTarget;

  private lastMediumKey = "";
  private lastSkyKey = "";
  readonly supported: boolean;

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const hasFloat = Boolean(
      renderer.capabilities.isWebGL2 &&
        (gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float")),
    );
    this.supported = hasFloat;
    const texType = hasFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;

    const makeRT = (w: number, h: number, wrapS: THREE.Wrapping = THREE.ClampToEdgeWrapping) =>
      new THREE.WebGLRenderTarget(w, h, {
        type: texType,
        format: THREE.RGBAFormat,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        wrapS,
        wrapT: THREE.ClampToEdgeWrapping,
        depthBuffer: false,
        stencilBuffer: false,
      });

    this.transmittanceRT = makeRT(256, 64);
    this.multiScatterRT = makeRT(32, 32);
    this.skyViewRT = makeRT(256, 128, THREE.RepeatWrapping);

    this.quadScene = new THREE.Scene();
    this.quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quadGeo = new THREE.PlaneGeometry(2, 2);

    const sharedMedium = {
      uRayleighScale: { value: 1.05 },
      uTurbidity: { value: 1.18 },
      uOzoneScale: { value: 1.35 },
      uMieG: { value: 0.81 },
      uGroundAlbedo: { value: 0.22 },
    };

    this.transMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: TRANSMITTANCE_LUT_FRAG,
      uniforms: { ...sharedMedium },
      depthTest: false,
      depthWrite: false,
    });

    this.msMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: MULTISCATTER_LUT_FRAG,
      uniforms: {
        ...sharedMedium,
        uTransmittanceTex: { value: this.transmittanceRT.texture },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.skyViewMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: SKY_VIEW_LUT_FRAG,
      uniforms: {
        ...sharedMedium,
        uTransmittanceTex: { value: this.transmittanceRT.texture },
        uMultiScatterTex: { value: this.multiScatterRT.texture },
        uSunDir: { value: new THREE.Vector3(0, 0.1, -1) },
        uSunRadiance: { value: 18.0 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.quadMesh = new THREE.Mesh(this.quadGeo, this.transMat);
    this.quadScene.add(this.quadMesh);
  }

  /**
   * Rebuilds atmosphere LUTs ONLY when parameters or solar clock change.
   * Returns `true` if any LUT was updated (so cloud envmap knows to refresh).
   */
  update(params: LeonidaOceanParams): boolean {
    const mediumKey = `${params.rayleighScale.toFixed(3)}|${params.aerosolTurbidity.toFixed(3)}|${params.ozoneConcentration.toFixed(3)}|${params.mieAnisotropy.toFixed(3)}|${params.groundAlbedo.toFixed(3)}`;
    const solar = evaluateSolarState(params);
    const skyKey = `${mediumKey}|${params.timeOfDayHours.toFixed(3)}|${params.sunAzimuthOffsetDeg}|${params.latitudeDeg.toFixed(1)}|${params.longitudeDeg.toFixed(1)}|${params.dayOfYear}`;

    if (skyKey === this.lastSkyKey) return false;

    const prevTarget = this.renderer.getRenderTarget();
    const prevAutoClear = this.renderer.autoClear;
    this.renderer.autoClear = false;

    const applyMedium = (mat: THREE.ShaderMaterial) => {
      mat.uniforms.uRayleighScale!.value = params.rayleighScale;
      mat.uniforms.uTurbidity!.value = params.aerosolTurbidity;
      mat.uniforms.uOzoneScale!.value = params.ozoneConcentration;
      mat.uniforms.uMieG!.value = params.mieAnisotropy;
      mat.uniforms.uGroundAlbedo!.value = params.groundAlbedo;
    };

    if (mediumKey !== this.lastMediumKey) {
      this.lastMediumKey = mediumKey;
      applyMedium(this.transMat);
      this.quadMesh.material = this.transMat;
      this.renderer.setRenderTarget(this.transmittanceRT);
      this.renderer.render(this.quadScene, this.quadCamera);

      applyMedium(this.msMat);
      this.quadMesh.material = this.msMat;
      this.renderer.setRenderTarget(this.multiScatterRT);
      this.renderer.render(this.quadScene, this.quadCamera);
    }

    this.lastSkyKey = skyKey;
    applyMedium(this.skyViewMat);
    this.skyViewMat.uniforms.uSunDir!.value.set(
      solar.sunDir[0],
      solar.sunDir[1],
      solar.sunDir[2],
    );
    this.skyViewMat.uniforms.uSunRadiance!.value = 18.5;
    this.quadMesh.material = this.skyViewMat;
    this.renderer.setRenderTarget(this.skyViewRT);
    this.renderer.render(this.quadScene, this.quadCamera);

    this.renderer.setRenderTarget(prevTarget);
    this.renderer.autoClear = prevAutoClear;
    return true;
  }

  dispose(): void {
    this.transmittanceRT.dispose();
    this.multiScatterRT.dispose();
    this.skyViewRT.dispose();
    this.quadGeo.dispose();
    this.transMat.dispose();
    this.msMat.dispose();
    this.skyViewMat.dispose();
  }
}
