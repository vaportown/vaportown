// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { globSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import postcss from "postcss";
import { VAPOR_FONT_FAMILY } from "@vaportown/ui/typography";

const root = new URL("../../../", import.meta.url);
const workbookSheet = "apps/web/src/components/checkout-sheet.css";
const sharedSheet = "apps/web/public/styles/vapor-foundation.css";
const fontDirectory = "apps/web/public/fonts/";
const glyphDirectory = "apps/web/music/musicbox/";
const generated = [
  "**/node_modules/**", "**/dist/**", "**/.wrangler/**",
  "apps/web/public/music/**", "apps/web/public/music-assets/**",
];
const files = (...patterns: string[]) =>
  globSync(patterns, { cwd: fileURLToPath(root), exclude: generated }).sort();
const read = (path: string) => readFileSync(new URL(path, root));
const sheet = postcss.parse(read(sharedSheet).toString());

const foundationTokens = new Set([
  "--page", "--dark", "--black", "--paper", "--light", "--ink-light", "--ink-dark",
  "--ink-light-muted", "--ink-dark-muted", "--rule-on-dark", "--rule-on-light",
  "--guide-on-dark", "--guide-on-light", "--accent", "--accent-ink", "--ok", "--warn",
  "--err", "--radius", "--radius-action", "--gutter",
]);

function checkFoundation(css: string, path: string): string[] {
  const violations: string[] = [];
  postcss.parse(css, { from: path }).walkDecls(declaration => {
    const prop = declaration.prop.toLowerCase();
    const value = declaration.value;
    const face = declaration.parent;
    let allowed = true;
    if (prop === "--font-mono") {
      allowed = path === sharedSheet && value === VAPOR_FONT_FAMILY;
    } else if (prop === "--font-reading") {
      allowed = path === sharedSheet && value === '"IBM Plex Sans", system-ui, sans-serif';
    } else if (prop === "--font-ui" || prop === "--font-code") {
      allowed = path === sharedSheet && value === "var(--font-mono)";
    } else if (prop === "--font-role") {
      const symbol = face?.type === "rule" && face.selector === ".nf-glyph";
      allowed = path === sharedSheet && (symbol
        ? value === "var(--font-mono)"
        : /^var\(--font-(reading|code|ui)\)$/.test(value));
    } else if (foundationTokens.has(prop)) {
      allowed = path === sharedSheet;
    } else if (prop === "font-family" && face?.type === "atrule" && face.name === "font-face") {
      allowed = path === sharedSheet && ['"OpenMono Nerd"', '"IBM Plex Sans"'].includes(value);
    } else if (prop === "font-family") {
      allowed = value === "var(--font-role)" ||
        (path === workbookSheet && face?.type === "rule" && (
          (face.selector === ".gs-sheet" && value === "Arial, sans-serif") ||
          (face.selector === ".gs-sheet :is(button, td, th, small, strong)" && value === "inherit")
        ));
    } else if (prop === "font") {
      allowed = postcss.list.comma(value).length === 1 &&
        postcss.list.space(value).at(-1) === "var(--font-role)";
    }
    if (!allowed) violations.push(`${path}:${declaration.source?.start?.line} ${prop}: ${value}`);
  });
  return violations;
}

