// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { HighlighterCore, LanguageRegistration } from "shiki/core";
import { shellGroups, wrapShell } from "./shell-wrap";

export const PLAIN_TEXT_LANGS: ReadonlySet<string> = new Set([
  "",
  "text",
  "txt",
  "plain",
  "plaintext",
]);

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
  typescript: "typescript",
  tsx: "tsx",
  js: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  javascript: "javascript",
  jsx: "jsx",
  glsl: "glsl",
  frag: "glsl",
  vert: "glsl",
  wgsl: "wgsl",
  css: "css",
  html: "html",
  xml: "xml",
  plist: "xml",
  svg: "xml",
  c: "c",
  h: "c",
  cpp: "cpp",
  cc: "cpp",
  cxx: "cpp",
  hpp: "cpp",
  "c++": "cpp",
  py: "python",
  python: "python",
  swift: "swift",
  md: "markdown",
  markdown: "markdown",
  diff: "diff",
  patch: "diff",
  yaml: "yaml",
  yml: "yaml",
  sql: "sql",
  go: "go",
  golang: "go",
  dockerfile: "dockerfile",
  docker: "dockerfile",
  ini: "ini",
  conf: "ini",
  cfg: "ini",
  makefile: "makefile",
  make: "makefile",
  mk: "makefile",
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
  tsx: () => import("shiki/langs/tsx.mjs"),
  javascript: () => import("shiki/langs/javascript.mjs"),
  jsx: () => import("shiki/langs/jsx.mjs"),
  glsl: () => import("shiki/langs/glsl.mjs"),
  wgsl: () => import("shiki/langs/wgsl.mjs"),
  css: () => import("shiki/langs/css.mjs"),
  html: () => import("shiki/langs/html.mjs"),
  xml: () => import("shiki/langs/xml.mjs"),
  c: () => import("shiki/langs/c.mjs"),
  cpp: () => import("shiki/langs/cpp.mjs"),
  python: () => import("shiki/langs/python.mjs"),
  swift: () => import("shiki/langs/swift.mjs"),
  markdown: () => import("shiki/langs/markdown.mjs"),
  diff: () => import("shiki/langs/diff.mjs"),
  yaml: () => import("shiki/langs/yaml.mjs"),
  sql: () => import("shiki/langs/sql.mjs"),
  go: () => import("shiki/langs/go.mjs"),
  dockerfile: () => import("shiki/langs/dockerfile.mjs"),
  ini: () => import("shiki/langs/ini.mjs"),
  makefile: () => import("shiki/langs/makefile.mjs"),
};

export const SUPPORTED_LANG_IDS: readonly string[] = Object.keys(LANG_LOADERS);

let highlighterPromise: Promise<HighlighterCore> | null = null;
const loadedLangs = new Set<string>();
const loadingLangs = new Map<string, Promise<void>>();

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
    })().catch((err) => {
      highlighterPromise = null;
      throw err;
    });
  }
  return highlighterPromise;
}

export function cleanLangTag(raw?: string): string {
  if (!raw) return "";
  return raw.trim().toLowerCase().split(/\s+/)[0] ?? "";
}

export function isPlainTextLang(raw?: string): boolean {
  return PLAIN_TEXT_LANGS.has(cleanLangTag(raw));
}

export function isSupportedLang(raw?: string): boolean {
  const cleaned = cleanLangTag(raw);
  return PLAIN_TEXT_LANGS.has(cleaned) || cleaned in LANG_ALIASES;
}

export function normalizeLang(raw?: string): string {
  const cleaned = cleanLangTag(raw);
  if (!cleaned) return "text";
  return LANG_ALIASES[cleaned] ?? "text";
}

async function ensureLanguageLoaded(
  highlighter: HighlighterCore,
  lang: string,
): Promise<void> {
  if (loadedLangs.has(lang)) return;
  let pending = loadingLangs.get(lang);
  if (!pending) {
    const loader = LANG_LOADERS[lang];
    if (!loader) return;
    pending = (async () => {
      const mod = await loader();
      await highlighter.loadLanguage(mod.default);
      loadedLangs.add(lang);
    })()
      .catch((err) => {
        loadingLangs.delete(lang);
        throw err;
      })
      .finally(() => {
        loadingLangs.delete(lang);
      });
    loadingLangs.set(lang, pending);
  }
  await pending;
}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

// Keep the same line treatment while Shiki loads. File headers name the
// two sides of a patch, so leave them out of the edits.
export function diffStyle(line: string) {
  if (/^(?:---|\+\+\+)[ \t]/.test(line)) return;
  if (line.startsWith("+")) return "diff-added";
  if (line.startsWith("-")) return "diff-removed";
}

/**
 * Render escaped text while the Shiki grammar loads, or without scripts.
 */
export function escapeFallbackHtml(code: string, rawLang?: string): string {
  const lang = normalizeLang(rawLang);
  const lines = code.replace(/\n$/, "").split("\n");
  const inner = lines
    .map((line) => {
      const escaped = escapeHtml(line);
      const edit = lang === "diff" && diffStyle(line);
      const body = lang === "bash"
        ? wrapShell(escaped, (word, _, style) => `<span class="${style}">${word}</span>`).join("")
        : escaped;
      return `<span class="line${edit ? " " + edit : ""}">${body}</span>`;
    })
    .join("\n");
  return `<pre class="shiki vesper" style="background-color:#101010;color:#FFF" tabindex="0"><code>${inner}</code></pre>`;
}

export async function highlightToHtmlAsync(
  code: string,
  rawLang?: string,
  tokenizeTimeLimit = 500,
): Promise<string> {
  const trimmed = code.replace(/\n$/, "");
  const lang = normalizeLang(rawLang);
  if (lang === "text") {
    return escapeFallbackHtml(trimmed);
  }

  const highlighter = await getHighlighter();
  await ensureLanguageLoaded(highlighter, lang);

  const edits = lang === "diff" ? trimmed.split("\n").map(diffStyle) : undefined;
  return highlighter.codeToHtml(trimmed, {
    lang,
    theme: "vesper",
    tokenizeTimeLimit,
    transformers: edits ? [{
      line(node, line) {
        const edit = edits[line - 1];
        if (edit) this.addClassToHast(node, edit);
      },
    }] : [],
    decorations: lang === "bash" ? shellGroups(trimmed).map(({ start, end, style }) => ({
      start, end, properties: { class: style },
    })) : [],
  });
}
