// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { harnessText } from "../HarnessText";
import { useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import type { ToolPageSpec } from "../../data/tools/catalog";
import { withInlineCode } from "../InlineCode";
import { NerdGlyph } from "../NerdGlyph";

export function ToolHeader({ tool, onReset }: {
  readonly tool: ToolPageSpec;
  readonly onReset: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [notice, setNotice] = useState("");
  return (
    <header className="panel t-paper vt-tool-header">
      <div className="panel-inner">
        <div className="vt-utilities">
          <Link to="/tools"><NerdGlyph name="arrowLeft" size="sm" /> All tools</Link>
          <span className="vt-tool-path">{tool.eyebrow}</span>
          <a href={tool.mdPath}>
            {tool.slug === "agent-transcript-markdown-scrubber" ? "Sample .md" : "Markdown"}
          </a>
          <button type="button" aria-haspopup="dialog" onClick={() => {
            setNotice("");
            dialog.current?.showModal();
          }}>Reset</button>
          <span className="ui-sr-only" role="status">{notice}</span>
        </div>
        <h1>{harnessText(tool.title)}</h1>
        <p>{harnessText(tool.lead)}</p>
        <dialog ref={dialog} className="vt-reset" aria-labelledby="reset-title" aria-describedby="reset-description">
          <h2 id="reset-title">Reset this tool?</h2>
          <p id="reset-description">This replaces your inputs with the starting example.</p>
          <div>
            <button type="button" className="btn" onClick={() => dialog.current?.close()}>Cancel</button>
            <button type="button" className="btn btn-primary" onClick={() => {
              dialog.current?.close();
              onReset();
              setNotice("Starting example restored.");
            }}>Reset inputs</button>
          </div>
        </dialog>
      </div>
    </header>
  );
}

// When the columns stack, keep the answer and both destinations in reach.
// The full result stays in its own live region, including its assumptions.
export function ToolReadout({ label, children }: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  return (
    <nav className="vt-readout" aria-label="Tool sections">
      <div>
        <span>{label}</span>
        <strong>{children}</strong>
      </div>
      <a href="#tool-inputs">Inputs</a>
      <a href="#tool-results">Results</a>
    </nav>
  );
}

export function ToolQuestions({ tool }: { readonly tool: ToolPageSpec }) {
  return (
    <section className="vt-questions" id="faq">
      <h2>Common questions</h2>
      {tool.faqs.map(faq => (
        <details key={faq.question}>
          <summary>{harnessText(faq.question)}</summary>
          <p>{withInlineCode(faq.answer)}</p>
        </details>
      ))}
    </section>
  );
}
