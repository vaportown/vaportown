// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Pure deterministic 2D animated SVG water synthesizer distilled directly from
 * the 3D physical oceanography kernel (`water-physics.ts`).
 *
 * Observes the same `WaterLabParams`, spectral `WaveComponent[]` bank, Cox-Munk
 * slope statistics, rough-sea Fresnel curve, and skybox palette so designers can
 * compare 3D WebGL reference renders against hyper-performant 2D animated SVG
 * approximations and export standalone `.svg` assets.
 *
 * Zero DOM, zero Three.js — pure TypeScript testable in Node & PBT.
 */

import {
  coxMunkSlopeVariance,
  evaluateWaveFieldPoint,
  resolveSkyboxPalette,
  roughSeaFresnel,
  synthesizeWaveBank,
  type SkyboxPalette,
  type WaterLabParams,
  type WaveComponent,
} from "./water-physics.js";

export type SvgWaterTechniqueId =
  | "scanline-ribbons"
  | "hybrid-vector"
  | "cox-munk-glitter"
  | "fe-turbulence-optics"
  | "caustic-contours";

export interface SvgWaterTechniqueSpec {
  readonly badge: string;
  readonly summary: string;
  readonly perfProfile: string;
  readonly name: string;
  readonly id: SvgWaterTechniqueId;
}

export const SVG_WATER_TECHNIQUE_CATALOG: readonly SvgWaterTechniqueSpec[] = [
  {
    id: "hybrid-vector",
    name: "Hybrid Layered Vector",
    badge: "Recommended 2D",
    summary:
      "Perspective sky reflection gradient, 16 foreshortened Gerstner wave-slope ribbons, and Cox-Munk sun-column glitter facets.",
    perfProfile: "~38 nodes · pure GPU transform",
  },
  {
    id: "scanline-ribbons",
    name: "Fresnel Scanline Ribbons",
    badge: "Painter's Depth",
    summary:
      "Depth-sorted horizontal wave slices shaded analytically by rough-sea Fresnel and Beer-Lambert trough absorption.",
    perfProfile: "~24 paths · zero SVG filters",
  },
  {
    id: "fe-turbulence-optics",
    name: "feTurbulence Optical Graph",
    badge: "Declarative Filter",
    summary:
      "Dual-octave fractal noise + displacement + specular lighting reflecting the live skybox gradient with zero-JS SMIL animation.",
    perfProfile: "<3 KB markup · filter pass",
  },
  {
    id: "cox-munk-glitter",
    name: "Cox-Munk Glitter Stencil",
    badge: "Editorial Graphic",
    summary:
      "Distills the 3D Beckmann specular lobe into sparse perspective-foreshortened curved highlight strokes over a Fresnel backdrop.",
    perfProfile: "~34 strokes · razor vector",
  },
  {
    id: "caustic-contours",
    name: "Curvature & Caustic Contours",
    badge: "Oblique / Top-Down",
    summary:
      "Analytical wave-crest Jacobian foam arcs and Beer-Lambert refractive caustic interference ribbons.",
    perfProfile: "~30 paths · caustic focus",
  },
];

