// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useState } from "react";

export function GutterExperiment() {
  const [extraMargin, setMargin] = useState(true);
  const [extraPadding, setPadding] = useState(true);
  const inset = { padding: "10px 16px", background: "var(--light)", color: "var(--ink-dark)" };
  const band = { padding: "14px 16px", background: "var(--vb-ink)", color: "var(--vb-ink-inverse)" };
  return (
    <figure className="vb-figure" id="fig-gutters">
      <div className="vb-fig-head">
        <div className="vb-fig-head-main">
          <p className="vb-fig-kicker" data-type="ui">Layout experiment</p>
          <h3 className="vb-fig-title">Remove one gap at a time</h3>
          <p className="vb-fig-sub">Toggle the two declarations. The article and footer are shorter here to fit the example.</p>
        </div>
      </div>
      <div className="vb-controls" role="group" aria-label="Extra spacing in the example">
        <button type="button" className="vb-chip" aria-pressed={extraMargin} onClick={() => setMargin(!extraMargin)}>
          Article margin
        </button>
        <button type="button" className="vb-chip" aria-pressed={extraPadding} onClick={() => setPadding(!extraPadding)}>
          Bottom padding
        </button>
      </div>
      <div data-gutter-page="" style={{ border: "1px solid var(--rule)", background: "var(--paper)", paddingBottom: extraPadding ? 10 : 0 }}>
        <div style={{ padding: 10 }}>
          <div data-gutter-card="" style={{ ...inset, marginBottom: extraMargin ? 10 : 0 }}>Build 42</div>
          <div style={{ display: "grid" }}>
            <div style={{ padding: "10px 0" }}>
              <div data-gutter-nav="" style={band}>Release notes</div>
            </div>
            <div data-gutter-aside="" style={inset}>Artifacts</div>
          </div>
        </div>
        <div data-gutter-footer="" style={band}>Build archive</div>
      </div>
      <figcaption className="vb-fig-cap" aria-live="polite" aria-atomic="true">
        {extraMargin ? 20 : 10} px above Release notes, 10 px below it, and {extraPadding ? 10 : 0} px below Build archive.
        The footer spans the available width in every case.
      </figcaption>
    </figure>
  );
}
