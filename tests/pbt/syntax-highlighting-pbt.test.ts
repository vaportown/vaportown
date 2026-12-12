// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { marked } from "marked";
import {
  SUPPORTED_LANG_IDS,
  cleanLangTag,
  escapeFallbackHtml,
  highlightToHtmlAsync,
  isPlainTextLang,
  isSupportedLang,
  normalizeLang,
} from "../../apps/web/src/lib/highlighter.ts";
import { BLOG_POSTS } from "../../apps/web/src/data/blog/build-entry.ts";
import * as docsMod from "../../apps/web/src/data/docs.ts";
import * as compMod from "../../apps/web/src/data/comparisons.ts";
import * as forumMod from "../../apps/web/src/data/forum-threads.ts";
import * as privacyMod from "../../apps/web/src/data/privacy.ts";
import * as vlintMod from "../../apps/web/src/data/vlint-docs.ts";
import * as tmplMod from "../../apps/web/src/data/templates.ts";
import * as modelMod from "../../apps/web/src/data/models.ts";
import * as marketingMod from "../../apps/web/src/data/marketing-markdown.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const WEB_SRC = path.join(ROOT, "apps/web/src");

const SPECIAL_NON_SHIKI_FENCES = new Set(["vapor-diagram", "diagram"]);

/** Files allowed to emit a raw `<pre>` instead of going through `<CodeBlock>`. */
const RAW_PRE_ALLOWLIST = new Set([
  "apps/web/src/components/TerminalFrame.tsx",
  "apps/web/src/routes/BrowserPage.tsx",
  "apps/web/src/lib/highlighter.ts",
]);

/** Representative snippets for every canonical language supported by highlighter.ts. */
const GRAMMAR_SAMPLES: Record<string, string> = {
  bash: "# Install\ncurl -fsSL https://vapor.town/install.sh | sh\necho \"$HOME\"",
  rust: "pub fn add(a: usize, b: usize) -> usize {\n    // sum\n    a + b\n}",
  toml: "[profile.dev]\ndebug = \"line-tables-only\"\nincremental = true",
  json: "{\n  \"name\": \"vapor\",\n  \"count\": 42,\n  \"enabled\": true\n}",
  typescript: "export function greet(name: string): number {\n  return name.length;\n}",
  tsx: "export function Badge({ label }: { label: string }) {\n  return <span className=\"tag\">{label}</span>;\n}",
  javascript: "export const sum = (a, b) => {\n  const total = a + b;\n  return total;\n};",
  jsx: "export const Card = ({ title }) => (\n  <section className=\"card\"><h2>{title}</h2></section>\n);",
  glsl: "uniform float uTime;\nvec3 shade(vec3 n) { return vec3(max(n.y, 0.0)); }",
  wgsl: "@fragment fn fs_main(@location(0) uv: vec2<f32>) -> @location(0) vec4<f32> {\n  return vec4<f32>(uv, 0.0, 1.0);\n}",
  css: ".code-frame {\n  border: 1px solid var(--rule);\n  background: #141414;\n}",
  html: "<section class=\"hero\">\n  <h1>Vapor</h1>\n  <a href=\"/download\">Download</a>\n</section>",
  xml: "<!-- LaunchAgent -->\n<dict>\n  <key>Label</key><string>town.vapor.sccache</string>\n</dict>",
  c: "/* Wrapper */\n#include <stdlib.h>\nstatic int ok(const char *p) { return p != NULL; }",
  cpp: "#include <vector>\nint main() { std::vector<int> xs = {1, 2, 3}; return (int)xs.size(); }",
  python: "def open_ancestors(paths: list[str]) -> set[str]:\n    return {p.rstrip(\"/\") for p in paths}",
  swift: "struct Session { let id: String }\nlet active = Session(id: \"main\")",
  markdown: "# Heading\n\nUse `vapor pool status` to inspect **active** accounts.",
  diff: "--- a/config.toml\n+++ b/config.toml\n-debug = true\n+debug = \"line-tables-only\"",
  yaml: "name: CI\non:\n  push:\n    branches: [main]",
  sql: "SELECT id, email FROM users WHERE active = 1 ORDER BY created_at DESC;",
  go: "package main\nimport \"fmt\"\nfunc main() { fmt.Println(\"vapor\") }",
  dockerfile: "FROM node:24-slim\nWORKDIR /app\nRUN npm ci --ignore-scripts",
  ini: "[build]\nrustc-wrapper = sccache\njobs = 8",
  makefile: "all:\n\t@echo \"building vapor\"",
};

