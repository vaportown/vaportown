// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useMemo, useRef, useState } from "react";
import { useToast } from "@vaportown/ui";
import { trackEvent } from "../lib/analytics";

interface CopyProps {
  readonly text: string;
  readonly lang: string;
  readonly copyEventTarget?: string | undefined;
}

function useCodeCopy({ text, lang, copyEventTarget }: CopyProps) {
  const toast = useToast();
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
      toast.push({ title: "Copy failed", description: "Select the text or try again.", tone: "warn" });
      return;
    }
    if (id !== attempt.current) return;
    setReceipt({ source, copied: true });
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
      data-copied={copied || undefined}
      data-failed={copied === false || undefined}
      aria-live="polite"
      aria-label={copied === false ? "Retry copy" : undefined}
      onClick={copy}
    >
      {copied === false ? "Retry" : copied ? "Copied" : "Copy"}
    </button>
  );
}
