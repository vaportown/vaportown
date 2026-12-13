// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { CodeCopyButton } from "./CodeCopyButton";

export interface TerminalFrameProps {
  readonly title: string;
  readonly commands: readonly string[];
  readonly prompt?: string;
  readonly copyEventTarget?: string;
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
