// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import fc from "fast-check";
import { VAPOR_THEMES } from "../../apps/web/src/lib/vapor-diagrams/tokens.ts";
import {
  THEME_CONTRAST_PRESETS,
  apcaContrastLc,
  evaluateThemeContrast,
  generateContrastNodeTest,
  formatApcaMagnitude,
  formatWcagRatio,
  parseSwatch,
  rgbToHex,
  rgbEuclideanDelta,
  wcagContrastRatio,
} from "../../apps/web/src/lib/theme-contrast.ts";

type Rgb = readonly [number, number, number];
type Rgba = readonly [number, number, number, number];
type Polarity = "light" | "dark";

const ROOT = resolve(import.meta.dirname, "../..");
const FOUNDATION_CSS = readFileSync(resolve(ROOT, "apps/web/public/styles/vapor-foundation.css"), "utf8");
const BLOG_CSS = readFileSync(resolve(ROOT, "apps/web/src/styles/blog.css"), "utf8");

function parseHex(hex: string): Rgba {
  const clean = hex.trim().slice(1);
  if (clean.length === 3) {
    return [
      Number.parseInt(clean[0]! + clean[0]!, 16),
      Number.parseInt(clean[1]! + clean[1]!, 16),
      Number.parseInt(clean[2]! + clean[2]!, 16),
      1,
    ];
  }
  assert.equal(clean.length, 6, `Unsupported hex color: ${hex}`);
  return [
    Number.parseInt(clean.slice(0, 2), 16),
    Number.parseInt(clean.slice(2, 4), 16),
    Number.parseInt(clean.slice(4, 6), 16),
    1,
  ];
}

