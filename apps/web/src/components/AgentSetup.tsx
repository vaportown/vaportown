// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { ReactNode } from "react";
import { CodeBlock } from "./CodeBlock";

export function AgentSetup({ prompt, children }: { prompt: string; children: ReactNode }) {
  return (
    <section className="dev-row guide-request" id="ask-your-agent" aria-labelledby="agent-heading">
      <div>
        <h2 className="section-title" id="agent-heading">Ask your agent</h2>
        <p className="section-lead">{children}</p>
      </div>
      <CodeBlock title="Setup prompt" code={prompt} lang="text" copyLabel="Copy prompt" />
    </section>
  );
}