export interface SynthesizedWaterSvg {
  readonly technique: SvgWaterTechniqueId;
  readonly svgMarkup: string;
  readonly metrics: {
    readonly pathCount: number;
    readonly elementCount: number;
    readonly byteSize: number;
    readonly horizonY: number;
    readonly usesFilterGraph: boolean;
    readonly usesSmilAnimation: boolean;
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function r1(n: number): string {
  const v = Math.round(n * 10) / 10;
  return Object.is(v, -0) ? "0" : String(v);
}

function r2(n: number): string {
  const v = Math.round(n * 100) / 100;
  return Object.is(v, -0) ? "0" : String(v);
}

function parseHexRgb(hex: string): readonly [number, number, number] {
  const clean = hex.replace("#", "");
  const n = Number.parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixHex(aHex: string, bHex: string, t: number): string {
  const s = clamp(t, 0, 1);
  const a = parseHexRgb(aHex);
  const b = parseHexRgb(bHex);
  const r = Math.round(a[0] + (b[0] - a[0]) * s);
  const g = Math.round(a[1] + (b[1] - a[1]) * s);
  const bl = Math.round(a[2] + (b[2] - a[2]) * s);
  return `#${((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1)}`;
}

function hash1(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function buildSkyAndBackdropDefs(
  uid: string,
  palette: SkyboxPalette,
  horizonY: number,
  height: number,
  sunX: number,
  sunY: number,
): string {
  const horizonPct = ((horizonY / height) * 100).toFixed(1);
  const waterMid = mixHex(palette.deepWaterHex, palette.crestWaterHex, 0.45);
  const waterHorizon = mixHex(palette.horizonHex, palette.crestWaterHex, 0.34);

  return [
    `<linearGradient id="${uid}-sky" x1="0" y1="0" x2="0" y2="1">`,
    `<stop offset="0%" stop-color="${palette.zenithHex}"/>`,
    `<stop offset="56%" stop-color="${palette.midHex}"/>`,
    `<stop offset="100%" stop-color="${palette.horizonHex}"/>`,
    `</linearGradient>`,
    `<radialGradient id="${uid}-sun" cx="${r1(sunX)}" cy="${r1(sunY)}" r="150" gradientUnits="userSpaceOnUse">`,
    `<stop offset="0%" stop-color="${palette.sunHex}" stop-opacity="${r2(clamp(0.45 * palette.specularIntensity, 0.2, 0.92))}"/>`,
    `<stop offset="42%" stop-color="${palette.horizonHex}" stop-opacity="0.22"/>`,
    `<stop offset="100%" stop-color="${palette.horizonHex}" stop-opacity="0"/>`,
    `</radialGradient>`,
    `<linearGradient id="${uid}-sea" x1="0" y1="${horizonPct}%" x2="0" y2="100%">`,
    `<stop offset="0%" stop-color="${waterHorizon}"/>`,
    `<stop offset="22%" stop-color="${palette.crestWaterHex}"/>`,
    `<stop offset="62%" stop-color="${waterMid}"/>`,
    `<stop offset="100%" stop-color="${palette.deepWaterHex}"/>`,
    `</linearGradient>`,
    `<linearGradient id="${uid}-col" x1="0" y1="0" x2="0" y2="1">`,
    `<stop offset="0%" stop-color="${palette.sunHex}" stop-opacity="${r2(clamp(0.62 * palette.specularIntensity, 0.16, 0.88))}"/>`,
    `<stop offset="48%" stop-color="${palette.sunHex}" stop-opacity="${r2(clamp(0.24 * palette.specularIntensity, 0.08, 0.4))}"/>`,
    `<stop offset="100%" stop-color="${palette.sunHex}" stop-opacity="0"/>`,
    `</linearGradient>`,
    `<clipPath id="${uid}-water-clip"><rect x="0" y="${r1(horizonY)}" width="640" height="${r1(height - horizonY)}"/></clipPath>`,
  ].join("");
}

/**
 * Generates a single perspective wave-ribbon path across width [0..W] using the
 * shared 3D Gerstner spectral wave bank evaluated at depth zWorld and timeSec.
 */
function r0(n: number): string {
  const v = Math.round(n);
  return Object.is(v, -0) ? "0" : String(v);
}

function buildProjectedRibbonPath(
  width: number,
  baseY: number,
  thickness: number,
  zWorld: number,
  xSpan: number,
  ampPx: number,
  timeSec: number,
  bank: readonly WaveComponent[],
  samples = 14,
): string {
  const topPts: [number, number][] = [];
  const botPts: [number, number][] = [];

  for (let i = 0; i <= samples; i++) {
    const u = i / samples;
    const px = u * width;
    const xWorld = (u - 0.5) * xSpan;
    const sample = evaluateWaveFieldPoint(xWorld, zWorld, timeSec, bank);
    const yOff = clamp(sample.y * ampPx, -thickness * 1.4, thickness * 1.4);
    const slopeSkew = clamp(sample.nz * 0.5 + 0.5, 0.25, 1.35);
    topPts.push([px, baseY - yOff]);
    botPts.push([px, baseY - yOff + thickness * (0.62 + 0.48 * slopeSkew)]);
  }

  const segs: string[] = [`M${r0(topPts[0]![0])} ${r0(topPts[0]![1])}`];
  for (let i = 1; i < topPts.length; i++) {
    const prev = topPts[i - 1]!;
    const curr = topPts[i]!;
    const mx = (prev[0] + curr[0]) * 0.5;
    const my = (prev[1] + curr[1]) * 0.5;
    segs.push(`Q${r0(prev[0])} ${r0(prev[1])} ${r0(mx)} ${r0(my)}`);
  }
  const lastTop = topPts[topPts.length - 1]!;
  segs.push(`L${r0(lastTop[0])} ${r0(lastTop[1])}`);

  for (let i = botPts.length - 1; i >= 0; i--) {
    const curr = botPts[i]!;
    if (i === botPts.length - 1) {
      segs.push(`L${r0(curr[0])} ${r0(curr[1])}`);
    } else {
      const next = botPts[i + 1]!;
      const mx = (next[0] + curr[0]) * 0.5;
      const my = (next[1] + curr[1]) * 0.5;
      segs.push(`Q${r0(next[0])} ${r0(next[1])} ${r0(mx)} ${r0(my)}`);
    }
  }
  const firstBot = botPts[0]!;
  segs.push(`L${r0(firstBot[0])} ${r0(firstBot[1])}Z`);
  return segs.join("");
}

/**
 * Generates an animated standalone 2D SVG distilled from the exact 3D water state.
 */
export function synthesizeWaterSvg(
  params: WaterLabParams,
  technique: SvgWaterTechniqueId,
  timeSec: number,
  options?: {
    readonly width?: number;
    readonly height?: number;
    readonly uid?: string;
    readonly bank?: readonly WaveComponent[];
    readonly smil?: boolean;
  },
): SynthesizedWaterSvg {
  const width = options?.width ?? 640;
  const height = options?.height ?? 360;
  const uid = (options?.uid ?? "vw").replace(/[^a-zA-Z0-9_-]/g, "");
  const smil = options?.smil ?? true;
  const palette = resolveSkyboxPalette(params.skybox, params.clockHour);
  const bank = (options?.bank ?? synthesizeWaveBank(params)).slice(0, 10);
  const cm = coxMunkSlopeVariance(params.windSpeedMps, 0.55 + params.turbulence * 0.7);
  const sigma = Math.sqrt(cm.sigma2);

  // Camera pitch maps smoothly to horizon line: grazing 8 deg -> horizon near 44%, steeper 72 deg -> top-down 10%
  const pitchNorm = clamp((params.cameraPitchDeg - 6) / 76, 0, 1);
  const horizonY = height * (0.44 - pitchNorm * 0.34);
  const waterHeight = height - horizonY;
  const sunX = width * clamp(0.5 + palette.sunAzimuthDeg / 95, 0.16, 0.84);
  const sunY = clamp(
    horizonY - (palette.sunElevationDeg / 65) * Math.max(horizonY, 70),
    18,
    Math.max(horizonY - 4, 24),
  );

  const baseDefs = buildSkyAndBackdropDefs(uid, palette, horizonY, height, sunX, sunY);
  const parts: string[] = [];
  let pathCount = 0;
  let elementCount = 0;
  let usesFilterGraph = false;
  let usesSmilAnimation = false;

  // 1. Sky + Sun glow + Base Fresnel ocean plane (shared across perspective modes)
  parts.push(`<rect width="${width}" height="${r1(horizonY + 1)}" fill="url(#${uid}-sky)"/>`);
  parts.push(`<rect width="${width}" height="${r1(horizonY + 1)}" fill="url(#${uid}-sun)"/>`);
  if (palette.sunElevationDeg > 1.5 && horizonY > 42) {
    const sunR = palette.id === "studio-chrome" ? 26 : 11;
    if (palette.id === "studio-chrome") {
      // Studio softbox overhead reflection strip
      parts.push(
        `<rect x="${r1(width * 0.14)}" y="${r1(horizonY * 0.24)}" width="${r1(width * 0.72)}" height="${r1(Math.max(8, horizonY * 0.14))}" rx="4" fill="#ffffff" opacity="0.86"/>`,
      );
      elementCount += 1;
    } else {
      parts.push(
        `<circle cx="${r1(sunX)}" cy="${r1(sunY)}" r="${sunR}" fill="${palette.sunHex}" opacity="0.92"/>`,
      );
      elementCount += 1;
    }
  }
  parts.push(`<rect x="0" y="${r1(horizonY)}" width="${width}" height="${r1(waterHeight)}" fill="url(#${uid}-sea)"/>`);
  elementCount += 3;

  if (technique === "fe-turbulence-optics") {
    usesFilterGraph = true;
    const baseFreqX = clamp(0.012 + params.turbulence * 0.018 + params.capillaryBoost * 0.008, 0.008, 0.055);
    const baseFreqY = clamp(baseFreqX * (3.2 + (1 - pitchNorm) * 2.6), 0.03, 0.24);
    const dispScale = clamp(4 + params.turbulence * 12 + params.windSpeedMps * 0.7, 3, 28);
    const driftDur = clamp(9.5 - params.windSpeedMps * 0.26, 2.4, 9.5);
    const bfShift = baseFreqY * 1.18;

    const filterDef = [
      `<filter id="${uid}-water-fx" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB">`,
      `<feTurbulence type="fractalNoise" baseFrequency="${baseFreqX.toFixed(4)} ${baseFreqY.toFixed(4)}" numOctaves="3" seed="7" result="noise">`,
      smil
        ? `<animate attributeName="baseFrequency" dur="${driftDur.toFixed(1)}s" repeatCount="indefinite" values="${baseFreqX.toFixed(4)} ${baseFreqY.toFixed(4)};${(baseFreqX * 1.12).toFixed(4)} ${bfShift.toFixed(4)};${baseFreqX.toFixed(4)} ${baseFreqY.toFixed(4)}"/>`
        : "",
      `</feTurbulence>`,
      `<feDisplacementMap in="SourceGraphic" in2="noise" scale="${r1(dispScale)}" xChannelSelector="R" yChannelSelector="G" result="displaced"/>`,
      `<feSpecularLighting in="noise" surfaceScale="${r1(2 + params.turbulence * 3.5)}" specularConstant="${r2(0.55 * palette.specularIntensity)}" specularExponent="${Math.round(clamp(28 - sigma * 48, 8, 32))}" lighting-color="${palette.sunHex}" result="spec">`,
      `<feDistantLight azimuth="${Math.round(90 + palette.sunAzimuthDeg)}" elevation="${Math.round(clamp(palette.sunElevationDeg + 14, 12, 72))}"/>`,
      `</feSpecularLighting>`,
      `<feComposite in="spec" in2="SourceAlpha" operator="in" result="specMask"/>`,
      `<feBlend in="displaced" in2="specMask" mode="screen"/>`,
      `</filter>`,
    ].join("");
    usesSmilAnimation = smil;

    const reflGroup: string[] = [];
    reflGroup.push(`<g clip-path="url(#${uid}-water-clip)" filter="url(#${uid}-water-fx)">`);
    // Mirrored sky reflection bands + sun glitter column distorted by feDisplacementMap
    reflGroup.push(`<rect x="-24" y="${r1(horizonY)}" width="${width + 48}" height="${r1(waterHeight)}" fill="url(#${uid}-sea)"/>`);
    const colW = clamp(42 + sigma * 380, 44, 190);
    reflGroup.push(
      `<polygon points="${r1(sunX - colW * 0.22)},${r1(horizonY)} ${r1(sunX + colW * 0.22)},${r1(horizonY)} ${r1(sunX + colW * 0.92)},${height} ${r1(sunX - colW * 0.92)},${height}" fill="url(#${uid}-col)"/>`,
    );
    // Horizontal Fresnel trough stripes that break into convincing ripples under displacement
    const stripeCount = 12;
    for (let i = 0; i < stripeCount; i++) {
      const f = (i + 0.5) / stripeCount;
      const y = horizonY + Math.pow(f, 1.85) * waterHeight;
      const h = 1.4 + f * 9.5;
      const fill = i % 2 === 0 ? palette.horizonHex : palette.deepWaterHex;
      const op = i % 2 === 0 ? 0.16 + (1 - f) * 0.22 : 0.22 + f * 0.18;
      reflGroup.push(`<rect x="-24" y="${r1(y)}" width="${width + 48}" height="${r1(h)}" fill="${fill}" opacity="${r2(op)}"/>`);
      elementCount += 1;
    }
    reflGroup.push(`</g>`);
    elementCount += 4;

    const svgMarkup = [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="2D SVG feTurbulence optical water synthesis">`,
      `<defs>${baseDefs}${filterDef}</defs>`,
      ...parts,
      ...reflGroup,
      `</svg>`,
    ].join("");

    return {
      technique,
      svgMarkup,
      metrics: {
        pathCount,
        elementCount,
        byteSize: svgMarkup.length,
        horizonY: Math.round(horizonY),
        usesFilterGraph,
        usesSmilAnimation,
      },
    };
  }

  if (technique === "cox-munk-glitter") {
    const colSpread = clamp(24 + sigma * 420, 26, 210);
    const facetCount = Math.round(clamp(28 + params.turbulence * 22, 24, 52));
    const waterNodes: string[] = [];

    // Subtle soft sun-column underlay
    waterNodes.push(
      `<polygon points="${r1(sunX - colSpread * 0.22)},${r1(horizonY)} ${r1(sunX + colSpread * 0.22)},${r1(horizonY)} ${r1(sunX + colSpread)},${height} ${r1(sunX - colSpread)},${height}" fill="url(#${uid}-col)" opacity="0.58"/>`,
    );
    elementCount += 1;

    // 10 crisp dark Fresnel horizon troughs
    for (let i = 0; i < 10; i++) {
      const f = (i + 0.6) / 10;
      const y = horizonY + Math.pow(f, 1.95) * waterHeight;
      const d = buildProjectedRibbonPath(
        width,
        y,
        1.1 + f * 4.4,
        18 + (1 - f) * 140,
        24 + (1 - f) * 65,
        1.2 + f * 4.2,
        timeSec,
        bank,
        16,
      );
      waterNodes.push(
        `<path d="${d}" fill="${palette.deepWaterHex}" opacity="${r2(0.16 + f * 0.3)}"/>`,
      );
      pathCount += 1;
      elementCount += 1;
    }

    // Cox-Munk Beckmann perspective glitter facets
    const driftPx = 12 + params.windSpeedMps * 1.4;
    for (let i = 0; i < facetCount; i++) {
      const h1 = hash1(i * 3.17 + 1.3);
      const h2 = hash1(i * 7.91 + 4.7);
      const h3 = hash1(i * 11.43 + 9.2);
      const f = Math.pow(h1, 1.55); // denser near horizon
      const y = horizonY + 2 + f * (waterHeight - 8);
      // Gaussian-like lateral offset around sun column width scaled by perspective depth
      const gauss = (hash1(i * 5.3) + hash1(i * 9.7) + hash1(i * 13.1)) / 3 - 0.5;
      const lateral = gauss * colSpread * (0.45 + 1.55 * f);
      const phaseDrift = Math.sin(timeSec * (1.2 + h2 * 1.8) + h3 * 6.28) * (4 + f * 12);
      const cx = sunX + lateral + phaseDrift;
      const halfW = (4 + f * 24) * (0.55 + 0.7 * h2);
      const strokeW = 0.8 + f * 2.6;
      const shimmer = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(timeSec * (2.4 + h3 * 2.8) + i * 1.7), 2);
      const op = clamp((0.28 + (1 - Math.abs(gauss) * 1.6) * 0.72) * shimmer * palette.specularIntensity, 0.08, 0.98);
      const lift = (0.6 + f * 2.2) * (h2 - 0.5);
      const d = `M ${r1(cx - halfW)} ${r1(y)} Q ${r1(cx)} ${r1(y - lift)} ${r1(cx + halfW)} ${r1(y)}`;
      const anim = smil
        ? `<animateTransform attributeName="transform" type="translate" dur="${(2.6 + h2 * 2.8).toFixed(1)}s" repeatCount="indefinite" values="0 0;${r1(driftPx * (0.3 + f * 0.7))} 0;0 0"/>`
        : "";
      waterNodes.push(
        `<path d="${d}" fill="none" stroke="${palette.sunHex}" stroke-width="${r2(strokeW)}" stroke-linecap="round" opacity="${r2(op)}">${anim}</path>`,
      );
      pathCount += 1;
      elementCount += 1;
    }
    usesSmilAnimation = smil;

    const svgMarkup = [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="2D SVG Cox-Munk glitter stencil water synthesis">`,
      `<defs>${baseDefs}</defs>`,
      ...parts,
      `<g clip-path="url(#${uid}-water-clip)">${waterNodes.join("")}</g>`,
      `</svg>`,
    ].join("");

    return {
      technique,
      svgMarkup,
      metrics: {
        pathCount,
        elementCount,
        byteSize: svgMarkup.length,
        horizonY: Math.round(horizonY),
        usesFilterGraph,
        usesSmilAnimation,
      },
    };
  }

  if (technique === "caustic-contours") {
    // Oblique / shallow-water Beer-Lambert caustic ribbons + Jacobian crest arcs
    const rows = 16;
    const nodes: string[] = [];
    const causticTint = mixHex(palette.crestWaterHex, palette.sunHex, 0.58);
    const depthAtten = Math.exp(-0.045 * clamp(params.depthMeters, 1, 45) * params.turbidity);

    for (let i = 0; i < rows; i++) {
      const f = (i + 0.5) / rows;
      const y = horizonY + Math.pow(f, 1.55) * waterHeight;
      const zWorld = 12 + (1 - f) * 75;
      const xSpan = 28 + (1 - f) * 52;
      const d = buildProjectedRibbonPath(
        width,
        y,
        1.6 + f * 5.2,
        zWorld,
        xSpan,
        2.5 + f * 8.5,
        timeSec * 0.9,
        bank,
        24,
      );
      const isCaustic = i % 2 === 0;
      const fill = isCaustic ? causticTint : palette.foamHex;
      const op = isCaustic
        ? clamp(0.18 + depthAtten * 0.42 + f * 0.14, 0.1, 0.72)
        : clamp(0.12 + params.turbulence * 0.28 * f, 0.08, 0.62);
      nodes.push(`<path d="${d}" fill="${fill}" opacity="${r2(op)}"/>`);
      pathCount += 1;
      elementCount += 1;
    }

    // Refractive caustic bright filament loops in the foreground
    for (let j = 0; j < 14; j++) {
      const u = (j + 0.5) / 14;
      const f = 0.25 + 0.72 * hash1(j * 4.31);
      const cx = u * width + Math.sin(timeSec * 1.1 + j) * 14;
      const cy = horizonY + f * waterHeight;
      const rx = 18 + f * 48;
      const ry = 2.2 + f * 7.5;
      const d = `M ${r1(cx - rx)} ${r1(cy)} Q ${r1(cx - rx * 0.35)} ${r1(cy - ry)} ${r1(cx)} ${r1(cy)} T ${r1(cx + rx)} ${r1(cy)}`;
      nodes.push(
        `<path d="${d}" fill="none" stroke="${palette.sunHex}" stroke-width="${r2(0.8 + f * 1.5)}" stroke-linecap="round" opacity="${r2(clamp(0.2 + depthAtten * 0.5, 0.12, 0.75))}"/>`,
      );
      pathCount += 1;
      elementCount += 1;
    }

    const svgMarkup = [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="2D SVG analytical caustic and wave curvature water synthesis">`,
      `<defs>${baseDefs}</defs>`,
      ...parts,
      `<g clip-path="url(#${uid}-water-clip)">${nodes.join("")}</g>`,
      `</svg>`,
    ].join("");

    return {
      technique,
      svgMarkup,
      metrics: {
        pathCount,
        elementCount,
        byteSize: svgMarkup.length,
        horizonY: Math.round(horizonY),
        usesFilterGraph,
        usesSmilAnimation,
      },
    };
  }

  // `scanline-ribbons` or `hybrid-vector` (Recommended production 2D target)
  const isHybrid = technique === "hybrid-vector";
  const ribbonCount = isHybrid ? 16 : 22;
  const nodes: string[] = [];

  if (isHybrid) {
    const colW = clamp(32 + sigma * 380, 34, 195);
    nodes.push(
      `<polygon points="${r1(sunX - colW * 0.2)},${r1(horizonY)} ${r1(sunX + colW * 0.2)},${r1(horizonY)} ${r1(sunX + colW * 0.95)},${height} ${r1(sunX - colW * 0.95)},${height}" fill="url(#${uid}-col)" opacity="0.64"/>`,
    );
    elementCount += 1;
  }

  for (let i = 0; i < ribbonCount; i++) {
    const f = (i + 0.5) / ribbonCount;
    const persp = Math.pow(f, 1.92);
    const y = horizonY + persp * waterHeight;
    const zWorld = 10 + (1 - f) * 140;
    const xSpan = 22 + (1 - f) * 95;
    const thickness = 1.4 + persp * (isHybrid ? 11.5 : 13.5);
    const ampPx = 1.1 + persp * (5.2 + params.turbulence * 5.6);

    // Physical Fresnel grazing angle varies from grazing near horizon (cosTheta ~ 0.06) to foreground
    const cosTheta = clamp(0.06 + persp * Math.sin(clamp(params.cameraPitchDeg, 8, 80) * Math.PI / 180) * 0.85, 0.04, 0.95);
    const fres = roughSeaFresnel(cosTheta, sigma);
    const skyMixColor = mixHex(palette.horizonHex, palette.midHex, persp * 0.55);
    const bodyColor = mixHex(palette.crestWaterHex, palette.deepWaterHex, 0.3 + persp * 0.65);
    // Alternate sky-facing backslope (high Fresnel reflection) vs steep front-trough (water body)
    const isSkyFacet = i % 2 === 0;
    const fill = isSkyFacet
      ? mixHex(bodyColor, skyMixColor, clamp(fres * 1.15, 0.18, 0.92))
      : mixHex(bodyColor, palette.deepWaterHex, 0.42);
    const op = isSkyFacet ? clamp(0.32 + fres * 0.55, 0.24, 0.84) : clamp(0.28 + persp * 0.45, 0.2, 0.72);

    const d = buildProjectedRibbonPath(
      width,
      y,
      thickness,
      zWorld,
      xSpan,
      ampPx,
      timeSec,
      bank,
      isHybrid ? 14 : 16,
    );

    const shiftX = (i % 2 === 0 ? 1 : -1) * (4 + persp * 14);
    const dur = clamp(5.8 - params.windSpeedMps * 0.14 + (i % 4) * 0.65, 2.2, 7.5);
    const anim =
      smil && isHybrid && i % 2 === 0
        ? `<animateTransform attributeName="transform" type="translate" dur="${dur.toFixed(1)}s" repeatCount="indefinite" values="0 0;${r1(shiftX)} 0;0 0"/>`
        : "";
    nodes.push(`<path d="${d}" fill="${fill}" opacity="${r2(op)}">${anim}</path>`);
    pathCount += 1;
    elementCount += 1;
  }

  if (isHybrid) {
    usesSmilAnimation = smil;
    // Overlay Cox-Munk perspective specular glitter dashes along the sun/moon path
    const glintCount = 22;
    const colSpread = clamp(24 + sigma * 380, 26, 195);
    for (let j = 0; j < glintCount; j++) {
      const f = Math.pow((j + 0.5) / glintCount, 1.5);
      const y = horizonY + 3 + f * (waterHeight - 10);
      const gauss = (hash1(j * 6.13) + hash1(j * 11.71)) / 2 - 0.5;
      const sway = Math.sin(timeSec * (1.8 + hash1(j * 2.9) * 1.6) + j * 2.1) * (3 + f * 10);
      const cx = sunX + gauss * colSpread * (0.4 + 1.45 * f) + sway;
      const rx = (5 + f * 22) * (0.6 + 0.6 * hash1(j * 8.3));
      const ry = 0.7 + f * 1.8;
      const pulse = 0.5 + 0.5 * Math.sin(timeSec * (2.6 + hash1(j * 3.7) * 2.2) + j);
      const op = clamp((0.28 + pulse * 0.62) * palette.specularIntensity * (1 - Math.abs(gauss) * 1.1), 0.1, 0.94);
      nodes.push(
        `<ellipse cx="${r1(cx)}" cy="${r1(y)}" rx="${r1(rx)}" ry="${r2(ry)}" fill="${palette.sunHex}" opacity="${r2(op)}"/>`,
      );
      elementCount += 1;
    }

    // High-turbulence whitecap foam flecks on steepest crests
    if (params.turbulence > 0.65) {
      const foamCount = Math.round((params.turbulence - 0.65) * 14);
      for (let k = 0; k < foamCount; k++) {
        const f = 0.25 + 0.7 * hash1(k * 9.17 + 2.4);
        const cx = width * (0.1 + 0.8 * hash1(k * 5.73 + 0.9));
        const cy = horizonY + f * waterHeight;
        const w = 8 + f * 26;
        const d = `M ${r1(cx - w * 0.5)} ${r1(cy)} Q ${r1(cx)} ${r1(cy - 1.8 - f * 2.5)} ${r1(cx + w * 0.5)} ${r1(cy)}`;
        nodes.push(
          `<path d="${d}" fill="none" stroke="${palette.foamHex}" stroke-width="${r2(1.0 + f * 1.6)}" stroke-linecap="round" opacity="${r2(clamp((params.turbulence - 0.6) * 0.85, 0.15, 0.72))}"/>`,
        );
        pathCount += 1;
        elementCount += 1;
      }
    }
  }

  const svgMarkup = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="2D SVG ${technique} water synthesis">`,
    `<defs>${baseDefs}</defs>`,
    ...parts,
    `<g clip-path="url(#${uid}-water-clip)">${nodes.join("")}</g>`,
    `</svg>`,
  ].join("");

  return {
    technique,
    svgMarkup,
    metrics: {
      pathCount,
      elementCount,
      byteSize: svgMarkup.length,
      horizonY: Math.round(horizonY),
      usesFilterGraph,
      usesSmilAnimation,
    },
  };
}
