// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Pure zero-dependency CSS multi-theme color resolver, WCAG 2.1 contrast
 * calculator, and APCA W3 0.0.98G-4g perceptual lightness contrast engine.
 *
 * Evaluates `:root`, `:root[data-theme]`, `:root[data-theme][data-palette="..."]`,
 * and scoped token blocks using `var()`, `light-dark()`, and `color-mix(in srgb, ...)`.
 */

export type Rgb = readonly [number, number, number];
export type Rgba = readonly [number, number, number, number];
export type ThemePolarity = "light" | "dark";

export interface TokenPairSpec {
  readonly label: string;
  readonly fg: string;
  readonly bg: string;
  readonly minWcag?: number;
  readonly minApca?: number;
}

export interface HardcodedLiteralFinding {
  readonly line: number;
  readonly property: string;
  readonly value: string;
  readonly context: string;
  readonly suggestion: string;
}

export interface EvaluatedContrastRow {
  readonly palette: string;
  readonly polarity: ThemePolarity;
  readonly label: string;
  readonly fgToken: string;
  readonly bgToken: string;
  readonly fgHex: string;
  readonly bgHex: string;
  readonly wcagRatio: number;
  readonly wcagGrade: "AAA" | "AA" | "AA-large" | "Fail";
  readonly apcaLc: number;
  readonly apcaAbs: number;
  readonly apcaPolarity: "BoW" | "WoB" | "None";
  readonly apcaTier:
    | "Preferred body"
    | "Body text"
    | "Large / bold"
    | "UI / non-text"
    | "Low"
    | "Invisible";
  readonly deltaRgb: number;
  readonly invisibleDeltaTrap: boolean;
  readonly passesWcag: boolean;
  readonly passesApca: boolean;
  readonly passes: boolean;
  readonly error?: string;
}

export interface ThemeAuditResult {
  readonly palettes: readonly string[];
  readonly polarities: readonly ThemePolarity[];
  readonly rows: readonly EvaluatedContrastRow[];
  readonly totalChecks: number;
  readonly passingChecks: number;
  readonly failingChecks: number;
  readonly wcagFailures: number;
  readonly apcaFailures: number;
  readonly invisibleTrapCount: number;
  readonly worstWcag: EvaluatedContrastRow | null;
  readonly worstApca: EvaluatedContrastRow | null;
  readonly literalFindings: readonly HardcodedLiteralFinding[];
  readonly parseErrors: readonly string[];
}

export interface ThemeContrastPreset {
  readonly id: string;
  readonly label: string;
  readonly summary: string;
  readonly css: string;
  readonly snippet: string;
  readonly pairs: readonly TokenPairSpec[];
}

export function clampByte(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(255, v));
}

export function rgbToHex(rgb: Rgb): string {
  const toHex = (c: number) =>
    Math.round(clampByte(c)).toString(16).padStart(2, "0");
  return `#${toHex(rgb[0])}${toHex(rgb[1])}${toHex(rgb[2])}`;
}

export function parseHexColor(hex: string): Rgba | null {
  const clean = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]+$/.test(clean)) return null;
  if (clean.length === 3) {
    const r = Number.parseInt(clean[0]! + clean[0]!, 16);
    const g = Number.parseInt(clean[1]! + clean[1]!, 16);
    const b = Number.parseInt(clean[2]! + clean[2]!, 16);
    return [r, g, b, 1];
  }
  if (clean.length === 4) {
    const r = Number.parseInt(clean[0]! + clean[0]!, 16);
    const g = Number.parseInt(clean[1]! + clean[1]!, 16);
    const b = Number.parseInt(clean[2]! + clean[2]!, 16);
    const a = Number.parseInt(clean[3]! + clean[3]!, 16) / 255;
    return [r, g, b, a];
  }
  if (clean.length === 6) {
    return [
      Number.parseInt(clean.slice(0, 2), 16),
      Number.parseInt(clean.slice(2, 4), 16),
      Number.parseInt(clean.slice(4, 6), 16),
      1,
    ];
  }
  if (clean.length === 8) {
    return [
      Number.parseInt(clean.slice(0, 2), 16),
      Number.parseInt(clean.slice(2, 4), 16),
      Number.parseInt(clean.slice(4, 6), 16),
      Number.parseInt(clean.slice(6, 8), 16) / 255,
    ];
  }
  return null;
}

