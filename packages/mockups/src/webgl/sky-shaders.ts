/**
 * GLSL for compositing the WebGL 2 volumetric cloud sky backdrop and the
 * celestial star field (occluded by real 3D cloud transmittance).
 */

export const VOLUMETRIC_SKY_QUAD_VERT = /* glsl */ `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.9999, 1.0);
}
`;

export const VOLUMETRIC_SKY_QUAD_FRAG = /* glsl */ `
uniform sampler2D uCloudSkyTex;
uniform float uHasCloudTex;
uniform vec3 uFallbackZenith;
uniform vec3 uFallbackHorizon;

varying vec2 vUv;

void main() {
  if (uHasCloudTex > 0.5) {
    vec3 col = texture2D(uCloudSkyTex, vUv).rgb;
    gl_FragColor = vec4(col, 1.0);
  } else {
    float t = clamp(vUv.y, 0.0, 1.0);
    vec3 col = mix(uFallbackHorizon, uFallbackZenith, smoothstep(0.0, 0.85, t));
    col = pow(clamp(col / (col + 0.35), 0.0, 1.0), vec3(0.48));
    gl_FragColor = vec4(col, 1.0);
  }
}
`;

/**
 * Stars are points on the celestial sphere: one vertex per star, positioned by
 * uCelToWorld and attenuated in the fragment shader by the volumetric cloud
 * transmittance channel (uCloudSkyTex.a) so stars shine strictly through clear
 * gaps in the 3D clouds.
 */
export const STAR_VERT = /* glsl */ `
attribute vec3 aStar; // (magnitude, twinkle phase, twinkle rate)
attribute vec3 aTint;

uniform mat3 uCelToWorld;
uniform vec3 uMoonDir;
uniform float uNight;
uniform float uDarkClarity;
uniform float uTime;
uniform float uPixelScale;
uniform float uMagLimit;

varying vec3 vColor;
varying float vCore;
varying vec2 vScreenUv;

void main() {
  vec3 dir = uCelToWorld * position;
  float mag = aStar.x;

  float alt = dir.y;
  float airmass = 1.0 / (max(alt, 0.0) + 0.06);
  float seenMag = mag + 0.085 * min(airmass, 12.0) - 0.085;
  float skyLimit = mix(2.4, uMagLimit, uDarkClarity) - 0.4 * (1.0 - uNight);
  float visible = smoothstep(0.0, 1.1, skyLimit - seenMag) * smoothstep(0.004, 0.06, alt) * uNight;

  // The Moon's disk and glare hide stars right behind it.
  float moonSep = acos(clamp(dot(dir, normalize(uMoonDir)), -1.0, 1.0));
  visible *= smoothstep(0.015, 0.055, moonSep);

  float scint = clamp(airmass * 0.035, 0.03, 0.34);
  float twinkle = 1.0 + scint * sin(uTime * aStar.z + aStar.y) * sin(uTime * aStar.z * 0.63 + aStar.y * 1.7);

  float flux = pow(2.512, (5.4 - seenMag) * 0.44);
  float size = clamp(0.95 + 0.42 * (4.6 - seenMag), 0.95, 3.6);
  float intensity = clamp(flux, 0.0, 3.2) * visible * twinkle;

  vec3 tint = mix(aTint, aTint * vec3(1.0, 0.80, 0.58), clamp(airmass * 0.05, 0.0, 0.6));
  vColor = tint * intensity;
  vCore = size;

  vec4 mv = viewMatrix * vec4(cameraPosition + dir * 1300.0, 1.0);
  gl_Position = projectionMatrix * mv;
  vScreenUv = gl_Position.xy / max(gl_Position.w, 1e-5) * 0.5 + 0.5;
  gl_PointSize = intensity > 0.004 ? (size * 2.0 + 1.0) * uPixelScale : 0.0;
  if (intensity <= 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

export const STAR_FRAG = /* glsl */ `
uniform sampler2D uCloudSkyTex;
uniform float uHasCloudTex;

varying vec3 vColor;
varying float vCore;
varying vec2 vScreenUv;

void main() {
  vec2 d = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(d, d);
  float sigma = 0.30 + 0.05 * vCore;
  float core = exp(-r2 / (sigma * sigma));
  float skirt = exp(-r2 * 3.0) * 0.07 * smoothstep(1.6, 3.2, vCore);
  float a = (core + skirt) * (1.0 - smoothstep(0.82, 1.0, r2));
  if (a < 0.003) discard;

  float cloudTransmittance = 1.0;
  if (uHasCloudTex > 0.5) {
    cloudTransmittance = texture2D(uCloudSkyTex, clamp(vScreenUv, 0.0, 1.0)).a;
  }
  float finalAlpha = a * cloudTransmittance;
  if (finalAlpha < 0.003) discard;
  gl_FragColor = vec4(vColor * finalAlpha, 1.0);
}
`;
