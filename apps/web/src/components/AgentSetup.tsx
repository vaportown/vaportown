// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useRef, type ReactNode } from "react";
import type { SetupPrompt } from "@vaportown/contracts";
import { NerdGlyph } from "@vaportown/ui";
import { CodeBlock } from "./CodeBlock";
import { CodeCopyButton } from "./CodeCopyButton";

export function AgentSetup({ prompt, children, preserveLines }: {
  prompt: string;
  children: ReactNode;
  preserveLines?: boolean;
}) {
  return (
    <section className="dev-row guide-request guide-code" id="ask-your-agent" aria-labelledby="agent-heading" data-keep-lines={preserveLines}>
      <div>
        <h2 className="section-title" id="agent-heading">Ask your agent</h2>
        <p className="section-lead">{children}</p>
      </div>
      <CodeBlock title="Setup prompt" code={prompt} lang="text" copyLabel="Copy prompt" />
    </section>
  );
}

// A denied clipboard write opens the same selectable preview used without JS.
export function ProductSetup({ request, interactive = true, showProduct = false, anchor = false }: {
  readonly request: SetupPrompt;
  readonly interactive?: boolean;
  readonly showProduct?: boolean;
  readonly anchor?: boolean;
}) {
  const preview = useRef<HTMLDetailsElement>(null);
  return (
    <div className="setup-request" role="group" aria-label={request.title}>
      <details ref={preview} id={anchor ? "ask-your-agent" : undefined}>
        <summary data-type="reading" aria-label={request.title}>
          <NerdGlyph name="chevronRight" size="sm" />
          {showProduct ? request.title : "Ask your agent"}
        </summary>
        <CodeBlock code={request.prompt} copyable={false} />
      </details>
      {interactive && (
        <CodeCopyButton
          promptAction
          label="Copy prompt"
          text={request.prompt}
          lang="text"
          onCopyError={() => { if (preview.current) preview.current.open = true; }}
        />
      )}
    </div>
  );
}
