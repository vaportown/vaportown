// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useMemo, useState } from "react";
import { trackEvent } from "../lib/analytics";
import {
  cleanLangTag,
  escapeFallbackHtml,
  highlightToHtmlAsync,
  isPlainTextLang,
  normalizeLang,
} from "../lib/highlighter";

export type HighlightState = "plain" | "loading" | "ready" | "unsupported" | "error";

export interface CodeBlockProps {
  readonly code: string;
  readonly lang?: string | undefined;
  /** Optional caption shown above the code, such as a file name or session. */
  readonly title?: string | undefined;
  readonly lineNumbers?: boolean | undefined;
  readonly className?: string | undefined;
  /** Optional allowlisted telemetry target name reported on successful copy. */
  readonly copyEventTarget?: string | undefined;
}

const SHELL_LIKE = new Set(["bash", "text"]);

/**
 * A highlighted code snippet with a quiet "Copy" control laid over its
 * top-right corner. There is no header bar unless a caption is given.
 */
export function CodeBlock({
  code,
  lang = "text",
  title,
  lineNumbers,
  className,
  copyEventTarget,
}: CodeBlockProps) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");

  const trimmed = code.replace(/\n$/, "");
  const requestedLang = cleanLangTag(lang) || "text";
  const resolvedLang = normalizeLang(lang);
  const initialState: HighlightState = isPlainTextLang(lang)
    ? "plain"
    : resolvedLang === "text"
      ? "unsupported"
      : "loading";

  const fallbackHtml = useMemo(() => escapeFallbackHtml(trimmed), [trimmed]);
  const [html, setHtml] = useState<string>(fallbackHtml);
  const [highlightState, setHighlightState] = useState<HighlightState>(initialState);
  const lineCount = trimmed.split("\n").length;
  const showLines =
    lineNumbers ?? (lineCount >= 10 && !SHELL_LIKE.has(resolvedLang));

  useEffect(() => {
    setHtml(fallbackHtml);
    setHighlightState(initialState);
    if (initialState !== "loading") return;

    let cancelled = false;
    void highlightToHtmlAsync(trimmed, lang).then(
      (highlighted) => {
        if (!cancelled) {
          setHtml(highlighted);
          setHighlightState("ready");
        }
      },
      () => {
        if (!cancelled) {
          setHighlightState("error");
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [trimmed, lang, fallbackHtml, initialState]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(trimmed);
      setCopyState("copied");
      if (copyEventTarget) {
        void trackEvent("install_command_copied", {
          install_target: copyEventTarget,
          lang: resolvedLang,
        });
      }
    } catch {
      // Clipboard access can be refused (permissions, insecure context); say
      // so, and the reader can still select the text by hand.
      setCopyState("failed");
    }
    window.setTimeout(() => setCopyState("idle"), 1800);
  }

  const classes = ["code-frame", title ? "has-caption" : "", className ?? ""]
    .filter(Boolean)
    .join(" ");

  return (
    <figure
      className={classes}
      data-code-lang={requestedLang}
      data-code-resolved-lang={resolvedLang}
      data-highlight-state={highlightState}
    >
      {title && <figcaption className="code-caption">{title}</figcaption>}
      <div
        className={showLines ? "code-body has-line-numbers" : "code-body"}
        dangerouslySetInnerHTML={{ __html: html }}
      />
      <button
        type="button"
        className="code-copy"
        data-copied={copyState === "copied" || undefined}
        data-failed={copyState === "failed" || undefined}
        onClick={handleCopy}
      >
        {copyState === "copied" ? "Copied" : copyState === "failed" ? "Copy failed" : "Copy"}
      </button>
    </figure>
  );
}
