// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useState } from "react";
import { useToast } from "@vaportown/ui";
import { trackEvent } from "../lib/analytics";

export interface TerminalFrameProps {
  readonly title: string;
  readonly commands: readonly string[];
  readonly prompt?: string;
  readonly copyEventTarget?: string;
}

export function TerminalFrame({ title, commands, prompt = "$", copyEventTarget }: TerminalFrameProps) {
  const [copied, setCopied] = useState(false);
  const toast = useToast();

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(commands.join("\n"));
      setCopied(true);
      if (copyEventTarget) {
        void trackEvent("install_command_copied", {
          install_target: copyEventTarget,
          lang: "bash",
        });
      }
      toast.push({
        title: "Commands copied",
        description: title,
        tone: "ok",
      });
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <figure className="term-frame code-frame has-caption">
      <figcaption className="code-caption">{title}</figcaption>
      <button
        type="button"
        className="code-copy"
        data-copied={copied || undefined}
        onClick={handleCopy}
      >
        {copied ? "Copied" : "Copy"}
      </button>
      <pre className="term-body">
        {commands.map((cmd, idx) => {
          const isComment = cmd.trimStart().startsWith("#");
          return (
            <div className="term-line" key={`${idx}-${cmd}`}>
              {prompt && <span className="term-prompt" aria-hidden="true">
                {isComment ? " " : prompt}
              </span>}
              <code style={isComment ? { opacity: 0.55 } : undefined}>{cmd}</code>
            </div>
          );
        })}
      </pre>
    </figure>
  );
}