/** Languages where a >=3 line real snippet must emit >=2 distinct token colors. */
const MULTI_COLOR_CODE_LANGS = new Set([
  "bash",
  "rust",
  "toml",
  "json",
  "typescript",
  "tsx",
  "javascript",
  "jsx",
  "glsl",
  "wgsl",
  "css",
  "html",
  "xml",
  "c",
  "cpp",
  "python",
  "swift",
  "yaml",
  "sql",
  "go",
  "dockerfile",
  "ini",
  "makefile",
]);

function walkFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      walkFiles(full, out);
    } else if (/\.(ts|tsx)$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

function extractTokenColors(html: string): string[] {
  const colors = new Set<string>();
  for (const m of html.matchAll(/<span style="[^"]*color:([^;"]+)/gi)) {
    colors.add(m[1]!.trim().toUpperCase());
  }
  return [...colors];
}

function parseHexOrAlphaHex(hex: string): [number, number, number, number] | null {
  const clean = hex.trim().replace(/^#/, "");
  if (clean.length === 3) {
    return [
      parseInt(clean[0]! + clean[0]!, 16),
      parseInt(clean[1]! + clean[1]!, 16),
      parseInt(clean[2]! + clean[2]!, 16),
      1,
    ];
  }
  if (clean.length === 4) {
    return [
      parseInt(clean[0]! + clean[0]!, 16),
      parseInt(clean[1]! + clean[1]!, 16),
      parseInt(clean[2]! + clean[2]!, 16),
      parseInt(clean[3]! + clean[3]!, 16) / 255,
    ];
  }
  if (clean.length === 6) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
      1,
    ];
  }
  if (clean.length === 8) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
      parseInt(clean.slice(6, 8), 16) / 255,
    ];
  }
  return null;
}

