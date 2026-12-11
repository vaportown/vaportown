// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import postcss from "postcss";
import {
  APPEARANCE_MODES,
  APPEARANCE_PALETTES,
  APPEARANCE_STORAGE_KEY,
  DEFAULT_APPEARANCE,
  formatAppearanceLabel,
  parseStoredAppearance,
  resolveAppearanceMode,
} from "../src/appearance.js";

const root = new URL("../../../", import.meta.url);
const foundationCss = readFileSync(
  new URL("apps/web/public/styles/vapor-foundation.css", root),
  "utf8",
);
const themeScript = readFileSync(new URL("apps/web/public/theme.js", root), "utf8");

function parseHex(hex: string): [number, number, number] {
  const clean = hex.trim().replace(/^#/, "");
  assert.equal(clean.length, 6, `Expected 6-digit hex color, got ${hex}`);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function relativeLuminance(rgb: [number, number, number]): number {
  const [r, g, b] = rgb.map((v) => {
    const unit = v / 255;
    return unit <= 0.04045 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrastRatio(fg: string, bg: string): number {
  const a = relativeLuminance(parseHex(fg));
  const b = relativeLuminance(parseHex(bg));
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function parseLightDark(value: string): { light: string; dark: string } | null {
  const match = /^light-dark\(\s*([^,]+?)\s*,\s*([^)]+?)\s*\)$/.exec(value.trim());
  if (!match) return null;
  return { light: match[1]!, dark: match[2]! };
}

test("appearance storage parsing accepts valid preferences and rejects malformed inputs", () => {
  assert.deepEqual(parseStoredAppearance(null), DEFAULT_APPEARANCE);
  assert.deepEqual(parseStoredAppearance(""), DEFAULT_APPEARANCE);
  assert.deepEqual(parseStoredAppearance("not json"), DEFAULT_APPEARANCE);
  assert.deepEqual(
    parseStoredAppearance(JSON.stringify({ palette: "unknown", mode: "dark" })),
    DEFAULT_APPEARANCE,
  );
  assert.deepEqual(
    parseStoredAppearance(JSON.stringify({ palette: "gruvbox", mode: "bogus" })),
    DEFAULT_APPEARANCE,
  );
  assert.deepEqual(
    parseStoredAppearance("x".repeat(300)),
    DEFAULT_APPEARANCE,
  );

  for (const palette of APPEARANCE_PALETTES) {
    for (const mode of APPEARANCE_MODES) {
      const parsed = parseStoredAppearance(
        JSON.stringify({ palette: palette.id, mode: mode.id }),
      );
      assert.deepEqual(parsed, { palette: palette.id, mode: mode.id });
    }
  }
});

test("appearance resolution and labels stay consistent", () => {
  assert.equal(resolveAppearanceMode("light", true), "light");
  assert.equal(resolveAppearanceMode("dark", false), "dark");
  assert.equal(resolveAppearanceMode("system", true), "dark");
  assert.equal(resolveAppearanceMode("system", false), "light");

  assert.equal(
    formatAppearanceLabel({ palette: "paper", mode: "system" }),
    "Appearance: Paper, System",
  );
  assert.equal(
    formatAppearanceLabel({ palette: "rose-pine", mode: "dark" }),
    "Appearance: Rosé Pine, Dark",
  );
  assert.equal(
    formatAppearanceLabel({ palette: "tokyo-night", mode: "light" }),
    "Appearance: Tokyo Night, Light",
  );
});

test("pre-paint theme.js matches shared storage key and palette theme-color pairs", () => {
  assert.ok(themeScript.includes(`"${APPEARANCE_STORAGE_KEY}"`));
  for (const palette of APPEARANCE_PALETTES) {
    assert.ok(
      themeScript.includes(palette.lightThemeColor) &&
        themeScript.includes(palette.darkThemeColor),
      `theme.js must declare theme-color pair for ${palette.id}`,
    );
  }
});

test("all five palettes meet WCAG AA contrast in both light and dark modes", () => {
  const sheet = postcss.parse(foundationCss);
  const rulesBySelector = new Map<string, Map<string, string>>();
  sheet.walkRules((rule) => {
    const map = rulesBySelector.get(rule.selector) ?? new Map<string, string>();
    rule.walkDecls((decl) => {
      map.set(decl.prop, decl.value);
    });
    rulesBySelector.set(rule.selector, map);
  });

  const selectors: ReadonlyArray<[string, string]> = [
    ["paper", ":root[data-theme]"],
    ["catppuccin", ':root[data-theme][data-palette="catppuccin"]'],
    ["gruvbox", ':root[data-theme][data-palette="gruvbox"]'],
    ["rose-pine", ':root[data-theme][data-palette="rose-pine"]'],
    ["tokyo-night", ':root[data-theme][data-palette="tokyo-night"]'],
  ];

  for (const [name, selector] of selectors) {
    const decls = rulesBySelector.get(selector);
    assert.ok(decls, `Missing CSS rule for ${selector}`);

    const get = (prop: string, mode: "light" | "dark"): string => {
      const raw = decls.get(prop);
      assert.ok(raw, `Missing ${prop} in ${selector}`);
      const pair = parseLightDark(raw);
      assert.ok(pair, `Expected light-dark() for ${prop} in ${selector}, got ${raw}`);
      return pair[mode];
    };

    for (const mode of ["light", "dark"] as const) {
      const paper = get("--paper", mode);
      const light = get("--light", mode);
      const dark = get("--dark", mode);
      const black = get("--black", mode);
      const overlay = get("--surface-overlay", mode);
      const inkDark = get("--ink-dark", mode);
      const inkDarkMuted = get("--ink-dark-muted", mode);
      const inkLight = get("--ink-light", mode);
      const inkLightMuted = get("--ink-light-muted", mode);
      const accent = get("--accent", mode);
      const accentInk = get("--accent-ink", mode);
      const ok = get("--ok", mode);
      const warn = get("--warn", mode);
      const err = get("--err", mode);
      const codeInk = get("--code-ink-on-light", mode);

      const checks: ReadonlyArray<[string, string, string, number]> = [
        ["ink-dark on paper", inkDark, paper, 7.0],
        ["ink-dark on light", inkDark, light, 7.0],
        ["ink-dark-muted on paper", inkDarkMuted, paper, 4.5],
        ["ink-dark-muted on light", inkDarkMuted, light, 4.5],
        ["ink-light on dark", inkLight, dark, 7.0],
        ["ink-light on black", inkLight, black, 7.0],
        ["ink-light on overlay", inkLight, overlay, 7.0],
        ["ink-light-muted on dark", inkLightMuted, dark, 4.5],
        ["ink-light-muted on black", inkLightMuted, black, 4.5],
        ["ink-light-muted on overlay", inkLightMuted, overlay, 4.5],
        ["accent on paper", accent, paper, 4.5],
        ["accent on light", accent, light, 4.5],
        ["accent on dark", accent, dark, 4.5],
        ["accent on black", accent, black, 4.5],
        ["accent-ink on accent", accentInk, accent, 4.5],
        ["ok on paper", ok, paper, 4.5],
        ["ok on dark", ok, dark, 4.5],
        ["warn on paper", warn, paper, 4.5],
        ["warn on dark", warn, dark, 4.5],
        ["err on paper", err, paper, 4.5],
        ["err on dark", err, dark, 4.5],
        ["err on overlay", err, overlay, 4.5],
        ["code-ink on paper", codeInk, paper, 4.5],
        ["code-ink on dark", codeInk, dark, 4.5],
      ];

      for (const [label, fg, bg, min] of checks) {
        const ratio = contrastRatio(fg, bg);
        assert.ok(
          ratio >= min,
          `${name} (${mode}) ${label}: contrast ${ratio.toFixed(2)} < ${min} (${fg} on ${bg})`,
        );
      }
    }
  }
});

test("apps/web/src components do not reference undefined --vapor-* CSS variables", () => {
  const srcRoot = fileURLToPath(new URL("apps/web/src", root));
  const violations: string[] = [];

  const walk = (dir: string) => {
    for (const entry of readdirSync(dir)) {
      const full = path.join(dir, entry);
      if (statSync(full).isDirectory()) {
        walk(full);
      } else if (/\.(tsx?|css)$/.test(entry)) {
        const text = readFileSync(full, "utf8");
        const matches = text.match(/var\(--vapor-[a-z0-9-]+\)/g);
        if (matches) {
          const rel = path.relative(fileURLToPath(root), full);
          violations.push(`${rel}: ${[...new Set(matches)].join(", ")}`);
        }
      }
    }
  };

  walk(srcRoot);
  assert.deepEqual(
    violations,
    [],
    `Found undefined --vapor-* CSS custom properties (use canonical tokens like --accent, --accent-ink, --rule, --muted, --surface-sub, --font-mono):\n${violations.join("\n")}`,
  );
});

test("CodeBlock languages, markdown fences, and raw <pre> usage in apps/web/src all resolve in highlighter.ts", async () => {
  const { isSupportedLang, normalizeLang, highlightToHtmlAsync } = await import(
    "../../../apps/web/src/lib/highlighter.ts"
  );
  assert.equal(normalizeLang("javascript"), "javascript");
  assert.equal(normalizeLang("mjs"), "javascript");
  assert.equal(normalizeLang("glsl"), "glsl");
  assert.equal(normalizeLang("wgsl"), "wgsl");
  assert.equal(normalizeLang("xml"), "xml");
  assert.equal(normalizeLang("plist"), "xml");
  assert.equal(normalizeLang("c"), "c");
  assert.equal(normalizeLang("tsx"), "tsx");

  const jsHtml = await highlightToHtmlAsync("export const x = 42;", "mjs");
  assert.ok(jsHtml.includes("color:"), "Expected highlighted tokens for mjs");
  const glslHtml = await highlightToHtmlAsync("float h = sin(t);", "glsl");
  assert.ok(glslHtml.includes("color:"), "Expected highlighted tokens for glsl");
  const xmlHtml = await highlightToHtmlAsync("<dict><key>Label</key><string>vapor</string></dict>", "xml");
  assert.ok(xmlHtml.includes("color:"), "Expected highlighted tokens for xml");
  const cHtml = await highlightToHtmlAsync("static int ok(const char *s) { return s != 0; }", "c");
  assert.ok(cHtml.includes("color:"), "Expected highlighted tokens for c");

  const srcRoot = fileURLToPath(new URL("apps/web/src", root));
  const rawPreAllowlist = new Set([
    "apps/web/src/components/TerminalFrame.tsx",
    "apps/web/src/routes/BrowserPage.tsx",
    "apps/web/src/lib/highlighter.ts",
  ]);
  const nonShikiFences = new Set(["vapor-diagram", "diagram"]);
  const violations: string[] = [];

  const walk = (dir: string) => {
    for (const entry of readdirSync(dir)) {
      const full = path.join(dir, entry);
      if (statSync(full).isDirectory()) {
        walk(full);
      } else if (/\.(ts|tsx)$/.test(entry)) {
        const rel = path.relative(fileURLToPath(root), full);
        const text = readFileSync(full, "utf8");
        for (const m of text.matchAll(/<CodeBlock\b[\s\S]*?\blang="([^"]+)"/g)) {
          const lang = m[1]!;
          if (!isSupportedLang(lang)) {
            violations.push(`${rel}: unsupported CodeBlock lang="${lang}"`);
          }
        }
        for (const m of text.matchAll(/(?:\\`\\`\\`|```)([A-Za-z0-9_+.-]+)/g)) {
          const lang = m[1]!.trim().toLowerCase();
          if (!nonShikiFences.has(lang) && !isSupportedLang(lang)) {
            violations.push(`${rel}: unsupported markdown fence language "${lang}"`);
          }
        }
        if (rel.startsWith("apps/web/src/data/")) {
          for (const m of text.matchAll(/\b(?:lang|language):\s*"([^"]+)"/g)) {
            const lang = m[1]!;
            if (!isSupportedLang(lang)) {
              violations.push(`${rel}: unsupported data code language "${lang}"`);
            }
          }
        }
        if (!rawPreAllowlist.has(rel) && /<pre[\s>]/i.test(text)) {
          violations.push(`${rel}: raw <pre> bypasses <CodeBlock> syntax highlighting`);
        }
      }
    }
  };
  walk(srcRoot);
  assert.deepEqual(violations, []);
});
