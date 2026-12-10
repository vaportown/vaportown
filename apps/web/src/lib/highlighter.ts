// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { HighlighterCore, LanguageRegistration } from "shiki/core";

const LANG_ALIASES: Record<string, string> = {
  sh: "bash",
  shell: "bash",
  zsh: "bash",
  bash: "bash",
  rs: "rust",
  rust: "rust",
  toml: "toml",
  json: "json",
  jsonc: "json",
  ts: "typescript",
  tsx: "typescript",
  typescript: "typescript",
  js: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  jsx: "javascript",
  javascript: "javascript",
  glsl: "glsl",
  frag: "glsl",
  vert: "glsl",
  wgsl: "wgsl",
  css: "css",
  html: "html",
  py: "python",
  python: "python",
  swift: "swift",
  md: "markdown",
  markdown: "markdown",
  diff: "diff",
  yaml: "yaml",
  yml: "yaml",
  sql: "sql",
};

const LANG_LOADERS: Record<
  string,
  () => Promise<{ default: LanguageRegistration[] }>
> = {
  bash: () => import("shiki/langs/bash.mjs"),
  rust: () => import("shiki/langs/rust.mjs"),
  toml: () => import("shiki/langs/toml.mjs"),
  json: () => import("shiki/langs/json.mjs"),
  typescript: () => import("shiki/langs/typescript.mjs"),
  javascript: () => import("shiki/langs/javascript.mjs"),
  glsl: () => import("shiki/langs/glsl.mjs"),
  wgsl: () => import("shiki/langs/wgsl.mjs"),
  css: () => import("shiki/langs/css.mjs"),
  html: () => import("shiki/langs/html.mjs"),
  python: () => import("shiki/langs/python.mjs"),
  swift: () => import("shiki/langs/swift.mjs"),
  markdown: () => import("shiki/langs/markdown.mjs"),
  diff: () => import("shiki/langs/diff.mjs"),
  yaml: () => import("shiki/langs/yaml.mjs"),
  sql: () => import("shiki/langs/sql.mjs"),
};

let highlighterPromise: Promise<HighlighterCore> | null = null;
const loadedLangs = new Set<string>();

function getHighlighter(): Promise<HighlighterCore> {
  if (!highlighterPromise) {
    highlighterPromise = (async () => {
      const [{ createHighlighterCore }, { createJavaScriptRegexEngine }, theme] =
        await Promise.all([
          import("shiki/core"),
          import("shiki/engine/javascript"),
          import("shiki/themes/vesper.mjs"),
        ]);
      return createHighlighterCore({
        themes: [theme.default],
        langs: [],
        engine: createJavaScriptRegexEngine(),
      });
    })();
  }
  return highlighterPromise;
}

export function normalizeLang(raw?: string): string {
  if (!raw) return "text";
  const cleaned = raw.trim().toLowerCase().split(/\s+/)[0] ?? "";
  return LANG_ALIASES[cleaned] ?? "text";
}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

/**
 * Synchronous zero-cost fallback HTML rendered immediately while the Shiki
 * grammar chunk loads asynchronously on demand.
 */
export function escapeFallbackHtml(code: string): string {
  const lines = code.replace(/\n$/, "").split("\n");
  const inner = lines
    .map((line) => `<span class="line">${escapeHtml(line)}</span>`)
    .join("\n");
  return `<pre class="shiki vesper" style="background-color:#101010;color:#FFF" tabindex="0"><code>${inner}</code></pre>`;
}

export async function highlightToHtmlAsync(
  code: string,
  rawLang?: string,
): Promise<string> {
  const trimmed = code.replace(/\n$/, "");
  const lang = normalizeLang(rawLang);
  if (lang === "text") {
    return escapeFallbackHtml(trimmed);
  }

  const highlighter = await getHighlighter();
  const loader = LANG_LOADERS[lang];
  if (loader && !loadedLangs.has(lang)) {
    const mod = await loader();
    await highlighter.loadLanguage(mod.default);
    loadedLangs.add(lang);
  }

  return highlighter.codeToHtml(trimmed, {
    lang,
    theme: "vesper",
  });
}