/** A single swatch has no underlying surface on which to composite alpha. */
export function parseSwatch(value: string): Rgb | null {
  const hex = value.trim().replace(/^#/, "");
  if (hex.length !== 3 && hex.length !== 6) return null;
  const color = parseHexColor(value);
  return color ? [color[0], color[1], color[2]] : null;
}

// A rounded result must stay on the same side of each cutoff as the measurement.
function readout(value: number, digits: number, cutoffs: readonly number[]): string {
  for (let n = digits; n <= 6; n++) {
    const rounded = value.toFixed(n);
    if (cutoffs.every((limit) => (Number(rounded) >= limit) === (value >= limit))) return rounded;
  }
  return String(value);
}

export function formatWcagRatio(ratio: number): string {
  return readout(ratio, 2, [3, 4.5, 7]);
}

export function formatApcaMagnitude(lc: number): string {
  return readout(Math.abs(lc), 1, [45, 60, 75]);
}

export function formatLc(lc: number): string {
  if (Math.abs(lc) < 0.05) return "0.0 Lc";
  const sign = lc > 0 ? "+" : "-";
  return `${sign}${formatApcaMagnitude(lc)} Lc`;
}

export const COLOR_PAIR_PRESETS = [
  { name: "Teal on white", text: "#01819b", background: "#ffffff" },
  { name: "One step lighter", text: "#01829b", background: "#ffffff" },
  { name: "Gray on black", text: "#888888", background: "#000000" },
] as const;

export function compositeOver(fg: Rgba, bg: Rgb): Rgb {
  const a = Math.max(0, Math.min(1, fg[3]));
  return [
    clampByte(fg[0] * a + bg[0] * (1 - a)),
    clampByte(fg[1] * a + bg[1] * (1 - a)),
    clampByte(fg[2] * a + bg[2] * (1 - a)),
  ];
}

export function relativeLuminanceWcag(rgb: Rgb): number {
  const lin = (c: number) => {
    const u = clampByte(c) / 255;
    return u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
}

export function wcagContrastRatio(fg: Rgb, bg: Rgb): number {
  const l1 = relativeLuminanceWcag(fg);
  const l2 = relativeLuminanceWcag(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export function wcagGradeForRatio(ratio: number): "AAA" | "AA" | "AA-large" | "Fail" {
  if (ratio >= 7.0) return "AAA";
  if (ratio >= 4.5) return "AA";
  if (ratio >= 3.0) return "AA-large";
  return "Fail";
}

/**
 * APCA W3 0.0.98G-4g perceptual lightness contrast (Lc).
 *
 * Returns a signed Lc value in approximately [-108, +106]:
 * - Positive Lc: dark text on light background (BoW polarity)
 * - Negative Lc: light text on dark background (WoB polarity)
 * - 0: below deltaYmin or low-contrast clip floor
 */
export function apcaContrastLc(txt: Rgb, bg: Rgb): number {
  const mainTRC = 2.4;
  const sRco = 0.2126729;
  const sGco = 0.7151522;
  const sBco = 0.072175;

  const blkThrs = 0.022;
  const blkClmp = 1.414;
  const deltaYmin = 0.0005;

  const normBG = 0.56;
  const normTXT = 0.57;
  const revBG = 0.65;
  const revTXT = 0.62;

  const scaleBoW = 1.14;
  const scaleWoB = 1.14;
  const loBoWoffset = 0.027;
  const loWoBoffset = 0.027;
  const loClip = 0.1;

  const srgbToY = (rgb: Rgb): number =>
    sRco * (clampByte(rgb[0]) / 255) ** mainTRC +
    sGco * (clampByte(rgb[1]) / 255) ** mainTRC +
    sBco * (clampByte(rgb[2]) / 255) ** mainTRC;

  let yTxt = srgbToY(txt);
  let yBg = srgbToY(bg);

  if (yTxt < blkThrs) {
    yTxt += (blkThrs - yTxt) ** blkClmp;
  }
  if (yBg < blkThrs) {
    yBg += (blkThrs - yBg) ** blkClmp;
  }

  if (Math.abs(yBg - yTxt) < deltaYmin) {
    return 0;
  }

  if (yBg > yTxt) {
    const sapc = (yBg ** normBG - yTxt ** normTXT) * scaleBoW;
    return sapc < loClip ? 0 : (sapc - loBoWoffset) * 100;
  }

  const sapc = (yBg ** revBG - yTxt ** revTXT) * scaleWoB;
  return sapc > -loClip ? 0 : (sapc + loWoBoffset) * 100;
}

export function apcaTierForLc(
  lc: number,
): "Preferred body" | "Body text" | "Large / bold" | "UI / non-text" | "Low" | "Invisible" {
  const abs = Math.abs(lc);
  if (abs >= 75) return "Preferred body";
  if (abs >= 60) return "Body text";
  if (abs >= 45) return "Large / bold";
  if (abs >= 30) return "UI / non-text";
  if (abs >= 15) return "Low";
  return "Invisible";
}

export function rgbEuclideanDelta(a: Rgb, b: Rgb): number {
  return Math.hypot(
    clampByte(a[0]) - clampByte(b[0]),
    clampByte(a[1]) - clampByte(b[1]),
    clampByte(a[2]) - clampByte(b[2]),
  );
}

function splitTopLevel(input: string, sep: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (ch === "(") depth += 1;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    else if (ch === sep && depth === 0) {
      parts.push(input.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(input.slice(start).trim());
  return parts;
}

function stripCssComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

interface ParsedCssBlock {
  readonly selector: string;
  readonly vars: Record<string, string>;
}

function parseCssBlocks(css: string): readonly ParsedCssBlock[] {
  const cleaned = stripCssComments(css);
  const blocks: ParsedCssBlock[] = [];
  let i = 0;
  while (i < cleaned.length) {
    const open = cleaned.indexOf("{", i);
    if (open === -1) break;
    const selector = cleaned.slice(i, open).trim();
    // Skip @media / @font-face / @keyframes wrapper blocks by finding matching brace.
    let depth = 1;
    let pos = open + 1;
    while (pos < cleaned.length && depth > 0) {
      if (cleaned[pos] === "{") depth += 1;
      else if (cleaned[pos] === "}") depth -= 1;
      pos += 1;
    }
    const body = cleaned.slice(open + 1, pos - 1);
    if (!selector.startsWith("@")) {
      const vars: Record<string, string> = {};
      for (const decl of body.split(";")) {
        const idx = decl.indexOf(":");
        if (idx === -1) continue;
        const key = decl.slice(0, idx).trim();
        const val = decl.slice(idx + 1).trim();
        if (key.startsWith("--") && val) {
          vars[key] = val;
        }
      }
      if (Object.keys(vars).length > 0) {
        blocks.push({ selector, vars });
      }
    }
    i = pos;
  }
  return blocks;
}

export function resolveCssColorExpression(
  expr: string,
  vars: Readonly<Record<string, string>>,
  polarity: ThemePolarity,
  depth = 0,
): Rgba {
  if (depth > 20) {
    throw new Error(`CSS variable cycle resolving ${expr}`);
  }
  const s = expr.trim();
  if (s === "transparent") return [0, 0, 0, 0];
  if (s === "white") return [255, 255, 255, 1];
  if (s === "black") return [0, 0, 0, 1];
  if (s.startsWith("#")) {
    const parsed = parseHexColor(s);
    if (!parsed) throw new Error(`Invalid hex color: ${s}`);
    return parsed;
  }
  if (s.startsWith("var(") && s.endsWith(")")) {
    const inner = splitTopLevel(s.slice(4, -1), ",");
    const name = inner[0] ?? "";
    const target = vars[name] ?? inner[1];
    if (!target) throw new Error(`Undefined CSS custom property: ${name}`);
    return resolveCssColorExpression(target, vars, polarity, depth + 1);
  }
  if (s.startsWith("light-dark(") && s.endsWith(")")) {
    const parts = splitTopLevel(s.slice(11, -1), ",");
    const lightExpr = parts[0];
    const darkExpr = parts[1];
    if (!lightExpr || !darkExpr) {
      throw new Error(`Invalid light-dark() expression: ${s}`);
    }
    return resolveCssColorExpression(
      polarity === "light" ? lightExpr : darkExpr,
      vars,
      polarity,
      depth + 1,
    );
  }
  if (s.startsWith("color-mix(") && s.endsWith(")")) {
    const args = splitTopLevel(s.slice(10, -1), ",");
    if (args.length !== 3) {
      throw new Error(`Expected 3 arguments in color-mix(): ${s}`);
    }
    const parseSide = (part: string): { color: Rgba; pct: number | null } => {
      const pctMatch = /(\d+(?:\.\d+)?)%\s*$/.exec(part);
      if (pctMatch && pctMatch[1] !== undefined) {
        const pct = Number.parseFloat(pctMatch[1]) / 100;
        const colorExpr = part.slice(0, pctMatch.index).trim();
        return {
          color: resolveCssColorExpression(colorExpr, vars, polarity, depth + 1),
          pct,
        };
      }
      return {
        color: resolveCssColorExpression(part, vars, polarity, depth + 1),
        pct: null,
      };
    };
    const left = parseSide(args[1]!);
    const right = parseSide(args[2]!);
    const p1 = left.pct ?? (right.pct !== null ? 1 - right.pct : 0.5);
    const p2 = right.pct ?? 1 - p1;
    const sum = p1 + p2;
    const norm1 = sum > 0 ? p1 / sum : 0.5;
    const norm2 = sum > 0 ? p2 / sum : 0.5;
    const alphaMultiplier = sum < 1 ? sum : 1;
    const a1 = left.color[3] * norm1;
    const a2 = right.color[3] * norm2;
    const outA = (a1 + a2) * alphaMultiplier;
    if (a1 + a2 <= 0) return [0, 0, 0, 0];
    return [
      clampByte((left.color[0] * a1 + right.color[0] * a2) / (a1 + a2)),
      clampByte((left.color[1] * a1 + right.color[1] * a2) / (a1 + a2)),
      clampByte((left.color[2] * a1 + right.color[2] * a2) / (a1 + a2)),
      Math.max(0, Math.min(1, outA)),
    ];
  }
  const rgbaComma =
    /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+%?))?\s*\)$/.exec(
      s,
    );
  if (rgbaComma) {
    const rawAlpha = rgbaComma[4];
    const alpha =
      rawAlpha === undefined
        ? 1
        : rawAlpha.endsWith("%")
          ? Number.parseFloat(rawAlpha) / 100
          : Number.parseFloat(rawAlpha);
    return [
      clampByte(Number.parseFloat(rgbaComma[1]!)),
      clampByte(Number.parseFloat(rgbaComma[2]!)),
      clampByte(Number.parseFloat(rgbaComma[3]!)),
      Math.max(0, Math.min(1, alpha)),
    ];
  }
  const rgbaSpace =
    /^rgba?\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)$/.exec(
      s,
    );
  if (rgbaSpace) {
    const rawAlpha = rgbaSpace[4];
    const alpha =
      rawAlpha === undefined
        ? 1
        : rawAlpha.endsWith("%")
          ? Number.parseFloat(rawAlpha) / 100
          : Number.parseFloat(rawAlpha);
    return [
      clampByte(Number.parseFloat(rgbaSpace[1]!)),
      clampByte(Number.parseFloat(rgbaSpace[2]!)),
      clampByte(Number.parseFloat(rgbaSpace[3]!)),
      Math.max(0, Math.min(1, alpha)),
    ];
  }
  throw new Error(`Unsupported color expression: ${s}`);
}

export function scanHardcodedColorLiterals(
  source: string,
): readonly HardcodedLiteralFinding[] {
  const findings: HardcodedLiteralFinding[] = [];
  const lines = source.split(/\r?\n/);
  const attrRe =
    /(fill|stroke|color|background|backgroundColor|border(?:Top|Bottom|Left|Right)?)\s*([:=])\s*(["'`])([^"'`]*(?:#[0-9a-fA-F]{3,8}\b|rgba?\(\s*(?:0|1[0-9]|2[0-9]|24[0-9]|25[0-5])\s*,[^)]*\))[^"'`]*)\3/g;
  const cssPropRe =
    /^\s*(color|background(?:-color)?|fill|stroke|border(?:-color)?)\s*:\s*([^;]*(?:#[0-9a-fA-F]{3,8}\b|rgba?\(\s*(?:0|1[0-9]|2[0-9]|24[0-9]|25[0-5])\s*,[^)]*\))[^;]*);?/;

  for (let i = 0; i < lines.length; i += 1) {
    const lineText = lines[i] ?? "";
    const trimmed = lineText.trim();
    if (
      !trimmed ||
      trimmed.startsWith("//") ||
      trimmed.startsWith("/*") ||
      trimmed.startsWith("*") ||
      trimmed.startsWith("--")
    ) {
      continue;
    }

    attrRe.lastIndex = 0;
    let match: RegExpExecArray | null;
    let matchedOnLine = false;
    while ((match = attrRe.exec(lineText)) !== null) {
      matchedOnLine = true;
      const prop = match[1] ?? "color";
      const val = match[4] ?? "";
      findings.push({
        line: i + 1,
        property: prop,
        value: val,
        context: trimmed.slice(0, 96),
        suggestion: suggestSemanticToken(prop, val),
      });
    }

    if (!matchedOnLine) {
      const cssMatch = cssPropRe.exec(lineText);
      if (cssMatch) {
        const prop = cssMatch[1] ?? "color";
        const val = (cssMatch[2] ?? "").trim();
        findings.push({
          line: i + 1,
          property: prop,
          value: val,
          context: trimmed.slice(0, 96),
          suggestion: suggestSemanticToken(prop, val),
        });
      }
    }
  }
  return findings;
}

function suggestSemanticToken(property: string, value: string): string {
  const prop = property.toLowerCase();
  if (prop.includes("border") || prop === "stroke") {
    return "Replace with var(--vb-hairline) or var(--vb-border-strong)";
  }
  if (prop.includes("background")) {
    return "Replace with var(--paper), var(--light), or var(--vb-surface-elevated)";
  }
  if (/#(?:1[0-9a-f]{5}|0[0-9a-f]{5}|2[0-9a-f]{5})/i.test(value)) {
    return "Replace dark literal with var(--vb-ink) or var(--ink-dark)";
  }
  if (/#(?:[ef][0-9a-f]{5})/i.test(value) || /rgba?\(\s*24|rgba?\(\s*25/.test(value)) {
    return "Replace light literal with var(--paper) or var(--vb-ink-inverse)";
  }
  return "Replace with a semantic --vb-* or light-dark() token";
}

function discoverPalettesAndMerge(
  blocks: readonly ParsedCssBlock[],
): {
  readonly palettes: readonly string[];
  readonly varsFor: (palette: string, polarity: ThemePolarity) => Record<string, string>;
} {
  const paletteOrder: string[] = [];
  const paletteBlocks = new Map<string, Record<string, string>>();
  const baseVars: Record<string, string> = {};
  const themeSharedVars: Record<string, string> = {};
  const polarityOverrides: Record<ThemePolarity, Record<string, string>> = {
    light: {},
    dark: {},
  };
  const scopedVars: Record<string, string> = {};

  for (const block of blocks) {
    const sel = block.selector.replace(/\s+/g, " ").trim();
    const paletteMatch = /\[data-palette=["']?([a-zA-Z0-9_-]+)["']?\]/.exec(sel);
    const darkMatch = /\[data-theme=["']?dark["']?\]/.test(sel) || /\.dark\b/.test(sel);
    const lightMatch = /\[data-theme=["']?light["']?\]/.test(sel) || /\.light\b/.test(sel);

    if (paletteMatch && paletteMatch[1]) {
      const name = paletteMatch[1];
      if (!paletteBlocks.has(name)) {
        paletteOrder.push(name);
        paletteBlocks.set(name, {});
      }
      Object.assign(paletteBlocks.get(name)!, block.vars);
    } else if (darkMatch) {
      Object.assign(polarityOverrides.dark, block.vars);
    } else if (lightMatch) {
      Object.assign(polarityOverrides.light, block.vars);
    } else if (sel.includes("[data-theme]")) {
      Object.assign(themeSharedVars, block.vars);
    } else if (sel === ":root") {
      Object.assign(baseVars, block.vars);
    } else {
      Object.assign(scopedVars, block.vars);
    }
  }

  const hasBaseTheme =
    Object.keys(baseVars).length > 0 || Object.keys(themeSharedVars).length > 0;
  const defaultPaletteName =
    paletteOrder.includes("paper") || Object.keys(themeSharedVars).length > 0
      ? "paper"
      : "default";

  const palettes =
    paletteOrder.length === 0
      ? [defaultPaletteName]
      : hasBaseTheme && !paletteOrder.includes(defaultPaletteName)
        ? [defaultPaletteName, ...paletteOrder]
        : paletteOrder;

  return {
    palettes,
    varsFor: (palette: string, polarity: ThemePolarity) => {
      const paletteSpecific = paletteBlocks.get(palette) ?? {};
      return {
        ...baseVars,
        ...themeSharedVars,
        ...paletteSpecific,
        ...polarityOverrides[polarity],
        "--surface-sub": "var(--light)",
        ...scopedVars,
      };
    },
  };
}

export const VAPOR_DEFAULT_PAIRS: readonly TokenPairSpec[] = [
  { label: "Body ink on paper", fg: "--vb-ink", bg: "--paper" },
  { label: "Body ink on light surface", fg: "--vb-ink", bg: "--light" },
  { label: "Body ink on elevated card", fg: "--vb-ink", bg: "--vb-surface-elevated" },
  { label: "Muted ink on paper", fg: "--vb-muted", bg: "--paper" },
  { label: "Muted ink on elevated card", fg: "--vb-muted", bg: "--vb-surface-elevated" },
  { label: "Rust accent on rust tint", fg: "--vb-rust-ink", bg: "--vb-tint-rust" },
  { label: "Teal status on teal tint", fg: "--vb-teal-ink", bg: "--vb-tint-teal" },
  { label: "Slate series on slate tint", fg: "--vb-slate-ink", bg: "--vb-tint-slate" },
  { label: "Amber warning on amber tint", fg: "--vb-amber-ink", bg: "--vb-tint-amber" },
  { label: "Accent button ink on accent", fg: "--accent-ink", bg: "--accent" },
  { label: "Inverse pill ink on dark chip", fg: "--vb-ink-inverse", bg: "--vb-ink" },
];

export const VAPOR_TEN_MODE_CSS = `:root[data-theme] {
  color-scheme: light dark;
  --page: light-dark(#d6d4cd, #0d0d0c);
  --paper: light-dark(#f3f2ee, #23221f);
  --light: light-dark(#ebe9e3, #2a2925);
  --ink-dark: light-dark(#171614, #efede8);
  --ink-dark-muted: light-dark(#524f49, #b6b2a8);
  --accent: light-dark(#aa3910, #f2784b);
  --accent-ink: light-dark(#ffffff, #131312);
  --ok: light-dark(#16643d, #4cc38a);
  --warn: light-dark(#7e4f00, #e6b34b);
  --err: light-dark(#b52d22, #f47e73);
}

:root[data-theme][data-palette="catppuccin"] {
  --paper: light-dark(#eff1f5, #242538);
  --light: light-dark(#e8ebf1, #2b2d42);
  --ink-dark: light-dark(#3a3c50, #dbe1f7);
  --ink-dark-muted: light-dark(#505366, #b2b8cf);
  --accent: light-dark(#1750bf, #92bafa);
  --accent-ink: light-dark(#ffffff, #11111b);
  --ok: light-dark(#267217, #a6e3a1);
  --warn: light-dark(#875200, #f9e2af);
  --err: light-dark(#bc0e34, #f38ba8);
}

:root[data-theme][data-palette="gruvbox"] {
  --paper: light-dark(#fbf1c7, #32302f);
  --light: light-dark(#f5e9bf, #3a3634);
  --ink-dark: light-dark(#393533, #f0e5c7);
  --ink-dark-muted: light-dark(#554c45, #cabda6);
  --accent: light-dark(#065968, #a9c1b8);
  --accent-ink: light-dark(#fbf1c7, #1d2021);
  --ok: light-dark(#575b07, #b8bb26);
  --warn: light-dark(#855200, #fabd2f);
  --err: light-dark(#9d0006, #fc7b6b);
}

:root[data-theme][data-palette="rose-pine"] {
  --paper: light-dark(#faf4ed, #252236);
  --light: light-dark(#fffaf3, #2b2840);
  --ink-dark: light-dark(#44405e, #e0def4);
  --ink-dark-muted: light-dark(#5d5972, #b6b3ca);
  --accent: light-dark(#68587a, #c4a7e7);
  --accent-ink: light-dark(#fffaf3, #191724);
  --ok: light-dark(#266680, #9ccfd8);
  --warn: light-dark(#8c5709, #f6c177);
  --err: light-dark(#9c435d, #f085a3);
}

:root[data-theme][data-palette="tokyo-night"] {
  --paper: light-dark(#e1e2e7, #202334);
  --light: light-dark(#d8dce9, #272b40);
  --ink-dark: light-dark(#1c3161, #c0caf5);
  --ink-dark-muted: light-dark(#3d4870, #aeb6dc);
  --accent: light-dark(#1d4e90, #7aa2f7);
  --accent-ink: light-dark(#ffffff, #16161e);
  --ok: light-dark(#33541f, #9ece6a);
  --warn: light-dark(#6c4f22, #e0af68);
  --err: light-dark(#ad1a46, #f7768e);
}

.vb-page {
  --vb-ink: var(--ink-dark);
  --vb-ink-inverse: var(--paper);
  --vb-muted: var(--ink-dark-muted);
  --vb-rust-ink: var(--accent);
  --vb-teal-ink: var(--ok);
  --vb-amber-ink: var(--warn);
  --vb-slate-ink: light-dark(#1f5662, #7dc4d8);
  --vb-surface-elevated: color-mix(in srgb, var(--light) 65%, var(--paper));
  --vb-tint-rust: color-mix(in srgb, var(--accent) 10%, var(--paper));
  --vb-tint-teal: color-mix(in srgb, var(--ok) 10%, var(--paper));
  --vb-tint-slate: color-mix(in srgb, var(--vb-slate-ink) 10%, var(--paper));
  --vb-tint-amber: color-mix(in srgb, var(--warn) 10%, var(--paper));
}`;

const BROKEN_DARK_SVG_CSS = `:root[data-theme] {
  color-scheme: light dark;
  --paper: light-dark(#f3f2ee, #191916);
  --light: light-dark(#ebe9e3, #23221f);
  --ink-dark: light-dark(#171614, #efede8);
  --ink-dark-muted: light-dark(#524f49, #b6b2a8);
  --accent: light-dark(#aa3910, #f2784b);
  --accent-ink: light-dark(#ffffff, #131312);
}

.broken-figure {
  /* Bug: SVG text pinned to light-mode charcoal instead of var(--ink-dark) */
  --svg-label-literal: #141414;
  --svg-sub-literal: rgba(20, 20, 20, 0.65);
  --svg-fixed-ink: var(--ink-dark);
}`;

const BROKEN_DARK_SVG_SNIPPET = `/* Component snippet scanned for light-only literals */
export function BrokenDiagram() {
  return (
    <svg viewBox="0 0 640 180">
      <rect x="0" y="0" width="640" height="180" fill="var(--paper)" />
      <text x="20" y="42" fill="#141414">Invisible on #191916 dark mode</text>
      <text x="20" y="72" fill="rgba(20, 20, 20, 0.65)">Also skipped by delta &lt; 12</text>
      <line x1="20" y1="92" x2="620" y2="92" stroke="rgba(20, 20, 20, 0.14)" />
    </svg>
  );
}`;

const CATPPUCCIN_BOUNDARY_CSS = `:root[data-theme][data-palette="catppuccin"] {
  --paper: light-dark(#eff1f5, #242538);
  --light: light-dark(#e8ebf1, #2b2d42);
  --ink-dark: light-dark(#3a3c50, #dbe1f7);
  --ink-dark-muted: light-dark(#505366, #b2b8cf);
  --accent: light-dark(#1750bf, #92bafa);
  --accent-ink: light-dark(#ffffff, #11111b);
  --ok: light-dark(#267217, #a6e3a1);
  --warn: light-dark(#875200, #f9e2af);
}

.vb-page {
  --vb-ink: var(--ink-dark);
  --vb-teal-ink: var(--ok);
  --vb-rust-ink: var(--accent);
  --vb-amber-ink: var(--warn);
  /* Compare 13% vs 10%: 13% drops Catppuccin light --ok to 4.44:1 / 59.9 Lc */
  --vb-tint-teal-13: color-mix(in srgb, var(--ok) 13%, var(--paper));
  --vb-tint-teal-10: color-mix(in srgb, var(--ok) 10%, var(--paper));
  --vb-tint-rust-13: color-mix(in srgb, var(--accent) 13%, var(--paper));
  --vb-tint-rust-10: color-mix(in srgb, var(--accent) 10%, var(--paper));
}`;

const WCAG_APCA_POLARITY_CSS = `:root[data-theme] {
  --paper: light-dark(#ffffff, #000000);
  --mid-grey: #888888;
  --brand-orange: #e85d2a;
  --white-ink: #ffffff;
  --charcoal-ink: #121212;
  --dark-card: #191916;
  --hardcoded-dark-svg: #141414;
}`;

export const THEME_CONTRAST_PRESETS: readonly ThemeContrastPreset[] = [
  {
    id: "vapor-10-modes",
    label: "Five Vapor palettes in two modes",
    summary:
      "Sample colors for Paper, Catppuccin, Gruvbox, Rose Pine, and Tokyo Night, each in light and dark mode.",
    css: VAPOR_TEN_MODE_CSS,
    snippet: `/* Zero hardcoded literals: semantic --vb-* tokens adapt across all 10 modes */
<svg viewBox="0 0 640 160">
  <rect x="0" y="0" width="640" height="160" fill="var(--paper)" stroke="var(--vb-hairline)" />
  <text x="20" y="42" fill="var(--vb-ink)">Adaptive semantic heading</text>
  <text x="20" y="72" fill="var(--vb-muted)">Adaptive secondary label</text>
</svg>`,
    pairs: VAPOR_DEFAULT_PAIRS,
  },
  {
    id: "broken-dark-svg",
    label: "Broken dark-mode SVG literals",
    summary:
      "Compare a fixed SVG label with one that follows the theme’s text color. The fixed fill has a ratio of 1.05:1 on charcoal.",
    css: BROKEN_DARK_SVG_CSS,
    snippet: BROKEN_DARK_SVG_SNIPPET,
    pairs: [
      { label: "Hardcoded SVG #141414 on paper", fg: "--svg-label-literal", bg: "--paper" },
      { label: "Hardcoded rgba(20,20,20,0.65) on paper", fg: "--svg-sub-literal", bg: "--paper" },
      { label: "Fixed var(--ink-dark) on paper", fg: "--svg-fixed-ink", bg: "--paper" },
      { label: "Muted token on paper", fg: "--ink-dark-muted", bg: "--paper" },
    ],
  },
  {
    id: "catppuccin-tint-boundary",
    label: "Catppuccin 13% vs 10% tint boundary",
    summary:
      "On the light background, changing the tint from 13% to 10% raises the text contrast from 4.44:1 to 4.63:1.",
    css: CATPPUCCIN_BOUNDARY_CSS,
    snippet: `/* Try 10% in place of 13% in the first teal tint and compare both modes. */
.badge-teal {
  color: var(--vb-teal-ink);
  background: var(--vb-tint-teal-10);
}`,
    pairs: [
      { label: "Teal ink on the first tint", fg: "--vb-teal-ink", bg: "--vb-tint-teal-13" },
      { label: "Teal ink on the second tint", fg: "--vb-teal-ink", bg: "--vb-tint-teal-10" },
      { label: "Rust ink on 13% tint", fg: "--vb-rust-ink", bg: "--vb-tint-rust-13" },
      { label: "Rust ink on 10% tint", fg: "--vb-rust-ink", bg: "--vb-tint-rust-10" },
      { label: "Body ink on 10% teal tint", fg: "--vb-ink", bg: "--vb-tint-teal-10" },
    ],
  },
  {
    id: "wcag-vs-apca-polarity",
    label: "Swap light and dark colors",
    summary:
      "The WCAG ratio for #888888 on black is 5.92:1. The APCA score is -38.6 Lc. Swap the colors to see which measure changes.",
    css: WCAG_APCA_POLARITY_CSS,
    snippet: `/* Compare polarity sensitivity across light (#ffffff) and dark (#000000) grounds */`,
    pairs: [
      { label: "Mid-grey #888888 on paper", fg: "--mid-grey", bg: "--paper" },
      { label: "White #ffffff on #e85d2a accent", fg: "--white-ink", bg: "--brand-orange" },
      { label: "Charcoal #121212 on #e85d2a accent", fg: "--charcoal-ink", bg: "--brand-orange" },
      { label: "Hardcoded #141414 on #191916", fg: "--hardcoded-dark-svg", bg: "--dark-card" },
    ],
  },
];

export function evaluateThemeContrast(input: {
  readonly css: string;
  readonly snippet?: string;
  readonly pairs?: readonly TokenPairSpec[];
  readonly minWcag?: number;
  readonly minApca?: number;
}): ThemeAuditResult {
  const minWcagDefault = input.minWcag ?? 4.5;
  const minApcaDefault = input.minApca ?? 60;
  const blocks = parseCssBlocks(input.css);
  const { palettes, varsFor } = discoverPalettesAndMerge(blocks);
  const polarities: readonly ThemePolarity[] = ["light", "dark"];
  const allDefinedKeys = new Set<string>();
  for (const block of blocks) {
    for (const key of Object.keys(block.vars)) allDefinedKeys.add(key);
  }
  const providedMatchesAny =
    input.pairs &&
    input.pairs.some(
      (p) =>
        (!p.fg.startsWith("--") || allDefinedKeys.has(p.fg)) &&
        (!p.bg.startsWith("--") || allDefinedKeys.has(p.bg)),
    );
  const pairs =
    input.pairs && input.pairs.length > 0 && providedMatchesAny
      ? input.pairs
      : inferTokenPairs(blocks);

  const rows: EvaluatedContrastRow[] = [];
  const parseErrors: string[] = [];

  for (const palette of palettes) {
    for (const polarity of polarities) {
      const vars = varsFor(palette, polarity);
      let basePaperRgb: Rgb = polarity === "light" ? [255, 255, 255] : [20, 20, 20];
      const baseBgToken = vars["--paper"] ? "--paper" : vars["--bg"] ? "--bg" : null;
      if (baseBgToken) {
        try {
          const base = resolveCssColorExpression(`var(${baseBgToken})`, vars, polarity);
          basePaperRgb = compositeOver(base, basePaperRgb);
        } catch {
          // Keep default fallback paper when base background fails to parse.
        }
      }

      for (const pair of pairs) {
        const pairMinWcag = pair.minWcag ?? minWcagDefault;
        const pairMinApca = pair.minApca ?? minApcaDefault;
        const fgExpr = pair.fg.startsWith("--") ? `var(${pair.fg})` : pair.fg;
        const bgExpr = pair.bg.startsWith("--") ? `var(${pair.bg})` : pair.bg;

        try {
          const rawBg = resolveCssColorExpression(bgExpr, vars, polarity);
          const bgRgb = compositeOver(rawBg, basePaperRgb);
          const rawFg = resolveCssColorExpression(fgExpr, vars, polarity);
          const fgRgb = compositeOver(rawFg, bgRgb);

          const wcagRatio = wcagContrastRatio(fgRgb, bgRgb);
          const apcaLc = apcaContrastLc(fgRgb, bgRgb);
          const apcaAbs = Math.abs(apcaLc);
          const deltaRgb = rgbEuclideanDelta(fgRgb, bgRgb);
          const invisibleDeltaTrap = deltaRgb < 12;
          const passesWcag = wcagRatio >= pairMinWcag;
          const passesApca = apcaAbs >= pairMinApca;

          rows.push({
            palette,
            polarity,
            label: pair.label,
            fgToken: pair.fg,
            bgToken: pair.bg,
            fgHex: rgbToHex(fgRgb),
            bgHex: rgbToHex(bgRgb),
            wcagRatio,
            wcagGrade: wcagGradeForRatio(wcagRatio),
            apcaLc,
            apcaAbs,
            apcaPolarity: apcaLc > 0 ? "BoW" : apcaLc < 0 ? "WoB" : "None",
            apcaTier: apcaTierForLc(apcaLc),
            deltaRgb,
            invisibleDeltaTrap,
            passesWcag,
            passesApca,
            passes: passesWcag && passesApca,
          });
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          if (!parseErrors.includes(message)) {
            parseErrors.push(message);
          }
          rows.push({
            palette,
            polarity,
            label: pair.label,
            fgToken: pair.fg,
            bgToken: pair.bg,
            fgHex: "#000000",
            bgHex: "#000000",
            wcagRatio: 1,
            wcagGrade: "Fail",
            apcaLc: 0,
            apcaAbs: 0,
            apcaPolarity: "None",
            apcaTier: "Invisible",
            deltaRgb: 0,
            invisibleDeltaTrap: true,
            passesWcag: false,
            passesApca: false,
            passes: false,
            error: message,
          });
        }
      }
    }
  }

  const validRows = rows.filter((r) => !r.error);
  const passingChecks = rows.filter((r) => r.passes).length;
  const wcagFailures = rows.filter((r) => !r.passesWcag).length;
  const apcaFailures = rows.filter((r) => !r.passesApca).length;
  const invisibleTrapCount = rows.filter((r) => r.invisibleDeltaTrap).length;

  let worstWcag: EvaluatedContrastRow | null = null;
  let worstApca: EvaluatedContrastRow | null = null;
  for (const row of validRows) {
    if (!worstWcag || row.wcagRatio < worstWcag.wcagRatio) worstWcag = row;
    if (!worstApca || row.apcaAbs < worstApca.apcaAbs) worstApca = row;
  }

  const literalFindings = [
    ...scanHardcodedColorLiterals(input.css),
    ...scanHardcodedColorLiterals(input.snippet ?? ""),
  ];

  return {
    palettes,
    polarities,
    rows,
    totalChecks: rows.length,
    passingChecks,
    failingChecks: rows.length - passingChecks,
    wcagFailures,
    apcaFailures,
    invisibleTrapCount,
    worstWcag,
    worstApca,
    literalFindings,
    parseErrors,
  };
}

function inferTokenPairs(blocks: readonly ParsedCssBlock[]): readonly TokenPairSpec[] {
  const keys = new Set<string>();
  for (const block of blocks) {
    for (const k of Object.keys(block.vars)) keys.add(k);
  }
  const hasVapor = keys.has("--vb-ink") && keys.has("--paper");
  if (hasVapor) {
    return VAPOR_DEFAULT_PAIRS.filter(
      (p) => keys.has(p.fg) && keys.has(p.bg),
    );
  }
  const bgCandidates = [...keys].filter((k) =>
    /paper|bg|surface|canvas|card|tint|light/i.test(k),
  );
  const fgCandidates = [...keys].filter((k) =>
    /ink|text|fg|muted|accent|ok|warn|err/i.test(k),
  );
  const bg = bgCandidates[0] ?? "--paper";
  const inferred: TokenPairSpec[] = [];
  for (const fg of fgCandidates.slice(0, 8)) {
    if (fg === bg) continue;
    inferred.push({ label: `${fg} on ${bg}`, fg, bg });
  }
  return inferred.length > 0
    ? inferred
    : [{ label: "Foreground on background", fg: "--ink-dark", bg: "--paper" }];
}

export function generateContrastNodeTest(options: {
  readonly palettes: readonly string[];
  readonly pairs: readonly TokenPairSpec[];
  readonly minWcag: number;
  readonly minApca: number;
  readonly cssPath?: string;
}): string {
  const cssPath = options.cssPath ?? "tokens.css";
  const paletteList = JSON.stringify(options.palettes);
  const pairLines = options.pairs
    .map(
      (p) =>
        `  [${JSON.stringify(p.fg)}, ${JSON.stringify(p.bg)}, ${p.minWcag ?? options.minWcag}, ${p.minApca ?? options.minApca}],`,
    )
    .join("\n");

  return `// Save the stylesheet in the directory where you run the test.
// Run with node --test theme-contrast.test.mjs
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const CSS = readFileSync(${JSON.stringify(cssPath)}, "utf8");
const PALETTES = ${paletteList};
const PAIRS = [
${pairLines}
];

function splitTopLevel(s, sep) {
  const out = [];
  let depth = 0, start = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "(") depth++;
    else if (s[i] === ")") depth--;
    else if (s[i] === sep && depth === 0) {
      out.push(s.slice(start, i).trim());
      start = i + 1;
    }
  }
  out.push(s.slice(start).trim());
  return out;
}

// Resolve the same flat palette, theme, and component blocks as the checker.
// Run a browser test as well for inherited styles, backgrounds, and layout.
function readVars(css, palette, polarity) {
  const groups = Array.from({ length: 5 }, () => Object.create(null));
  groups[4]["--surface-sub"] = "var(--light)";
  const flat = css.replace(/\\/\\*[\\s\\S]*?\\*\\//g, "");
  // Skip each at-rule as a unit. Its descendants may only apply when printing.
  let offset = 0;
  while (offset < flat.length) {
    const open = flat.indexOf("{", offset);
    if (open === -1) break;
    const selector = flat.slice(offset, open).trim();
    let depth = 1;
    offset = open + 1;
    while (offset < flat.length && depth) {
      if (flat[offset] === "{") depth++;
      if (flat[offset] === "}") depth--;
      offset++;
    }
    if (selector.startsWith("@")) continue;
    const body = flat.slice(open + 1, offset - 1);
    const name = /\\[data-palette=["']?([\\w-]+)["']?\\]/.exec(selector)?.[1];
    const dark = /\\[data-theme=["']?dark["']?\\]|\\.dark\\b/.test(selector);
    const light = /\\[data-theme=["']?light["']?\\]|\\.light\\b/.test(selector);
    const mode = dark ? "dark" : light ? "light" : null;
    if (name ? name !== palette : mode && mode !== polarity) continue;
    const index = name ? 2 : mode ? 3 : selector.includes("[data-theme]") ? 1 : selector === ":root" ? 0 : 4;
    for (const decl of body.split(";")) {
      const split = decl.indexOf(":");
      if (split === -1) continue;
      const key = decl.slice(0, split).trim();
      const value = decl.slice(split + 1).trim();
      if (key.startsWith("--") && value) groups[index][key] = value;
    }
  }
  return Object.assign(Object.create(null), ...groups);
}

function resolveColor(expr, vars, polarity, depth = 0) {
  assert.ok(depth <= 20, "CSS variable cycle: " + expr);
  assert.ok(expr, "Missing color");
  const s = expr.trim();
  if (s === "transparent") return [0, 0, 0, 0];
  if (s === "white") return [255, 255, 255, 1];
  if (s === "black") return [0, 0, 0, 1];
  if (s.startsWith("#")) {
    let hex = s.slice(1);
    assert.match(hex, /^(?:[\\da-f]{3,4}|[\\da-f]{6}|[\\da-f]{8})$/i);
    if (hex.length <= 4) hex = [...hex].map((ch) => ch + ch).join("");
    const bytes = hex.match(/../g).map((pair) => Number.parseInt(pair, 16));
    return [...bytes.slice(0, 3), (bytes[3] ?? 255) / 255];
  }
  const rgb = /^rgba?\\(\\s*([\\d.]+)[,\\s]+([\\d.]+)[,\\s]+([\\d.]+)(?:\\s*[,/]\\s*([\\d.]+%?))?\\s*\\)$/.exec(s);
  if (rgb) {
    const alpha = parseFloat(rgb[4] ?? "1") / (rgb[4]?.endsWith("%") ? 100 : 1);
    const channels = rgb.slice(1, 4).map((v) => Math.min(255, Math.max(0, Number(v))));
    return [...channels, Math.min(1, Math.max(0, alpha))];
  }
  if (s.startsWith("var(") && s.endsWith(")")) {
    const [name, fb] = splitTopLevel(s.slice(4, -1), ",");
    assert.ok(vars[name] ?? fb, "Undefined CSS custom property " + name);
    return resolveColor(vars[name] ?? fb, vars, polarity, depth + 1);
  }
  if (s.startsWith("light-dark(") && s.endsWith(")")) {
    const [l, d] = splitTopLevel(s.slice(11, -1), ",");
    return resolveColor(polarity === "light" ? l : d, vars, polarity, depth + 1);
  }
  if (s.startsWith("color-mix(") && s.endsWith(")")) {
    const [, leftRaw, rightRaw] = splitTopLevel(s.slice(10, -1), ",");
    const side = (part) => {
      const m = /(\\d+(?:\\.\\d+)?)%\\s*$/.exec(part);
      return m
        ? { c: resolveColor(part.slice(0, m.index).trim(), vars, polarity, depth + 1), p: parseFloat(m[1]) / 100 }
        : { c: resolveColor(part, vars, polarity, depth + 1), p: null };
    };
    const l = side(leftRaw), r = side(rightRaw);
    const p1 = l.p ?? (r.p !== null ? 1 - r.p : 0.5), p2 = r.p ?? 1 - p1;
    const a1 = l.c[3] * p1, a2 = r.c[3] * p2, total = a1 + a2;
    if (total <= 0) return [0, 0, 0, 0];
    const channels = [0, 1, 2].map((i) => (l.c[i] * a1 + r.c[i] * a2) / total);
    return [...channels, total / Math.max(1, p1 + p2)];
  }
  assert.fail("Unsupported color: " + s);
}

const over = (fg, bg) => [0, 1, 2].map((i) => fg[i] * fg[3] + bg[i] * (1 - fg[3]));
const wcagLum = (rgb) => {
  const lin = (c) => { const u = c / 255; return u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
};
const wcag = (a, b) => {
  const l1 = wcagLum(a), l2 = wcagLum(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
};
const apca = (txt, bg) => {
  const y = (rgb) => 0.2126729 * (rgb[0] / 255) ** 2.4 + 0.7151522 * (rgb[1] / 255) ** 2.4 + 0.072175 * (rgb[2] / 255) ** 2.4;
  let yT = y(txt), yB = y(bg);
  if (yT < 0.022) yT += (0.022 - yT) ** 1.414;
  if (yB < 0.022) yB += (0.022 - yB) ** 1.414;
  if (Math.abs(yB - yT) < 0.0005) return 0;
  const s = yB > yT ? (yB ** 0.56 - yT ** 0.57) * 1.14 : (yB ** 0.65 - yT ** 0.62) * 1.14;
  return Math.abs(s) < 0.1 ? 0 : (yB > yT ? s - 0.027 : s + 0.027) * 100;
};

describe("Multi-theme token contrast gate", () => {
  it("checks the selected WCAG ratio and APCA target in both modes of each palette", () => {
    assert.ok(PALETTES.length && PAIRS.length, "Select a palette and at least one color pair");
    for (const palette of PALETTES) {
      for (const polarity of ["light", "dark"]) {
        const vars = readVars(CSS, palette, polarity);
        const base = polarity === "light" ? [255, 255, 255] : [20, 20, 20];
        const resolve = (name) => resolveColor(name.startsWith("--") ? "var(" + name + ")" : name, vars, polarity);
        const paper = over(resolveColor(vars["--paper"] ?? vars["--bg"] ?? "transparent", vars, polarity), base);
        for (const [fgName, bgName, minWcag, minApca] of PAIRS) {
          const bg = over(resolve(bgName), paper);
          const fg = over(resolve(fgName), bg);
          const ratio = wcag(fg, bg);
          const lc = Math.abs(apca(fg, bg));
          assert.ok(ratio >= minWcag, \`\${palette}/\${polarity} \${fgName} on \${bgName}: WCAG \${ratio}:1 < \${minWcag}:1\`);
          assert.ok(lc >= minApca, \`\${palette}/\${polarity} \${fgName} on \${bgName}: APCA \${lc} Lc < \${minApca}\`);
        }
      }
    }
  });
});`;
}
