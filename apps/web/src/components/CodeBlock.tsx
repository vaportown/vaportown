import { useEffect, useMemo, useState } from "react";
import { escapeFallbackHtml, highlightToHtmlAsync, normalizeLang } from "../lib/highlighter";

export interface CodeBlockProps {
  readonly code: string;
  readonly lang?: string | undefined;
  /** Optional caption shown above the code, such as a file name or task. */
  readonly title?: string | undefined;
  readonly lineNumbers?: boolean | undefined;
  readonly className?: string | undefined;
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
}: CodeBlockProps) {
  const [copied, setCopied] = useState(false);

  const trimmed = code.replace(/\n$/, "");
  const fallbackHtml = useMemo(() => escapeFallbackHtml(trimmed), [trimmed]);
  const [html, setHtml] = useState<string>(fallbackHtml);
  const lineCount = trimmed.split("\n").length;
  const showLines =
    lineNumbers ?? (lineCount >= 10 && !SHELL_LIKE.has(normalizeLang(lang)));

  useEffect(() => {
    setHtml(fallbackHtml);
    let cancelled = false;
    void highlightToHtmlAsync(trimmed, lang).then((highlighted) => {
      if (!cancelled) setHtml(highlighted);
    });
    return () => {
      cancelled = true;
    };
  }, [trimmed, lang, fallbackHtml]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(trimmed);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  const classes = ["code-frame", title ? "has-caption" : "", className ?? ""]
    .filter(Boolean)
    .join(" ");

  return (
    <figure className={classes}>
      {title && <figcaption className="code-caption">{title}</figcaption>}
      <div
        className={showLines ? "code-body has-line-numbers" : "code-body"}
        dangerouslySetInnerHTML={{ __html: html }}
      />
      <button
        type="button"
        className="code-copy"
        data-copied={copied || undefined}
        onClick={handleCopy}
      >
        {copied ? "Copied" : "Copy"}
      </button>
    </figure>
  );
}