function splitTopLevel(input: string, sep: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (ch === "(") depth += 1;
    else if (ch === ")") depth -= 1;
    else if (ch === sep && depth === 0) {
      parts.push(input.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(input.slice(start).trim());
  return parts;
}

function parseBlockVars(css: string, selector: string): Record<string, string> {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`${escaped}\\s*\\{([^}]*)\\}`, "m");
  const match = re.exec(css);
  assert.ok(match, `Missing CSS block for selector: ${selector}`);
  const vars: Record<string, string> = {};
  for (const decl of match[1]!.split(";")) {
    const idx = decl.indexOf(":");
    if (idx === -1) continue;
    const key = decl.slice(0, idx).trim();
    const val = decl.slice(idx + 1).trim();
    if (key.startsWith("--") && val) vars[key] = val;
  }
  return vars;
}

function resolveColor(expr: string, vars: Record<string, string>, polarity: Polarity, depth = 0): Rgba {
  assert.ok(depth < 16, `CSS var cycle resolving ${expr}`);
  const s = expr.trim();
  if (s === "transparent") return [0, 0, 0, 0];
  if (s.startsWith("#")) return parseHex(s);
  if (s.startsWith("var(") && s.endsWith(")")) {
    const inner = splitTopLevel(s.slice(4, -1), ",");
    const name = inner[0]!;
    const target = vars[name] ?? inner[1];
    assert.ok(target, `Undefined CSS variable ${name}`);
    return resolveColor(target, vars, polarity, depth + 1);
  }
  if (s.startsWith("light-dark(") && s.endsWith(")")) {
    const [lightExpr, darkExpr] = splitTopLevel(s.slice(11, -1), ",");
    assert.ok(lightExpr && darkExpr, `Invalid light-dark(): ${s}`);
    return resolveColor(polarity === "light" ? lightExpr : darkExpr, vars, polarity, depth + 1);
  }
  if (s.startsWith("color-mix(") && s.endsWith(")")) {
    const args = splitTopLevel(s.slice(10, -1), ",");
    assert.equal(args.length, 3, `Expected 3 args in color-mix(): ${s}`);
    const parseSide = (part: string): { color: Rgba; pct: number | null } => {
      const pctMatch = /(\d+(?:\.\d+)?)%\s*$/.exec(part);
      if (pctMatch) {
        const pct = Number.parseFloat(pctMatch[1]!) / 100;
        const colorExpr = part.slice(0, pctMatch.index).trim();
        return { color: resolveColor(colorExpr, vars, polarity, depth + 1), pct };
      }
      return { color: resolveColor(part, vars, polarity, depth + 1), pct: null };
    };
    const left = parseSide(args[1]!);
    const right = parseSide(args[2]!);
    const p1 = left.pct ?? (right.pct !== null ? 1 - right.pct : 0.5);
    const p2 = right.pct ?? 1 - p1;
    // Standard CSS Color 5 sRGB premultiplied alpha interpolation.
    const a1 = left.color[3] * p1;
    const a2 = right.color[3] * p2;
    const outA = a1 + a2;
    if (outA <= 0) return [0, 0, 0, 0];
    return [
      (left.color[0] * a1 + right.color[0] * a2) / outA,
      (left.color[1] * a1 + right.color[1] * a2) / outA,
      (left.color[2] * a1 + right.color[2] * a2) / outA,
      outA,
    ];
  }
  const rgbaMatch = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/.exec(s);
  if (rgbaMatch) {
    return [
      Number.parseFloat(rgbaMatch[1]!),
      Number.parseFloat(rgbaMatch[2]!),
      Number.parseFloat(rgbaMatch[3]!),
      rgbaMatch[4] !== undefined ? Number.parseFloat(rgbaMatch[4]) : 1,
    ];
  }
  assert.fail(`Unsupported CSS color expression: ${s}`);
}

function compositeOver(fg: Rgba, bg: Rgb): Rgb {
  const a = fg[3];
  return [
    fg[0] * a + bg[0] * (1 - a),
    fg[1] * a + bg[1] * (1 - a),
    fg[2] * a + bg[2] * (1 - a),
  ];
}

function luminance(rgb: Rgb): number {
  const lin = (c: number) => {
    const u = c / 255;
    return u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
}

// The shared canvas mixes premultiplied endpoints before applying panel alpha.
// Linearized sRGB is convex. Maximum luminance is at an endpoint, and minimum
// luminance is bounded below by linearizing the weighted mean of the channels.
// Leave two code values per channel for rounding during the two canvas passes.
function contrastBound([r, g, b]: Rgb, polarity: Polarity): Rgb {
  if (polarity === "dark") return [r + 2, g + 2, b + 2];
  const gray = 0.2126 * r + 0.7152 * g + 0.0722 * b - 2;
  return [gray, gray, gray];
}

function contrastRatio(a: Rgb, b: Rgb): number {
  const l1 = luminance(a);
  const l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

describe("Multi-theme WCAG AA contrast & semantic blog figure tokens", () => {
  const palettes = ["paper", "catppuccin", "gruvbox", "rose-pine", "tokyo-night"] as const;
  const polarities: readonly Polarity[] = ["light", "dark"];

  it("maintains >= 4.5:1 WCAG AA contrast for all semantic blog figure pairs across all 10 theme modes", () => {
    const baseRoot = parseBlockVars(FOUNDATION_CSS, ":root");
    const themeBase = parseBlockVars(FOUNDATION_CSS, ":root[data-theme]");
    const blogVars = parseBlockVars(BLOG_CSS, ".vb-page");

    for (const palette of palettes) {
      const paletteVars =
        palette === "paper"
          ? {}
          : parseBlockVars(FOUNDATION_CSS, `:root[data-theme][data-palette="${palette}"]`);
      const merged: Record<string, string> = {
        ...baseRoot,
        ...themeBase,
        ...paletteVars,
        "--surface-sub": "var(--light)",
        ...blogVars,
      };

      for (const polarity of polarities) {
        const bgRgb = (name: string): Rgb => {
          const paper = resolveColor(merged["--paper"]!, merged, polarity);
          const raw = resolveColor(merged[name]!, merged, polarity);
          return compositeOver(raw, [paper[0], paper[1], paper[2]]);
        };
        const checkPair = (fgName: string, bgName: string, minRatio = 4.5) => {
          const bg = bgRgb(bgName);
          const fg = compositeOver(resolveColor(merged[fgName]!, merged, polarity), bg);
          const ratio = contrastRatio(fg, bg);
          assert.ok(
            ratio >= minRatio,
            `${palette}/${polarity}: ${fgName} on ${bgName} contrast is ${ratio.toFixed(2)}:1 (expected >= ${minRatio}:1)`,
          );
        };

        // Primary & muted inks on all card and tinted surfaces
        for (const surface of [
          "--paper",
          "--light",
          "--vb-surface-elevated",
          "--vb-tint-neutral",
          "--vb-tint-rust",
          "--vb-tint-teal",
          "--vb-tint-slate",
          "--vb-tint-amber",
        ]) {
          checkPair("--vb-ink", surface, 4.5);
        }
        for (const surface of ["--paper", "--light", "--vb-surface-elevated"]) {
          checkPair("--vb-muted", surface, 4.5);
        }

        // Semantic accent inks on paper and their own soft tinted fills
        checkPair("--vb-rust-ink", "--paper", 4.5);
        checkPair("--vb-rust-ink", "--vb-tint-rust", 4.5);
        checkPair("--vb-teal-ink", "--paper", 4.5);
        checkPair("--vb-teal-ink", "--vb-tint-teal", 4.5);
        checkPair("--vb-slate-ink", "--paper", 4.5);
        checkPair("--vb-slate-ink", "--vb-tint-slate", 4.5);
        checkPair("--vb-amber-ink", "--paper", 4.5);
        checkPair("--vb-amber-ink", "--vb-tint-amber", 4.5);

        // Inverse pill & accent button contrast
        checkPair("--vb-ink-inverse", "--vb-ink", 4.5);
        checkPair("--vb-ink-inverse-muted", "--vb-ink", 4.5);
        checkPair("--accent-ink", "--accent", 4.5);
      }
    }
  });

  it("forbids hardcoded light-mode hex or dark-rgba colors in themed blog figure components", () => {
    const themedFigures = [
      "apps/web/src/components/blog/TuftePrimitives.tsx",
      "apps/web/src/components/blog/VerificationFigures.tsx",
      "apps/web/src/components/blog/TrailFigures.tsx",
      "apps/web/src/components/blog/BrowserFigures.tsx",
      "apps/web/src/components/blog/RexFigures.tsx",
      "apps/web/src/components/blog/DarkModeContrastFigures.tsx",
      "apps/web/src/components/tools/ThemeContrastChecker.tsx",
    ];
    // Matches color-valued JSX/style attributes or object fields (`fill="#..."`, `color: "#..."`, etc.).
    const colorAttrRe =
      /(?:fill|stroke|color|background|border(?:Top|Bottom|Left|Right)?)\s*[:=]\s*["'`][^"'`]*(?:#[0-9a-fA-F]{3,8}\b|rgba?\(\s*20\s*,|rgba?\(\s*255\s*,)/g;
    for (const rel of themedFigures) {
      const src = readFileSync(resolve(ROOT, rel), "utf8");
      const hits = src.match(colorAttrRe) ?? [];
      assert.deepEqual(
        hits,
        [],
        `${rel} contains hardcoded light-mode color literals that break dark themes: ${hits.join(", ")}`,
      );
    }
  });

  it("satisfies WCAG 2.1 and APCA W3 0.0.98G-4g algebraic properties and preset boundaries", () => {
    const rgbArb = fc.tuple(
      fc.integer({ min: 0, max: 255 }),
      fc.integer({ min: 0, max: 255 }),
      fc.integer({ min: 0, max: 255 }),
    ) as fc.Arbitrary<Rgb>;

    fc.assert(
      fc.property(rgbArb, rgbArb, (a, b) => {
        const wAB = wcagContrastRatio(a, b);
        const wBA = wcagContrastRatio(b, a);
        assert.ok(wAB >= 1 && wAB <= 21.0001);
        assert.ok(Math.abs(wAB - wBA) < 1e-12, "WCAG 2.1 must be symmetric");
        assert.equal(wcagContrastRatio(a, a), 1);

        const lcSame = apcaContrastLc(a, a);
        assert.equal(lcSame, 0);
        const lcAB = apcaContrastLc(a, b);
        assert.ok(lcAB >= -109 && lcAB <= 107);
        assert.ok(rgbEuclideanDelta(a, b) >= 0);
      }),
      { numRuns: 200 },
    );

    // APCA W3 0.0.98G-4g canonical reference vectors
    assert.ok(Math.abs(apcaContrastLc([0, 0, 0], [255, 255, 255]) - 106.04) < 0.05);
    assert.ok(Math.abs(apcaContrastLc([255, 255, 255], [0, 0, 0]) - -107.88) < 0.05);
    assert.ok(Math.abs(apcaContrastLc([136, 136, 136], [255, 255, 255]) - 63.06) < 0.05);
    assert.ok(Math.abs(apcaContrastLc([136, 136, 136], [0, 0, 0]) - -38.62) < 0.05);
    assert.equal(apcaContrastLc([20, 20, 20], [25, 25, 22]), 0);
    assert.ok(rgbEuclideanDelta([20, 20, 20], [25, 25, 22]) < 12);

    // Preset invariants
    const vaporPreset = THEME_CONTRAST_PRESETS.find((p) => p.id === "vapor-10-modes")!;
    const vaporAudit = evaluateThemeContrast({
      css: vaporPreset.css,
      snippet: vaporPreset.snippet,
      pairs: vaporPreset.pairs,
      minWcag: 4.5,
      minApca: 45,
    });
    assert.equal(vaporAudit.palettes.length, 5);
    assert.equal(vaporAudit.totalChecks, 110);
    assert.equal(vaporAudit.wcagFailures, 0);
    assert.equal(vaporAudit.literalFindings.length, 0);

    const brokenPreset = THEME_CONTRAST_PRESETS.find((p) => p.id === "broken-dark-svg")!;
    const brokenAudit = evaluateThemeContrast({
      css: brokenPreset.css,
      snippet: brokenPreset.snippet,
      pairs: brokenPreset.pairs,
      minWcag: 4.5,
      minApca: 60,
    });
    assert.ok(brokenAudit.invisibleTrapCount >= 1);
    assert.ok(brokenAudit.literalFindings.length >= 2);
    assert.ok(brokenAudit.wcagFailures >= 2);

    const catPreset = THEME_CONTRAST_PRESETS.find((p) => p.id === "catppuccin-tint-boundary")!;
    const catAudit = evaluateThemeContrast({
      css: catPreset.css,
      snippet: catPreset.snippet,
      pairs: catPreset.pairs,
      minWcag: 4.5,
      minApca: 60,
    });
    const teal13Light = catAudit.rows.find(
      (r) => r.palette === "catppuccin" && r.polarity === "light" && r.bgToken === "--vb-tint-teal-13",
    )!;
    const teal10Light = catAudit.rows.find(
      (r) => r.palette === "catppuccin" && r.polarity === "light" && r.bgToken === "--vb-tint-teal-10",
    )!;
    assert.equal(teal13Light.passesWcag, false);
    assert.equal(teal13Light.passesApca, false);
    assert.equal(teal10Light.passesWcag, true);
    assert.equal(teal10Light.passesApca, true);

    const generated = generateContrastNodeTest({
      palettes: vaporAudit.palettes,
      pairs: vaporPreset.pairs,
      minWcag: 4.5,
      minApca: 45,
    });
    assert.ok(generated.includes("node:test"));
    assert.ok(generated.includes("catppuccin"));
    assert.ok(generated.includes("tokyo-night"));
  });

  it("keeps inks and hover text at 4.5:1 or better on every theme surface", () => {
    const baseVars = parseBlockVars(FOUNDATION_CSS, ":root[data-theme]");
    const semanticTokens = ["--accent", "--ok", "--warn", "--err", "--code-ink-on-light"] as const;
    const surfaces: readonly {
      kind: string;
      bgToken: string;
      primToken: string;
      mutedToken: string;
    }[] = [
      { kind: "hero", bgToken: "--dark", primToken: "--ink-light", mutedToken: "--ink-light-muted" },
      { kind: "footer", bgToken: "--light", primToken: "--ink-dark", mutedToken: "--ink-dark-muted" },
      { kind: "dark", bgToken: "--dark", primToken: "--ink-light", mutedToken: "--ink-light-muted" },
      { kind: "black", bgToken: "--black", primToken: "--ink-light", mutedToken: "--ink-light-muted" },
      { kind: "paper", bgToken: "--paper", primToken: "--ink-dark", mutedToken: "--ink-dark-muted" },
      { kind: "light", bgToken: "--light", primToken: "--ink-dark", mutedToken: "--ink-dark-muted" },
    ];

    for (const palette of palettes) {
      const paletteVars =
        palette === "paper"
          ? baseVars
          : {
              ...baseVars,
              ...parseBlockVars(FOUNDATION_CSS, `:root[data-theme][data-palette="${palette}"]`),
            };

      for (const polarity of polarities) {
        for (const surface of surfaces) {
          const color = (token: string): Rgb => {
            const [r, g, b] = resolveColor(`var(${token})`, paletteVars, polarity);
            return [r, g, b];
          };
          const base = color(surface.bgToken);
          const prim = color(surface.primToken);
          const hover = surface.kind === "black" ? 0.095 : surface.kind === "paper" ? 0.085 : 0.09;
          const check = (token: string, bg: Rgb, label: string) => {
            const fg = color(token);
            const bound = contrastBound(bg, polarity);
            const ratio = wcagContrastRatio(fg, bound);
            assert.ok(
              (polarity === "dark" ? luminance(fg) > luminance(bound) : luminance(fg) < luminance(bound)) &&
                ratio >= 4.5,
              `${palette}/${polarity} ${surface.kind} ${token} over base${label} = ${ratio.toFixed(3)}:1`,
            );
          };
          for (const token of [surface.primToken, surface.mutedToken, ...semanticTokens]) {
            check(token, base, "");
          }
          check(surface.mutedToken, compositeOver([...prim, hover], base), " with --surface-hover");
        }
      }
    }
  });
});

it("diagram metadata and status labels meet AA on cards and subcards", () => {
  function rgb(hex: string): [number, number, number] {
    const [r, g, b] = parseHex(hex);
    return [r, g, b];
  }
  for (const [name, theme] of Object.entries(VAPOR_THEMES)) {
    for (const surface of ["card", "subcard"] as const) {
      for (const tone of ["accent", "ok", "warn", "err", "muted", "text"] as const) {
        const ratio = wcagContrastRatio(rgb(theme[tone]), rgb(theme[surface]));
        assert.ok(ratio >= 4.5, `${name} ${tone} on ${surface}: ${ratio.toFixed(2)}:1`);
      }
    }
  }
});

describe("Two-color contrast", () => {
  it("accepts only three or six hex digits and preserves opaque sRGB values", () => {
    const byte = fc.integer({ min: 0, max: 255 });
    fc.assert(fc.property(fc.tuple(byte, byte, byte), fc.string(), (rgb, arbitrary) => {
      const hex = rgbToHex(rgb);
      assert.deepEqual(parseSwatch(" " + hex.toUpperCase() + " "), rgb);
      assert.deepEqual(parseSwatch(hex.slice(1)), rgb);
      for (const suffix of ["00", "ff", "8", " " + hex]) {
        assert.equal(parseSwatch(hex + suffix), null);
      }
      const short = hex.slice(1, 4);
      assert.deepEqual(parseSwatch(short), parseSwatch("#" + short.replace(/./g, "$&$&")));
      assert.equal(parseSwatch(arbitrary) !== null, /^#?(?:[0-9a-f]{3}){1,2}$/i.test(arbitrary.trim()));
    }));
    for (const invalid of ["", "#", "#00", "#abcd", "##012", "##123456", "#fff000ff", "white", "transparent", "rgb(1,2,3)"]) {
      assert.equal(parseSwatch(invalid), null);
    }
  });

  it("keeps the readout and the unrounded comparison in agreement at every cutoff", () => {
    const ratio = wcagContrastRatio([1, 130, 155], [255, 255, 255]);
    assert.equal(ratio.toFixed(2), "4.50");
    assert.equal(formatWcagRatio(ratio), "4.499");
    fc.assert(fc.property(
      fc.double({ min: -1, max: 1, noNaN: true }),
      fc.integer({ min: 0, max: 16 }),
      (offset, exponent) => {
        const step = offset * 10 ** -exponent;
        for (const cutoff of [3, 4.5, 7]) {
          const value = cutoff + step;
          assert.equal(Number(formatWcagRatio(value)) >= cutoff, value >= cutoff);
        }
        for (const cutoff of [45, 60, 75]) {
          const value = cutoff + step;
          for (const lc of [value, -value]) {
            assert.equal(Number(formatApcaMagnitude(lc)) >= cutoff, value >= cutoff);
          }
        }
      },
    ));
  });
});
