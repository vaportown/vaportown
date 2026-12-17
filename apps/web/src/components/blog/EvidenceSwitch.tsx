// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { harnessText } from "../HarnessText";
import { useState, type ReactNode } from "react";

interface Observation {
  label: string;
  values: readonly [string, string][];
  finding: string;
}

interface EvidenceSwitchProps {
  id: string;
  topic: string;
  question: string;
  instructions: string;
  options: readonly [Observation, ...Observation[]];
  caption: ReactNode;
}

/** Show discrete observations from the linked experiment. Never interpolate between runs. */
export function EvidenceSwitch({ id, topic, question, instructions, options, caption }: EvidenceSwitchProps) {
  const [choice, setChoice] = useState(0);
  const selected = options[choice] ?? options[0];
  return (
    <figure className="vb-figure" id={id}>
      <div className="vb-fig-head">
        <div className="vb-fig-head-main">
          <p className="vb-fig-kicker" data-type="ui">{harnessText(topic)}</p>
          <h3 className="vb-fig-title">{question}</h3>
          <p className="vb-fig-sub">{instructions}</p>
        </div>
      </div>
      <div className="vb-controls" role="group" aria-label={question}>
        {options.map(({ label }, i) => (
          <button key={label} type="button" className="vb-chip"
            aria-pressed={i === choice} onClick={() => setChoice(i)}>
            {label}
          </button>
        ))}
      </div>
      <div className="vb-detail-card" aria-live="polite" aria-atomic="true">
        <dl className="vb-kv-grid">
          {selected.values.map(([term, value]) => (
            <div key={term}><dt>{term}</dt><dd>{value}</dd></div>
          ))}
        </dl>
        <p>{selected.finding}</p>
      </div>
      <figcaption className="vb-fig-cap">{caption}</figcaption>
    </figure>
  );
}