function contrastOnDarkCodeSurface(hex: string): number {
  const bg: [number, number, number] = [0x17, 0x17, 0x17];
  // Match vapor.css comment contrast override for Shiki vesper dim tokens.
  const effectiveHex =
    hex === "#5B5B5B" || hex === "#6B6B6B" || hex === "#8B8B8B94" ? "#9E9E98" : hex;
  const rgba = parseHexOrAlphaHex(effectiveHex);
  assert.ok(rgba, `Unsupported token color format: ${hex}`);
  const [r, g, b, a] = rgba;
  const fg: [number, number, number] = [
    r * a + bg[0] * (1 - a),
    g * a + bg[1] * (1 - a),
    b * a + bg[2] * (1 - a),
  ];
  const lum = (rgb: [number, number, number]) => {
    const [cr, cg, cb] = rgb.map((v) => {
      const u = v / 255;
      return u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * cr! + 0.7152 * cg! + 0.0722 * cb!;
  };
  const l1 = lum(fg);
  const l2 = lum(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

interface ExtractedBlock {
  readonly source: string;
  readonly rawLang: string;
  readonly code: string;
}

function collectPublishedCodeBlocks(): ExtractedBlock[] {
  const blocks: ExtractedBlock[] = [];

  function walkMd(source: string, md: unknown): void {
    if (typeof md !== "string" || !md.includes("```")) return;
    const tokens = marked.lexer(md, { gfm: true, breaks: false });
    const walkTokens = (toks: readonly unknown[]) => {
      for (const tok of toks) {
        if (!tok || typeof tok !== "object") continue;
        const t = tok as Record<string, unknown>;
        if (t.type === "code" && typeof t.text === "string") {
          const lang = cleanLangTag(typeof t.lang === "string" ? t.lang : "");
          if (!SPECIAL_NON_SHIKI_FENCES.has(lang)) {
            blocks.push({ source, rawLang: lang, code: t.text });
          }
        }
        if (Array.isArray(t.tokens)) walkTokens(t.tokens);
        if (Array.isArray(t.items)) {
          for (const item of t.items) {
            if (item && typeof item === "object" && Array.isArray((item as Record<string, unknown>).tokens)) {
              walkTokens((item as Record<string, unknown>).tokens as unknown[]);
            }
          }
        }
      }
    };
    walkTokens(tokens);
  }

  for (const post of BLOG_POSTS) {
    walkMd(`blog/${post.slug}`, post.markdownBody);
  }

  const walkObj = (source: string, obj: unknown, seen = new Set<unknown>()): void => {
    if (!obj || typeof obj !== "object" || seen.has(obj)) return;
    seen.add(obj);
    if (Array.isArray(obj)) {
      obj.forEach((item, idx) => walkObj(`${source}[${idx}]`, item, seen));
      return;
    }
    const rec = obj as Record<string, unknown>;
    if (typeof rec.code === "string" && (typeof rec.lang === "string" || typeof rec.language === "string")) {
      blocks.push({
        source,
        rawLang: String(rec.lang ?? rec.language ?? ""),
        code: rec.code,
      });
    }
    if (typeof rec.content === "string" && typeof rec.lang === "string") {
      blocks.push({ source, rawLang: rec.lang, code: rec.content });
    }
    if (typeof rec.body === "string") walkMd(source, rec.body);
    if (typeof rec.markdown === "string") walkMd(source, rec.markdown);
    if (typeof rec.trailSnippet === "string") {
      blocks.push({ source: `${source}.trailSnippet`, rawLang: "bash", code: rec.trailSnippet });
    }
    for (const [k, v] of Object.entries(rec)) {
      if (v && typeof v === "object") walkObj(`${source}.${k}`, v, seen);
    }
  };

  walkObj("docs", docsMod);
  walkObj("comparisons", compMod);
  walkObj("forum", forumMod);
  walkObj("privacy", privacyMod);
  walkObj("vlint", vlintMod);
  walkObj("templates", tmplMod);
  walkObj("models", modelMod);
  walkObj("marketing", marketingMod);

  return blocks;
}

describe("Site-wide syntax highlighting invariants", () => {
  it("loads and tokenizes every registered Shiki grammar cleanly under the JS regex engine", async () => {
    for (const lang of SUPPORTED_LANG_IDS) {
      const sample = GRAMMAR_SAMPLES[lang];
      assert.ok(sample, `Add a representative test sample in GRAMMAR_SAMPLES for grammar "${lang}"`);
      assert.equal(normalizeLang(lang), lang);
      assert.equal(isSupportedLang(lang), true);

      const html = await highlightToHtmlAsync(sample, lang);
      assert.notEqual(
        html,
        escapeFallbackHtml(sample),
        `Grammar "${lang}" returned plain fallback HTML instead of Shiki tokens`,
      );
      const colors = extractTokenColors(html);
      assert.ok(
        colors.length >= 2,
        `Grammar "${lang}" produced fewer than 2 distinct token colors (${JSON.stringify(colors)})`,
      );
    }
  });

  it("supports every CodeBlock lang, markdown code fence, and data code language in apps/web/src", () => {
    const violations: string[] = [];

    for (const full of walkFiles(WEB_SRC)) {
      const rel = path.relative(ROOT, full);
      const text = readFileSync(full, "utf8");

      // 1. JSX <CodeBlock ... lang="...">
      for (const m of text.matchAll(/<CodeBlock\b[\s\S]*?\blang="([^"]+)"/g)) {
        const lang = m[1]!;
        if (!isSupportedLang(lang)) {
          violations.push(`${rel}: unsupported <CodeBlock lang="${lang}">`);
        }
      }

      // 2. Markdown code fences (both raw ```lang and template-escaped \`\`\`lang)
      for (const m of text.matchAll(/(?:\\`\\`\\`|```)([A-Za-z0-9_+.-]+)/g)) {
        const lang = cleanLangTag(m[1]!);
        if (!SPECIAL_NON_SHIKI_FENCES.has(lang) && !isSupportedLang(lang)) {
          violations.push(`${rel}: unsupported markdown fence language "${lang}"`);
        }
      }

      // 3. Data-driven lang / language string properties inside apps/web/src/data/
      if (rel.startsWith("apps/web/src/data/")) {
        for (const m of text.matchAll(/\b(?:lang|language):\s*"([^"]+)"/g)) {
          const lang = m[1]!;
          if (!isSupportedLang(lang)) {
            violations.push(`${rel}: unsupported data code language "${lang}"`);
          }
        }
      }

      // 4. Disallow raw <pre> elements outside the explicit allowlist so snippets cannot bypass <CodeBlock>
      if (!RAW_PRE_ALLOWLIST.has(rel) && /<pre[\s>]/i.test(text)) {
        violations.push(`${rel}: raw <pre> bypasses <CodeBlock> syntax highlighting`);
      }
    }

    assert.deepEqual(violations, [], `Syntax-highlighting source lint failures:\n${violations.join("\n")}`);
  });

  it("highlights every published code block across blog, docs, vlint, templates, models, forum, compare, and privacy", async () => {
    const blocks = collectPublishedCodeBlocks();
    assert.ok(blocks.length >= 150, `Expected >= 150 published code blocks, scanned ${blocks.length}`);

    const failures: string[] = [];
    const seenColors = new Set<string>();

    // Also exercise concurrent loading of multiple blocks at once.
    await Promise.all(
      blocks.map(async (b) => {
        if (!isSupportedLang(b.rawLang)) {
          failures.push(`${b.source}: unsupported language "${b.rawLang}"`);
          return;
        }
        if (isPlainTextLang(b.rawLang)) return;

        const trimmed = b.code.replace(/\n$/, "");
        if (!trimmed.trim()) return;

        let html: string;
        try {
          html = await highlightToHtmlAsync(trimmed, b.rawLang);
        } catch (err) {
          failures.push(`${b.source} (${b.rawLang}): highlight threw ${String(err)}`);
          return;
        }

        if (html === escapeFallbackHtml(trimmed)) {
          failures.push(`${b.source} (${b.rawLang}): returned unhighlighted fallback HTML`);
          return;
        }

        const colors = extractTokenColors(html);
        for (const c of colors) seenColors.add(c);

        if (colors.length === 0) {
          failures.push(`${b.source} (${b.rawLang}): rendered zero syntax-colored spans`);
          return;
        }

        const resolved = normalizeLang(b.rawLang);
        const nonEmptyLines = trimmed.split("\n").filter((l) => l.trim().length > 0).length;
        if (nonEmptyLines >= 3 && MULTI_COLOR_CODE_LANGS.has(resolved) && colors.length < 2) {
          failures.push(
            `${b.source} (${b.rawLang} -> ${resolved}): multi-line code block rendered monochrome (${JSON.stringify(colors)})`,
          );
        }
      }),
    );

    assert.deepEqual(failures, [], `Published code block highlighting failures:\n${failures.join("\n")}`);

    // Verify all emitted Vesper token colors (after vapor.css overrides) meet WCAG AA 4.5:1 on #171717.
    const lowContrast: string[] = [];
    for (const color of seenColors) {
      const ratio = contrastOnDarkCodeSurface(color);
      if (ratio < 4.5) {
        lowContrast.push(`${color} contrast ${ratio.toFixed(2)}:1 < 4.5:1 on #171717`);
      }
    }
    assert.deepEqual(
      lowContrast,
      [],
      `Shiki Vesper token colors failed WCAG AA on #171717 (add override in vapor.css):\n${lowContrast.join("\n")}`,
    );
  });
});
