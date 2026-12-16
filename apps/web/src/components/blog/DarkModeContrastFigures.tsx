// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useState } from "react";
import { apcaContrastLc, rgbToHex, wcagContrastRatio, type Rgb } from "../../lib/theme-contrast";

const ink: Rgb = [20, 20, 20];
const charcoal: Rgb = [25, 25, 22];
const paper: Rgb = [239, 237, 232];
const cases = [
  { title: "Light, fixed fill", color: ink, background: paper, fixed: true },
  { title: "Dark, fixed fill", color: paper, background: charcoal, fixed: true },
  { title: "Dark, inherited color", color: paper, background: charcoal, fixed: false },
] as const;

export function DarkModeContrastFigure() {
  const [sample, setSample] = useState<(typeof cases)[number]>(cases[1]);
  const text = sample.fixed ? ink : sample.color;
  const ratio = wcagContrastRatio(text, sample.background);
  const lc = apcaContrastLc(text, sample.background);
  return (
    <figure className="vb-figure" id="fig-dark-mode-contrast">
      <div className="vb-fig-head">
        <div className="vb-fig-head-main">
          <p className="vb-fig-kicker" data-type="ui">Example · Inline SVG</p>
          <h3 className="vb-fig-title">Can you read “Build 42 passed”?</h3>
          <p className="vb-fig-sub">Change the background, then change how the SVG chooses its text color.</p>
        </div>
      </div>
      <div className="vb-controls" role="group" aria-label="Theme and SVG fill">
        {cases.map((item) => (
          <button key={item.title} type="button" className="vb-chip"
            aria-pressed={item === sample} onClick={() => setSample(item)}>
            {item.title}
          </button>
        ))}
      </div>
      <div role="img" aria-label={`${sample.title}. The label reads Build 42 passed.`}
        style={{ background: rgbToHex(sample.background), color: rgbToHex(sample.color), padding: 16 }}>
        <div>Latest build</div>
        <svg aria-hidden="true" viewBox="0 0 240 60" width="240" style={{ display: "block", maxWidth: "100%" }}>
          <text x="16" y="35" fontSize="16" fill={sample.fixed ? rgbToHex(ink) : "currentColor"}>
            Build 42 passed
          </text>
        </svg>
      </div>
      <div className="vb-detail-card" aria-live="polite" aria-atomic="true">
        <h4>{ratio >= 4.5 ? "Meets" : "Below"} the 4.5:1 minimum for ordinary text</h4>
        <dl className="vb-kv-grid">
          <div><dt>SVG text on background</dt><dd>{rgbToHex(text)} on {rgbToHex(sample.background)}</dd></div>
          <div><dt>WCAG ratio</dt><dd>{ratio.toFixed(2)}:1</dd></div>
          <div><dt>APCA lightness contrast</dt><dd>{lc.toFixed(1)} Lc</dd></div>
        </dl>
      </div>
      <figcaption className="vb-fig-cap">The control changes the foreground and background of this example alone. The calculation uses the specified colors before antialiasing.</figcaption>
    </figure>
  );
}
