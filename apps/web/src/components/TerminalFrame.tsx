// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { RexTitlebar } from "@vaportown/mockups/rex-titlebar";
import { harnessText } from "./HarnessText";
import type { ReactNode } from "react";
import { wrapShell } from "../lib/shell-wrap";
import { CodeCopyButton } from "./CodeCopyButton";

const tabs = [
  { id: "vapor", label: "Vapor", active: true, osc7501: "idle" },
  { id: "api", label: "api", osc7501: "working" },
  { id: "tests", label: "tests", osc7501: "working" },
] as const;

type Capture = (typeof import("../../preview/story.mjs").preview.steps)[number];

// These rows carry Vapor's own colors. Only the build-time ANSI renderer
// supplies HTML, with the captured terminal text escaped before styling.
export function TerminalCapture({ step }: { readonly step: Capture }) {
  return (
    <figure className="window" aria-label={step.alt}>
      <div aria-hidden="true">
        <RexTitlebar tabs={tabs} time={step.time} />
        <pre className="screen small" dangerouslySetInnerHTML={{ __html: step.small }} />
        <pre className="screen" dangerouslySetInnerHTML={{ __html: step.large }} />
      </div>
    </figure>
  );
}

export interface TerminalFrameProps {
  readonly title: string;
  readonly commands: readonly string[];
  readonly prompt?: string;
  readonly copyEventTarget?: string;
  readonly interactive?: boolean;
}

function groupWords(part: string) {
  return wrapShell(part, (word, start, style) => <span key={start} className={style}>{word}</span>);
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
      return <span className="tk-s" key={i}>{groupWords(part)}</span>;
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
      return <span className="tk-s" key={i}>{groupWords(part)}</span>;
    }
    if (/^--?[a-zA-Z0-9]/.test(part) || part === "--") {
      return (
        <span className="tk-f" key={i}>
          {groupWords(part)}
        </span>
      );
    }
    return part;
  });
}

export function TerminalFrame({ title, commands, prompt = "$", copyEventTarget, interactive = true }: TerminalFrameProps) {
  return (
    <figure className="term-frame code-frame has-caption">
      <figcaption className="code-caption" data-type="ui">{harnessText(title)}</figcaption>
      {interactive && <CodeCopyButton text={commands.join("\n")} lang="bash" copyEventTarget={copyEventTarget} />}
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