// spec[verify ui.design.site-and-app]
test("site styles share the foundation palette, spacing, and reading and UI typefaces", () => {
  const paths = files("apps/web/**/*.css", "packages/*/src/**/*.css");
  assert.ok(paths.includes(sharedSheet));
  const published = new Set<string>();
  sheet.walkRules(":root", rule => { rule.walkDecls(decl => { published.add(decl.prop); }); });
  for (const token of [...foundationTokens, "--font-ui", "--font-code", "--font-reading", "--font-role"]) {
    assert.ok(published.has(token), token);
  }
  assert.deepEqual(paths.flatMap(path => checkFoundation(read(path).toString(), path)), []);
  // A local font shorthand must keep the role of a nested heading, label or code span.
  assert.equal(checkFoundation("h1 { font: 700 20px Georgia, var(--font-role) }", "drift.css").length, 1);
  assert.equal(checkFoundation("p { font: 14px/1.6 var(--font-mono) }", "drift.css").length, 1);
  assert.equal(checkFoundation("button { font-family: var(--font-reading) }", "drift.css").length, 1);
  assert.equal(checkFoundation(".nf-glyph { --font-role: var(--font-ui) }", sharedSheet).length, 1);
  assert.equal(checkFoundation("button { --font-role: var(--font-mono) }", sharedSheet).length, 1);
  assert.equal(checkFoundation("button { --font-role: var(--font-reading) }", "drift.css").length, 1);
  assert.equal(checkFoundation("textarea { font: inherit }", "drift.css").length, 1);
  assert.equal(checkFoundation("button { font-family: inherit }", "drift.css").length, 1);
  assert.equal(checkFoundation("em { font: italic 16px/1.6 var(--font-role) }", "card.css").length, 0);
  assert.equal(checkFoundation(":root { --font-mono: Arial }", "drift.css").length, 1);
  assert.equal(checkFoundation(":root { --font-reading: serif }", "drift.css").length, 1);
  assert.equal(checkFoundation('p { font-family: "IBM Plex Sans" }', "drift.css").length, 1);
  assert.equal(checkFoundation("button { font-family: system-ui }", "drift.css").length, 1);
  assert.equal(checkFoundation(".gs-sheet { font-family: Arial, sans-serif }", workbookSheet).length, 0);
  assert.equal(checkFoundation("button { font-family: Arial, sans-serif }", workbookSheet).length, 1);
  assert.equal(checkFoundation(".gs-sheet { font-family: Arial, sans-serif }", "drift.css").length, 1);
  assert.equal(checkFoundation(".dark { --paper: navy }", "drift.css").length, 1);
  assert.equal(checkFoundation("header { --radius-action: 999px }", "drift.css").length, 1);
});

