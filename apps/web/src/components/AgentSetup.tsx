// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { ReactNode } from "react";
import { CodeBlock } from "./CodeBlock";
import { SETUP_REQUESTS } from "../data/product";

export function AgentSetup({ prompt, children }: { prompt: string; children: ReactNode }) {
  return (
    <section className="dev-row guide-request" id="ask-your-agent" aria-labelledby="agent-heading">
      <div>
        <h2 className="section-title" id="agent-heading">Ask your agent</h2>
        <p className="section-lead">{children}</p>
      </div>
      <PromptBlock prompt={prompt} />
    </section>
  );
}

function PromptBlock({ prompt, interactive = true }: { prompt: string; interactive?: boolean }) {
  return <CodeBlock title="Setup prompt" code={prompt} lang="text" copyable={interactive} copyLabel="Copy prompt" />;
}

export function ProductSetup({ path, interactive = true }: {
  path: keyof typeof SETUP_REQUESTS;
  interactive?: boolean;
}) {
  return (
    <details className="product-detail" id="ask-your-agent">
      <summary>Ask your agent</summary>
      <PromptBlock prompt={SETUP_REQUESTS[path]} interactive={interactive} />
    </details>
  );
}
