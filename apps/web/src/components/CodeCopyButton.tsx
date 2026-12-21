// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useMemo, useRef, useState } from "react";
import { NerdGlyph } from "@vaportown/ui";
import { trackEvent } from "../lib/analytics";

interface CopyProps {
  readonly text: string;
  readonly label?: string | undefined;
  readonly promptAction?: boolean;
  readonly onCopyError?: () => void;
  readonly onCopied?: (() => void) | undefined;
  readonly lang: string;
  readonly copyEventTarget?: string | undefined;
}

export function useCodeCopy({ text, lang, copyEventTarget, onCopyError, onCopied }: CopyProps) {
  const source = useMemo(() => ({ text, lang, copyEventTarget }),
    [text, lang, copyEventTarget]);
  const [receipt, setReceipt] = useState<{ source: typeof source; copied: boolean }>();
  const attempt = useRef(0);

  // Changing tabs, editing a generated script, or leaving the page retires
  // outstanding writes. An older completion must not announce the new script.
  useEffect(() => () => { attempt.current++; }, [source]);
  useEffect(() => {
    if (!receipt?.copied) return;
    const timer = window.setTimeout(() => setReceipt(undefined), 1800);
    return () => window.clearTimeout(timer);
  }, [receipt]);

  async function copy() {
    const id = ++attempt.current;
    setReceipt(undefined);
    try {
      await navigator.clipboard.writeText(source.text);
    } catch {
      if (id !== attempt.current) return;
      setReceipt({ source, copied: false });
      onCopyError?.();
      return;
    }
    if (id !== attempt.current) return;
    setReceipt({ source, copied: true });
    onCopied?.();
    if (source.copyEventTarget) {
      void trackEvent("install_command_copied", { install_target: source.copyEventTarget, lang: source.lang });
    }
  }
  return { copy, copied: receipt?.source === source ? receipt.copied : undefined };
}

export function CodeCopyButton(props: CopyProps) {
  const { copy, copied } = useCodeCopy(props);
  return (
    <button
      type="button"
      className="code-copy"
      data-type={props.promptAction ? "reading" : undefined}
      data-copied={copied || undefined}
      data-failed={copied === false || undefined}
      aria-live="polite"
      aria-label={copied === false ? "Retry copy" : undefined}
      title={copied === false ? "Copy failed. Select the text or try again." : undefined}
      onClick={copy}
    >
      {props.promptAction && <NerdGlyph name={copied ? "check" : "copy"} size="sm" />}
      {copied === false ? "Retry" : copied ? "Copied" : props.label ?? "Copy"}
    </button>
  );
}