// spec[verify ui.design.site-and-app]
test("inline React styles leave the family to the semantic role", () => {
  // Two glossary demonstrations deliberately switch fonts to show reflow and numeral widths.
  // SVG presentation attributes and canvas contexts use their own drawing APIs.
  const demonstrations = new Set([
    "apps/web/src/components/vocab/LayoutExamples.tsx",
    "apps/web/src/components/vocab/SurfaceExamples.tsx",
  ]);
  const paths = files("apps/web/src/**/*.tsx", "packages/*/src/**/*.tsx");
  assert.ok(paths.includes("packages/mockups/src/stages/StageWebGL.tsx"));
  assert.deepEqual(paths.filter(path => !demonstrations.has(path) &&
    /\bfont(?:Family)?\s*:\s*["'\x60]/.test(read(path).toString())), []);
});

// spec[verify ui.design.site-and-app]
test("public style URLs change with their bytes, including Worker fallbacks and static pages", () => {
  const versions = new Map(files("apps/web/public/styles/*.css").map(path => [
    path.slice("apps/web/public".length), createHash("sha256").update(read(path)).digest("hex").slice(0, 12),
  ]));
  const seen = new Set<string>();
  const stale: string[] = [];
  for (const file of files("apps/web/**/*.{html,ts,tsx,mjs}")) {
    const source = read(file).toString();
    for (const match of source.matchAll(/\bhref=["'](\/styles\/[\w-]+\.css)([^"']*)["']/g)) {
      const path = match[1]!;
      assert.ok(versions.has(path), path);
      seen.add(path);
      if (match[2] !== "?v=" + versions.get(path)) stale.push(file + " " + path);
    }
  }
  assert.deepEqual(stale, [], "Run node scripts/version-styles.mjs to refresh public stylesheet links");
  assert.deepEqual(seen, new Set(versions.keys()));
});

test("the Music score and its fallback textarea both use code type", () => {
  for (const file of ["apps/web/music/docs.html", "apps/web/music/player.html"]) {
    assert.match(read(file).toString(), /class="score-source" data-type="code">\s*<textarea data-type="code"/, file);
  }
});

test("every HTML entry loads the shared foundation and all local faces resolve", () => {
  const documents = files("apps/web/**/*.html");
  assert.ok(documents.includes("apps/web/index.html"));
  for (const path of documents) {
    assert.match(read(path).toString(), /<link\b(?=[^>]*\brel="stylesheet")(?=[^>]*\bhref="\/styles\/vapor-foundation\.css\?v=[0-9a-f]{12}")[^>]*>/, path);
  }
  assert.equal(postcss.list.comma(VAPOR_FONT_FAMILY)[0], '"OpenMono Nerd"');
  const sources: string[] = [];
  const readingFaces: string[] = [];
  const rangesByFace = new Map<string, Array<[number, number]>>();
  sheet.walkAtRules("font-face", face => {
    let family = "";
    face.walkDecls("font-family", d => { family = d.value; });
    let weight = "400";
    let style = "normal";
    let rangeValue = "";
    face.walkDecls("font-weight", d => { weight = d.value.trim(); });
    face.walkDecls("font-style", d => { style = d.value.trim(); });
    face.walkDecls("unicode-range", d => { rangeValue = d.value.trim(); });
    face.walkDecls("src", declaration => {
      if (family === '"IBM Plex Sans"') {
        const variant = (weight === "700" ? "Bold" : "") + (style === "italic" ? "Italic" : "");
        const filename = `IBMPlexSans-${variant || "Regular"}-Latin1.woff2`;
        assert.equal(declaration.value, `url("/fonts/${filename}") format("woff2")`);
        assert.equal(read(fontDirectory + filename).subarray(0, 4).toString(), "wOF2");
        readingFaces.push(`${weight}:${style}`);
        return;
      }
      const match = /^url\("\/fonts\/(OpenMonoNerd-[A-Za-z]+(?:-latin)?\.woff2)"\) format\("woff2"\)$/.exec(declaration.value);
      assert.ok(match, declaration.value);
      const filename = match[1]!;
      assert.equal(read(fontDirectory + filename).subarray(0, 4).toString(), "wOF2");
      sources.push(filename);
    });
    if (rangeValue) {
      const key = `${family}:${weight}:${style}`;
      const existing = rangesByFace.get(key) ?? [];
      for (const token of rangeValue.split(",")) {
        const m = /^U\+([0-9A-Fa-f]+)(?:-([0-9A-Fa-f]+))?$/.exec(token.trim());
        assert.ok(m, `Invalid unicode-range token: ${token}`);
        const start = Number.parseInt(m[1]!, 16);
        const end = m[2] ? Number.parseInt(m[2], 16) : start;
        for (const [prevStart, prevEnd] of existing) {
          assert.ok(end < prevStart || start > prevEnd, `Overlapping unicode-range in ${key}: ${token}`);
        }
        existing.push([start, end]);
      }
      rangesByFace.set(key, existing);
    }
  });
  const expectedFaces = ["Bold", "BoldItalic", "Italic", "Regular"].flatMap(style => [
    `OpenMonoNerd-${style}.woff2`,
    `OpenMonoNerd-${style}-latin.woff2`,
  ]).sort();
  assert.deepEqual(sources.sort(), expectedFaces);
  assert.deepEqual(readingFaces.sort(), ["400:italic", "400:normal", "700:italic", "700:normal"]);
  assert.match(read(fontDirectory + "licenses/ibm-plex-sans.txt").toString(), /SIL OPEN FONT LICENSE Version 1.1/);
  assert.match(read(sharedSheet).toString(), /:root\s*{[^}]*--font-reading:\s*"IBM Plex Sans"/);
  assert.match(read(sharedSheet).toString(), /:root\s*{[^}]*--font-role:\s*var\(--font-ui\)[^}]*font-family:\s*var\(--font-role\)/);
});

test("the music GPU atlas and metrics use the site's bundled regular and bold fonts", () => {
  const metrics = JSON.parse(read(glyphDirectory + "type.json").toString());
  const image = read(glyphDirectory + "type.png");
  assert.deepEqual(metrics.map((face: { source: string }) => face.source),
    ["OpenMonoNerd-Regular.woff2", "OpenMonoNerd-Bold.woff2"]);
  for (const face of metrics) {
    const digest = createHash("sha256").update(read(fontDirectory + face.source)).digest("hex");
    assert.equal(face.sha256, digest);
    assert.ok(image.includes(Buffer.from(`${face.source}\0${digest}`)), "Rebuild the music glyph atlas with scripts/build-music-type.py");
    assert.equal(face.glyphs.W[6], face.glyphs.i[6], "Wide and narrow glyphs must advance by one cell");
    for (const symbol of ["♯", "♭", "ø"]) {
      assert.ok(face.glyphs[symbol], `${face.source} must draw the chord symbol ${symbol}`);
      assert.notDeepEqual(face.glyphs[symbol].slice(0, 2), face.glyphs["?"].slice(0, 2));
    }
  }
});
