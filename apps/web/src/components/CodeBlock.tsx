// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT
/** @jsxRuntime automatic */

import { harnessText } from "./HarnessText";
import { useEffect, useMemo, useRef, useState, type ReactNode, type Ref } from "react";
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
  /** Let readers finish copying a selection before replacing the fallback. */
  readonly preserveSelection?: boolean | undefined;
  readonly copyLabel?: string | undefined;
  readonly className?: string | undefined;
  /** Optional allowlisted telemetry target name reported on successful copy. */
  readonly copyEventTarget?: string | undefined;
  readonly onCopied?: (() => void) | undefined;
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
  preserveSelection = false,
  copyLabel,
  className,
  copyEventTarget,
  onCopied,
}: CodeBlockProps) {
  const trimmed = code.replace(/\n$/, "");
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
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initialState !== "loading") return;

    let cancelled = false;
    let stopWatching: (() => void) | undefined;
    void highlightToHtmlAsync(source.text, source.lang).then(
      (highlighted) => {
        // Replacing the fallback removes the range selected for manual copy.
        const apply = () => {
          if (cancelled) return;
          const body = preserveSelection && bodyRef.current;
          if (body) {
            const doc = body.ownerDocument;
            const selection = doc.getSelection();
            if (selection && !selection.isCollapsed && selection.containsNode(body, true)) {
              doc.addEventListener("selectionchange", apply, { once: true });
              stopWatching = () => doc.removeEventListener("selectionchange", apply);
              return;
            }
          }
          setHighlight({ source, state: "ready", html: highlighted });
        };
        apply();
      },
      () => {
        if (!cancelled) {
          setHighlight({ source, state: "error", html: source.fallback });
        }
      },
    );
    return () => {
      cancelled = true;
      stopWatching?.();
    };
  }, [source, initialState, preserveSelection]);

  return (
    <CodeFrame lang={lang} title={title} className={className} lineNumbers={showLines}
      highlightState={highlightState} highlightedHtml={html} bodyRef={bodyRef}>
      {copyable && <CodeCopyButton label={copyLabel} text={source.text} lang={resolvedLang} onCopied={onCopied} copyEventTarget={copyEventTarget} />}
    </CodeFrame>
  );
}

type CodeFrameProps = Pick<CodeBlockProps, "lang" | "title" | "className" | "lineNumbers"> & {
  readonly highlightedHtml: string;
  readonly highlightState: HighlightState;
  readonly bodyRef?: Ref<HTMLDivElement>;
  readonly children?: ReactNode;
};

/** Shared by CodeBlock and prerenderers. Only pass HTML from the site highlighter. */
export function CodeFrame({
  lang, title, className, lineNumbers, highlightedHtml, highlightState, bodyRef, children,
}: CodeFrameProps) {
  const classes = ["code-frame", title ? "has-caption" : "", className ?? ""]
    .filter(Boolean)
    .join(" ");

  return (
    <figure
      className={classes}
      data-code-lang={cleanLangTag(lang) || "text"}
      data-code-resolved-lang={normalizeLang(lang)}
      data-highlight-state={highlightState}
    >
      {title && <figcaption className="code-caption" data-type="ui">{harnessText(title)}</figcaption>}
      <div
        ref={bodyRef}
        className={lineNumbers ? "code-body has-line-numbers" : "code-body"}
        dangerouslySetInnerHTML={{ __html: highlightedHtml }}
      />
      {children}
    </figure>
  );
}
