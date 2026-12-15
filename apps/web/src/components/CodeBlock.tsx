// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useMemo, useState } from "react";
import { CodeCopyButton } from "./CodeCopyButton";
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
  /** Set false when the surrounding view handles copying or has no script. */
  readonly copyable?: boolean | undefined;
  readonly copyLabel?: string | undefined;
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
  copyable = true,
  copyLabel,
  className,
  copyEventTarget,
}: CodeBlockProps) {
  const trimmed = code.replace(/\n$/, "");
  const requestedLang = cleanLangTag(lang) || "text";
  const resolvedLang = normalizeLang(lang);
  const initialState: HighlightState = isPlainTextLang(lang)
    ? "plain"
    : resolvedLang === "text"
      ? "unsupported"
      : "loading";

  // On the render that changes a command, show the new text immediately.
  // A highlighter can resolve after the options change.
  const source = useMemo(() => ({
    text: trimmed, lang, fallback: escapeFallbackHtml(trimmed, lang),
  }), [trimmed, lang]);
  const [highlight, setHighlight] = useState<{
    source: typeof source;
    state: "ready" | "error";
    html: string;
  }>();
  const current = highlight?.source === source ? highlight : undefined;
  const html = current?.html ?? source.fallback;
  const highlightState = current?.state ?? initialState;
  const lineCount = trimmed.split("\n").length;
  const showLines =
    lineNumbers ?? (lineCount >= 10 && !SHELL_LIKE.has(resolvedLang));

  useEffect(() => {
    if (initialState !== "loading") return;

    let cancelled = false;
    void highlightToHtmlAsync(source.text, source.lang).then(
      (highlighted) => {
        if (!cancelled) {
          setHighlight({ source, state: "ready", html: highlighted });
        }
      },
      () => {
        if (!cancelled) {
          setHighlight({ source, state: "error", html: source.fallback });
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [source, initialState]);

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
      {copyable && <CodeCopyButton label={copyLabel} text={source.text} lang={resolvedLang} copyEventTarget={copyEventTarget} />}
    </figure>
  );
}
