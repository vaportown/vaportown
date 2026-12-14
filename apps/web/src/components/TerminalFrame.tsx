// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { ReactNode } from "react";
import { wrapShellOptions } from "../lib/shell-options";
import { CodeCopyButton } from "./CodeCopyButton";

export interface TerminalFrameProps {
  readonly title: string;
  readonly commands: readonly string[];
  readonly prompt?: string;
  readonly copyEventTarget?: string;
}

const OPERATORS = new Set(["|", "||", "&&", ";", ">", ">>", "2>&1"]);

function highlightShellLine(line: string): ReactNode {
  if (line.trimStart().startsWith("#")) {
    return <span className="tk-m">{line}</span>;
  }

  const parts = line.split(/(\s+)/);
  let expectCommand = true;

  return parts.map((part, i) => {
    if (!part || /^\s+$/.test(part)) return part;
    if (OPERATORS.has(part)) {
      expectCommand = true;
      return <span className="tk-f" key={i}>{part}</span>;
    }
    if (expectCommand) {
      expectCommand = false;
      return <span className="tk-c" key={i}>{part}</span>;
    }
    if (/^https?:\/\//.test(part)) {
      return <span className="tk-s" key={i}>{part}</span>;
    }
    if (/^["'].*["']$/.test(part) || /^[A-Z_][A-Z0-9_]*=/.test(part)) {
      const eq = part.indexOf("=");
      if (eq > 0 && /^[A-Z_][A-Z0-9_]*$/.test(part.slice(0, eq))) {
        return (
          <span key={i}>
            <span className="tk-c">{part.slice(0, eq)}</span>
            <span className="tk-f">=</span>
            <span className="tk-s">{part.slice(eq + 1)}</span>
          </span>
        );
      }
      return <span className="tk-s" key={i}>{part}</span>;
    }
    if (/^--?[a-zA-Z0-9]/.test(part) || part === "--") {
      return (
        <span className="tk-f" key={i}>
          {wrapShellOptions(part, (option, start) => <span key={start} className="shell-option">{option}</span>)}
        </span>
      );
    }
    return part;
  });
}

export function TerminalFrame({ title, commands, prompt = "$", copyEventTarget }: TerminalFrameProps) {
  return (
    <figure className="term-frame code-frame has-caption">
      <figcaption className="code-caption">{title}</figcaption>
      <CodeCopyButton text={commands.join("\n")} lang="bash" copyEventTarget={copyEventTarget} />
      <pre className="term-body">
        {commands.map((cmd, idx) => {
          const isComment = cmd.trimStart().startsWith("#");
          return (
            <div className="term-line" key={`${idx}-${cmd}`}>
              {prompt && (
                <span className="term-prompt" aria-hidden="true">
                  {isComment ? " " : prompt}
                </span>
              )}
              <code>{highlightShellLine(cmd)}</code>
            </div>
          );
        })}
      </pre>
    </figure>
  );
}
